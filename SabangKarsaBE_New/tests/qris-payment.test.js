// Halaman bayar QRIS dan unggah bukti, lewat rute yang sebenarnya.
const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeLocks } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");
const { payload, qrPng } = require("./qris-fixtures");

const proofStorage = require("../utils/proof-storage");
const { decodeQr } = require("../utils/qris-image");
const { parseFields } = require("../utils/qris");
const paymentRoutes = require("../routes/paymentRoutes");

const HOUR = 60 * 60 * 1000;
const ID = "65f0000000000000000000b1";
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const SETTINGS = { qris_aktif: true, qris_payload: payload(), qris_merchant: "PLACEHOLDER" };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 9, 9, 9]);

const booking = (extra = {}) => ({
  _id: ID,
  user: USER.id,
  penginapan: { _id: "65f0000000000000000000aa", nama: "Villa Contoh" },
  check_in_date: new Date("2027-03-01"),
  check_out_date: new Date("2027-03-04"),
  jumlah_kamar: 1,
  total_harga: 1200000,
  status_pembayaran: "pending",
  metode_bayar: "qris",
  createdAt: ago(1),
  ...extra,
});

let account = 0;
let files;

beforeEach(() => (files = { saved: [], removed: [] }));

async function setup(t, seed = { penginapan: [booking()] }, settings = SETTINGS) {
  const store = fakeOrders(t, seed, settings);
  fakeLocks(t);
  t.mock.method(require("../models/PengaturanPembayaran"), "findById", async () => store.settings);
  t.mock.method(proofStorage, "uploadProof", async (buffer) => {
    files.saved.push(buffer);
    return `https://res.cloudinary.com/test/image/authenticated/v1/bukti/${files.saved.length}.png`;
  });
  t.mock.method(proofStorage, "removeProof", async (url) => files.removed.push(url));
  const call = await serve(t, "/payments", paymentRoutes);
  // Setiap tes memakai akun sendiri agar pembatas unggah tidak saling memakan.
  account += 1;
  const userId = `65f00000000000000000${String(account).padStart(4, "0")}`;
  for (const list of Object.values(seed)) for (const doc of list) if (doc.user === USER.id) doc.user = userId;
  const token = tokenFor({ id: userId });

  const view = (path = `penginapan/${ID}`, as = token) => call("GET", `/qris/${path}`, { token: as });
  const upload = async ({ path = `penginapan/${ID}`, as = token, file = PNG, name = "Budi Santoso", type = "image/png" } = {}) => {
    const form = new FormData();
    if (name !== null) form.set("nama_pengirim", name);
    if (file) form.set("bukti", new Blob([file], { type }), "bukti.png");
    const response = new Response(form);
    return call("POST", `/qris/${path}/bukti`, {
      token: as,
      headers: { "Content-Type": response.headers.get("content-type") },
      raw: Buffer.from(await response.arrayBuffer()),
    });
  };
  return { store, view, upload, token };
}

describe("halaman bayar", () => {
  test("pesanan lama tetap bisa dibayar saat pemesanan ditutup", async (t) => {
    const { view, upload } = await setup(t, undefined, { ...SETTINGS, pemesanan_ditutup: true });

    assert.equal((await view()).status, 200);
    assert.equal((await upload()).status, 200);
  });

  test("pembeli melihat QR dengan nominal pesanannya sendiri", async (t) => {
    const { view } = await setup(t);

    const res = await view();

    assert.equal(res.status, 200);
    assert.equal(res.body.keadaan, "bisa_unggah");
    assert.equal(res.body.total, 1200000);
    assert.equal(res.body.item, "Villa Contoh");
    const text = decodeQr(Buffer.from(res.body.qr.split(",")[1], "base64"));
    assert.equal(parseFields(text).find((f) => f.tag === "54").value, "1200000");
    const left = new Date(res.body.batas).getTime() - Date.now();
    assert.ok(left > 22.9 * HOUR && left <= 23 * HOUR, String(left));
    assert.equal(res.cacheControl, "no-store");
  });

  test("nominal QR selalu total yang tersimpan di pesanan, bukan hitungan ulang", async (t) => {
    for (const total of [1, 1500, 999_999, 10_000_000]) {
      const { view } = await setup(t, { penginapan: [booking({ total_harga: total, jumlah_kamar: 3 })] });
      const res = await view();
      assert.equal(res.body.total, total);
      const text = decodeQr(Buffer.from(res.body.qr.split(",")[1], "base64"));
      assert.equal(parseFields(text).find((f) => f.tag === "54").value, String(total));
    }
  });

  test("pesanan di atas batas QRIS tidak diberi QR, dengan pesan yang jelas", async (t) => {
    const { view } = await setup(t, { penginapan: [booking({ total_harga: 10_000_001 })] });
    const res = await view();
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Rp10\.000\.000/);
    assert.equal(res.body.qr, undefined);
  });

  test("hanya pemiliknya; tanpa login ditolak", async (t) => {
    const { view } = await setup(t);
    assert.equal((await view(undefined, null)).status, 401);
    assert.equal((await view(undefined, tokenFor({ id: "65f0000000000000000000f1" }))).status, 404);
  });

  test("pesanan iPaymu tidak punya halaman QRIS dan tidak bisa diunggahi bukti", async (t) => {
    for (const metode of ["ipaymu", undefined]) {
      const { view, upload, store } = await setup(t, { penginapan: [booking({ metode_bayar: metode })] });
      assert.equal((await view()).status, 404);
      assert.equal((await upload()).status, 404);
      assert.equal(store.penginapan[0].status_pembayaran, "pending");
      assert.equal(files.saved.length, 0);
    }
  });

  test("alamat yang tidak sah dijawab 404", async (t) => {
    const { view } = await setup(t);
    for (const path of [`paket/${ID}`, `__proto__/${ID}`, "penginapan/abc"]) {
      assert.equal((await view(path)).status, 404, path);
    }
  });

  test("tanpa QR setelah batas lewat, menunggu, lunas, atau dibatalkan", async (t) => {
    const cases = [
      ["kedaluwarsa", { createdAt: ago(25) }],
      ["kedaluwarsa", { createdAt: ago(99), qris: { status: "ditolak", batas_unggah_ulang: ago(1) } }],
      ["menunggu", { qris: { status: "menunggu" } }],
      ["lunas", { status_pembayaran: "paid" }],
      ["dibatalkan", { status_pembayaran: "cancelled" }],
    ];
    for (const [keadaan, extra] of cases) {
      const { view } = await setup(t, { penginapan: [booking(extra)] });
      const res = await view();
      assert.equal(res.body.keadaan, keadaan);
      assert.equal(res.body.qr, null, keadaan);
    }
  });

  test("masih bisa dibayar walau admin sudah mematikan QRIS", async (t) => {
    const { view, upload } = await setup(t, undefined, { ...SETTINGS, qris_aktif: false });
    assert.ok((await view()).body.qr);
    assert.equal((await upload()).status, 200);
  });

  test("ketiga jenis pesanan bisa dibayar", async (t) => {
    const common = { tanggalMulai: new Date("2027-03-01"), tanggalSelesai: new Date("2027-03-02"), totalHarga: 350000 };
    const { view, upload, store } = await setup(t, {
      rental: [booking({ ...common, rental: { _id: "65f0000000000000000000a2", name: "Motor" } })],
      tourGuide: [booking({ ...common, tourGuide: { _id: "65f0000000000000000000a3", name: "Pemandu" } })],
    });
    for (const [kind, item] of [["rental", "Motor"], ["tourGuide", "Pemandu"]]) {
      const res = await view(`${kind}/${ID}`);
      assert.equal(res.body.item, item);
      assert.equal(res.body.total, 350000);
      const file = kind === "rental" ? PNG : JPG;
      assert.equal((await upload({ path: `${kind}/${ID}`, file })).status, 200);
      assert.equal(store[kind][0].qris.status, "menunggu");
    }
  });
});

test("metode untuk pesanan baru mengikuti pengaturan, tanpa membocorkan isinya", async (t) => {
  for (const [settings, metode] of [[SETTINGS, "qris"], [null, "ipaymu"], [{ ...SETTINGS, qris_aktif: false }, "ipaymu"]]) {
    const { store } = await setup(t, {}, settings);
    const call = await serve(t, "/p", paymentRoutes);
    const res = await call("GET", "/metode");
    assert.deepEqual(res.body, { metode, pemesanan_ditutup: false }, JSON.stringify(store.settings));
  }
});

describe("unggah bukti", () => {
  test("bukti tersimpan, pesanan menunggu verifikasi dan belum lunas", async (t) => {
    const { upload, view, store } = await setup(t);

    const res = await upload();

    assert.equal(res.status, 200);
    assert.equal(res.body.keadaan, "menunggu");
    const [saved] = store.penginapan;
    assert.equal(saved.status_pembayaran, "pending");
    assert.equal(saved.qris.status, "menunggu");
    assert.equal(saved.qris.nama_pengirim, "Budi Santoso");
    assert.match(saved.qris.bukti_hash, /^[0-9a-f]{64}$/);
    assert.ok(saved.qris.diunggah_at instanceof Date);
    assert.equal(files.saved.length, 1);
    assert.doesNotMatch(JSON.stringify(res.body), /cloudinary|bukti_url|[0-9a-f]{64}/);
    assert.equal((await view()).body.qr, null);
  });

  test("status dan nominal kiriman pembeli tidak dipakai", async (t) => {
    const { store, token } = await setup(t);
    const form = new FormData();
    form.set("nama_pengirim", "Budi");
    form.set("status_pembayaran", "paid");
    form.set("total_harga", "1");
    form.set("bukti", new Blob([PNG]), "a.png");
    const body = new Response(form);
    const call = await serve(t, "/p", paymentRoutes);
    await call("POST", `/qris/penginapan/${ID}/bukti`, {
      token, headers: { "Content-Type": body.headers.get("content-type") }, raw: Buffer.from(await body.arrayBuffer()),
    });
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
    assert.equal(store.penginapan[0].total_harga, 1200000);
  });

  test("berkas atau nama yang tidak sah ditolak tanpa menyimpan apa pun", async (t) => {
    const { upload, store } = await setup(t);
    const bad = {
      "tanpa berkas": { file: null },
      "PDF berkedok PNG": { file: Buffer.from("%PDF-1.4 isi") },
      SVG: { file: Buffer.from("<svg onload=alert(1)>") },
      "lebih dari 5 MB": { file: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]) },
      "tanpa nama": { name: null },
      "nama kosong": { name: "   " },
      "nama kepanjangan": { name: "a".repeat(101) },
    };
    for (const [label, options] of Object.entries(bad)) {
      const res = await upload(options);
      assert.equal(res.status, 400, label);
      assert.equal(typeof res.body.error, "string", label);
    }
    assert.equal(files.saved.length, 0);
    assert.equal(store.penginapan[0].qris, undefined);
  });

  test("ditolak di luar keadaan yang boleh mengunggah", async (t) => {
    for (const extra of [
      { createdAt: ago(25) },
      { qris: { status: "menunggu" } },
      { status_pembayaran: "paid" },
      { status_pembayaran: "cancelled" },
      { qris: { status: "ditolak", batas_unggah_ulang: ago(1) } },
    ]) {
      const { upload, store } = await setup(t, { penginapan: [booking(extra)] });
      const before = JSON.stringify(store.penginapan[0]);
      assert.equal((await upload()).status, 409, JSON.stringify(extra));
      assert.equal(JSON.stringify(store.penginapan[0]), before);
    }
    assert.equal(files.saved.length, 0);
  });

  test("setelah ditolak bisa unggah ulang; bukti lama dihapus", async (t) => {
    const old = "https://res.cloudinary.com/test/image/authenticated/v1/bukti/lama.png";
    const { upload, store } = await setup(t, {
      penginapan: [booking({
        createdAt: ago(99),
        qris: { status: "ditolak", batas_unggah_ulang: ago(-1), alasan_tolak: "buram", bukti_url: old },
      })],
    });
    assert.equal((await upload()).status, 200);
    assert.equal(store.penginapan[0].qris.status, "menunggu");
    assert.equal(store.penginapan[0].qris.alasan_tolak, undefined);
    assert.equal(store.penginapan[0].qris.batas_unggah_ulang, undefined);
    assert.deepEqual(files.removed, [old]);
  });

  test("gambar yang sama tidak bisa dipakai untuk pesanan lain", async (t) => {
    const other = { ...booking(), _id: "65f0000000000000000000b2" };
    const { upload, store } = await setup(t, { penginapan: [booking(), other] });
    assert.equal((await upload()).status, 200);

    const res = await upload({ path: `penginapan/${other._id}` });

    assert.equal(res.status, 409);
    assert.match(res.body.error, /sudah dipakai/);
    assert.equal(store.penginapan[1].qris, undefined);
    assert.equal(files.saved.length, 1);
  });

  test("bila keadaan berubah di tengah unggahan, berkasnya dibuang", async (t) => {
    const { upload, store } = await setup(t);
    t.mock.method(proofStorage, "uploadProof", async () => {
      store.penginapan[0].status_pembayaran = "cancelled";
      return "https://res.cloudinary.com/test/image/authenticated/v1/bukti/batal.png";
    });
    assert.equal((await upload()).status, 409);
    assert.equal(files.removed.length, 1);
    assert.equal(store.penginapan[0].qris?.status, undefined);
  });

  test("gagal menyimpan berkas tidak mengubah pesanan", async (t) => {
    const { upload, store } = await setup(t);
    t.mock.method(proofStorage, "uploadProof", async () => {
      throw new Error("rahasia cloudinary");
    });
    t.mock.method(console, "error", () => {});
    const res = await upload();
    assert.equal(res.status, 502);
    assert.doesNotMatch(JSON.stringify(res.body), /rahasia/);
    assert.equal(store.penginapan[0].qris, undefined);
  });
});
