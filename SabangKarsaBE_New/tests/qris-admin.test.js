// Pengaturan QRIS, antrean verifikasi, dan keputusan admin.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeAccount } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");
const { payload, qrPng } = require("./qris-fixtures");

const Penginapan = require("../models/Penginapan");
const adminRoutes = require("../routes/adminUserRoutes");

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const ADMIN = "65f0000000000000000000ad";
const UPLOADED = new Date("2027-01-01T00:00:00.000Z");
const ROOM = { _id: "65f0000000000000000000aa", nama: "Villa" };
const CAR = { _id: "65f0000000000000000000a2", name: "Motor" };
const BUYER = { _id: "65f000000000000000000001", name: "Budi", email: "b@a.test", no_hp: "0811" };

const waiting = (id, from, extra = {}) => ({
  _id: id,
  user: BUYER,
  status_pembayaran: "pending",
  metode_bayar: "qris",
  createdAt: ago(2),
  qris: { status: "menunggu", diunggah_at: UPLOADED, nama_pengirim: "Budi", bukti_hash: "h".repeat(64),
    bukti_url: "https://res.cloudinary.com/test/image/authenticated/v1/sabangkarsa/bukti-bayar/x.png" },
  ...extra,
});
const stay = (id, from, extra) => waiting(id, from, {
  penginapan: ROOM, check_in_date: new Date(from), check_out_date: new Date(new Date(from).getTime() + 48 * HOUR),
  jumlah_kamar: 1, total_harga: 500000, ...extra,
});
const ride = (id, from, extra) => waiting(id, from, {
  rental: CAR, tanggalMulai: new Date(from), tanggalSelesai: new Date(new Date(from).getTime() + 48 * HOUR),
  totalHarga: 200000, ...extra,
});

const ID = "65f0000000000000000000c1";

async function setup(t, seed = { penginapan: [stay(ID, "2027-03-01")] }, settings = null) {
  const store = fakeOrders(t, seed, settings);
  fakeAccount(t, "admin");
  t.mock.method(Penginapan, "findById", async () => ({ jumlahKamarTersedia: 1 }));
  const call = await serve(t, "/admin", adminRoutes);
  const token = tokenFor({ id: ADMIN, role: "admin" });
  const decide = (aksi, extra = {}, path = `penginapan/${ID}`) =>
    call("PUT", `/pembayaran/qris/${path}`, { token, body: { aksi, diunggah_at: UPLOADED.toISOString(), ...extra } });
  const sendImage = async (buffer, fields = {}) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    if (buffer) form.set("gambar", new Blob([buffer]), "qris.png");
    const response = new Response(form);
    return call("POST", "/pembayaran/qris-gambar", {
      token,
      headers: { "Content-Type": response.headers.get("content-type") },
      raw: Buffer.from(await response.arrayBuffer()),
    });
  };
  return { store, call, token, decide, sendImage };
}

test("semua rute pengaturan dan verifikasi hanya untuk admin", async (t) => {
  const { call } = await setup(t);
  const routes = [
    ["GET", "/pembayaran/pengaturan"], ["PUT", "/pembayaran/pengaturan"], ["POST", "/pembayaran/qris-gambar"],
    ["GET", "/pembayaran/qris"], ["GET", `/pembayaran/qris/penginapan/${ID}/bukti`], ["PUT", `/pembayaran/qris/penginapan/${ID}`],
  ];
  for (const [method, path] of routes) {
    assert.equal((await call(method, path)).status, 401, path);
    for (const role of ["buyer", "seller"]) {
      assert.equal((await call(method, path, { token: tokenFor({ role }) })).status, 403, `${role} ${path}`);
    }
  }
});

describe("pengaturan", () => {
  test("bawaannya mati dan tidak bisa dinyalakan sebelum ada QRIS", async (t) => {
    const { call, token, store } = await setup(t);
    const before = await call("GET", "/pembayaran/pengaturan", { token });
    assert.deepEqual([before.body.aktif, before.body.tersedia], [false, false]);

    const res = await call("PUT", "/pembayaran/pengaturan", { token, body: { aktif: true } });

    assert.equal(res.status, 409);
    assert.equal(store.settings, null);
  });

  test("unggah QRIS: diperiksa dulu, disimpan hanya bila diminta", async (t) => {
    const { sendImage, call, token, store } = await setup(t);
    const image = await qrPng(payload({ merchant: "PONDOK SABANG" }));

    const preview = await sendImage(image);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.merchant, "PONDOK SABANG");
    assert.match(preview.body.qr, /^data:image\/png/);
    assert.equal(store.settings, null);

    assert.equal((await sendImage(image, { simpan: "ya" })).status, 200);
    assert.equal(store.settings.qris_merchant, "PONDOK SABANG");
    assert.equal(store.settings.qris_aktif, undefined);

    assert.equal((await call("PUT", "/pembayaran/pengaturan", { token, body: { aktif: true } })).status, 200);
    assert.equal(store.settings.qris_aktif, true);
    assert.equal((await call("PUT", "/pembayaran/pengaturan", { token, body: { aktif: false } })).status, 200);
    assert.equal(store.settings.qris_aktif, false);
  });

  test("gambar yang bukan QRIS ditolak dan QRIS lama tetap", async (t) => {
    const old = { qris_aktif: true, qris_payload: payload(), qris_merchant: "LAMA" };
    const { sendImage, store } = await setup(t, undefined, { ...old });
    for (const file of [null, Buffer.from("bukan gambar"), await qrPng("https://contoh.test"), await qrPng(payload({ currency: "840" }))]) {
      const res = await sendImage(file, { simpan: "ya" });
      assert.equal(res.status, 400);
      assert.equal(typeof res.body.error, "string");
    }
    assert.deepEqual(store.settings, old);
  });

  test("pemesanan bawaannya terbuka dan bisa ditutup tanpa gambar QRIS", async (t) => {
    const { call, token, store } = await setup(t);
    assert.equal((await call("GET", "/pembayaran/pengaturan", { token })).body.pemesanan_ditutup, false);

    const res = await call("PUT", "/pembayaran/pengaturan", { token, body: { pemesanan_ditutup: true } });

    assert.equal(res.status, 200);
    assert.equal(res.body.pemesanan_ditutup, true);
    assert.equal(store.settings.pemesanan_ditutup, true);
    assert.equal(store.settings.qris_aktif, undefined); // QRIS tidak tersentuh

    await call("PUT", "/pembayaran/pengaturan", { token, body: { pemesanan_ditutup: false } });
    assert.equal(store.settings.pemesanan_ditutup, false);
  });

  test("pemesanan_ditutup yang bukan boolean ditolak, body kosong ditolak", async (t) => {
    const { call, token, store } = await setup(t);
    for (const pemesanan_ditutup of ["true", 1, null]) {
      assert.equal((await call("PUT", "/pembayaran/pengaturan", { token, body: { pemesanan_ditutup } })).status, 400);
    }
    assert.equal((await call("PUT", "/pembayaran/pengaturan", { token, body: {} })).status, 400);
    assert.equal(store.settings, null);
  });

  test("menyalakan QRIS tanpa gambar gagal 409 dan tidak ikut menutup pemesanan", async (t) => {
    const { call, token, store } = await setup(t);

    const res = await call("PUT", "/pembayaran/pengaturan", { token, body: { aktif: true, pemesanan_ditutup: true } });

    assert.equal(res.status, 409);
    assert.equal(store.settings, null);
  });

  test("nilai aktif yang bukan boolean ditolak", async (t) => {
    const { call, token } = await setup(t, undefined, { qris_payload: payload() });
    for (const aktif of ["true", 1, null, undefined]) {
      assert.equal((await call("PUT", "/pembayaran/pengaturan", { token, body: { aktif } })).status, 400);
    }
  });
});

describe("antrean", () => {
  test("hanya yang menunggu, diurutkan dari tanggal layanan terdekat", async (t) => {
    const { call, token } = await setup(t, {
      penginapan: [stay("65f0000000000000000000d1", "2027-05-01"), stay("65f0000000000000000000d2", "2027-02-01")],
      rental: [ride("65f0000000000000000000d3", "2027-03-01"),
        ride("65f0000000000000000000d4", "2027-01-05", { status_pembayaran: "paid", qris: {} }),
        ride("65f0000000000000000000d5", "2027-01-06", { qris: { status: "ditolak" } })],
    });

    const res = await call("GET", "/pembayaran/qris?page=1&limit=10", { token });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.map((row) => row.id.slice(-2)), ["d2", "d3", "d1"]);
    assert.equal(res.body.total, 3);
    const [first] = res.body.data;
    assert.deepEqual(
      [first.jenis, first.item, first.pembeli, first.total, first.nama_pengirim, first.bentrok],
      ["penginapan", "Villa", "Budi", 500000, "Budi", false]
    );
    assert.doesNotMatch(JSON.stringify(res.body), /cloudinary|hhhh/);

    const second = await call("GET", "/pembayaran/qris?page=2&limit=2", { token });
    assert.deepEqual(second.body.data.map((row) => row.id.slice(-2)), ["d1"]);
  });

  test("menandai jadwal yang sudah diambil pesanan lunas lain (misalnya iPaymu telat)", async (t) => {
    const paid = stay("65f0000000000000000000e9", "2027-03-02", { metode_bayar: "ipaymu", status_pembayaran: "paid", qris: {} });
    const { call, token } = await setup(t, { penginapan: [stay(ID, "2027-03-01"), paid] });
    const res = await call("GET", "/pembayaran/qris", { token });
    assert.equal(res.body.data[0].bentrok, true);
  });

  test("bukti dibuka lewat tautan sementara", async (t) => {
    const { call, token } = await setup(t);
    const res = await call("GET", `/pembayaran/qris/penginapan/${ID}/bukti`, { token });
    assert.equal(res.status, 302);
    assert.match(res.location, /api\.cloudinary\.com.*expires_at=/);
    assert.equal(res.cacheControl, "no-store");
  });
});

describe("keputusan", () => {
  test("setujui: lunas, tercatat siapa dan kapan", async (t) => {
    const { decide, store } = await setup(t);
    assert.equal((await decide("setujui")).status, 200);
    const [saved] = store.penginapan;
    assert.equal(saved.status_pembayaran, "paid");
    assert.equal(saved.qris.status, undefined);
    assert.equal(saved.qris.diputuskan_oleh, ADMIN);
    assert.ok(saved.qris.diputuskan_at instanceof Date);
    assert.equal(saved.perlu_tinjauan, undefined);
  });

  test("setujui pesanan yang jadwalnya sudah terisi: lunas tetapi ditandai untuk dicek", async (t) => {
    const paid = stay("65f0000000000000000000e9", "2027-03-02", { metode_bayar: "ipaymu", status_pembayaran: "paid", qris: {} });
    const { decide, store } = await setup(t, { penginapan: [stay(ID, "2027-03-01"), paid] });
    t.mock.method(console, "warn", () => {});
    assert.equal((await decide("setujui")).status, 200);
    assert.equal(store.penginapan[0].status_pembayaran, "paid");
    assert.match(store.penginapan[0].perlu_tinjauan, /bentrok/);
  });

  test("tolak: tetap pending, 24 jam untuk unggah ulang, gambar boleh dipakai lagi", async (t) => {
    const { decide, store } = await setup(t);
    assert.equal((await decide("tolak", { alasan: "  Gambar buram " })).status, 200);
    const [saved] = store.penginapan;
    assert.equal(saved.status_pembayaran, "pending");
    assert.equal(saved.qris.status, "ditolak");
    assert.equal(saved.qris.alasan_tolak, "Gambar buram");
    assert.equal(saved.qris.bukti_hash, undefined);
    const left = saved.qris.batas_unggah_ulang.getTime() - Date.now();
    assert.ok(left > 24 * HOUR - 5000 && left <= 24 * HOUR, String(left));
  });

  test("batalkan: tanggal dilepas, gambarnya tetap tercatat", async (t) => {
    const { decide, store } = await setup(t);
    assert.equal((await decide("batalkan", { alasan: "Bukti palsu" })).status, 200);
    assert.equal(store.penginapan[0].status_pembayaran, "cancelled");
    assert.equal(store.penginapan[0].qris.bukti_hash.length, 64);
  });

  test("keputusan dari layar basi ditolak", async (t) => {
    const { decide, store } = await setup(t);
    const stale = await decide("setujui", { diunggah_at: "2026-12-31T00:00:00.000Z" });
    assert.equal(stale.status, 409);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");

    assert.equal((await decide("setujui")).status, 200);
    for (const aksi of ["setujui", "tolak", "batalkan"]) {
      assert.equal((await decide(aksi, { alasan: "x" })).status, 409, aksi);
    }
    assert.equal(store.penginapan[0].status_pembayaran, "paid");
  });

  test("pesanan iPaymu tidak bisa disetujui lewat jalur QRIS", async (t) => {
    const { decide, store } = await setup(t, { penginapan: [stay(ID, "2027-03-01", { metode_bayar: "ipaymu" })] });
    assert.equal((await decide("setujui")).status, 409);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });

  test("masukan yang tidak sah ditolak", async (t) => {
    const { decide, store } = await setup(t);
    for (const res of [
      await decide("hapus"),
      await decide("tolak"),
      await decide("tolak", { alasan: "   " }),
      await decide("batalkan", { alasan: "a".repeat(301) }),
      await decide("setujui", { diunggah_at: "kemarin" }),
      await decide("setujui", { diunggah_at: undefined }),
      await decide("setujui", {}, `paket/${ID}`),
      await decide("setujui", {}, "penginapan/abc"),
    ]) assert.equal(res.status, 400);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });
});
