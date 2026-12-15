// Daftar transaksi: admin melihat semua, seller hanya layanannya, kolom rahasia tidak bocor.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { tokenFor, serve, fakeAccount } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");

const Penginapan = require("../models/Penginapan");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");
const adminRoutes = require("../routes/adminUserRoutes");
const transactionRoutes = require("../routes/transactionRoutes");

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const ADMIN = "65f0000000000000000000ad";
const SELLER_1 = "65f000000000000000000051";
const SELLER_2 = "65f000000000000000000052";
const BUYER = { _id: "65f000000000000000000001", name: "Budi", email: "b@a.test", no_hp: "0811" };
const ROOM = { _id: "65f0000000000000000000a1", nama: "Villa" };
const CAR = { _id: "65f0000000000000000000a2", name: "Motor" };
const GUIDE = { _id: "65f0000000000000000000a3", name: "Pemandu" };
const UPLOADED = new Date("2027-01-01T00:00:00.000Z");

const stay = (id, createdAt, extra = {}) => ({
  _id: id, user: BUYER, penginapan: ROOM, check_in_date: new Date("2027-03-01"), check_out_date: new Date("2027-03-03"),
  jumlah_kamar: 1, total_harga: 500000, status_pembayaran: "pending", metode_bayar: "ipaymu", createdAt, ...extra,
});
const ride = (id, createdAt, extra = {}) => ({
  _id: id, user: BUYER, rental: CAR, tanggalMulai: new Date("2027-03-01"), tanggalSelesai: new Date("2027-03-03"),
  totalHarga: 200000, status_pembayaran: "pending", metode_bayar: "ipaymu", createdAt, ...extra,
});
const guide = (id, createdAt, extra = {}) => ({
  _id: id, user: BUYER, tourGuide: GUIDE, tanggalMulai: new Date("2027-03-01"), tanggalSelesai: new Date("2027-03-02"),
  totalHarga: 300000, status_pembayaran: "pending", metode_bayar: "ipaymu", createdAt, ...extra,
});

const A = "65f0000000000000000000c1"; // lunas lewat iPaymu, milik seller 1
const B = "65f0000000000000000000c2"; // QRIS menunggu, milik seller 1
const C = "65f0000000000000000000c3"; // iPaymu bermasalah, milik seller 2
const D = "65f0000000000000000000c4"; // dibatalkan, milik seller 1

const seed = () => ({
  penginapan: [
    stay(A, ago(1), { status_pembayaran: "paid", trx_id: "4719" }),
    stay(D, ago(4), { status_pembayaran: "cancelled" }),
  ],
  rental: [
    ride(B, ago(2), {
      metode_bayar: "qris",
      qris: { status: "menunggu", diunggah_at: UPLOADED, nama_pengirim: "Budi", bukti_url: "https://x/bukti.png" },
    }),
  ],
  tourGuide: [guide(C, ago(3), { perlu_tinjauan: "Nominal kurang: dibayar 1", tinjauan_selesai: null })],
});

function fakeListings(t) {
  const owned = { [Penginapan.modelName]: [[ROOM, SELLER_1]], [Rental.modelName]: [[CAR, SELLER_1]], [TourGuide.modelName]: [[GUIDE, SELLER_2]] };
  for (const Model of [Penginapan, Rental, TourGuide]) {
    t.mock.method(Model, "find", (filter) => {
      const result = owned[Model.modelName].filter(([, owner]) => owner === String(filter.penyedia)).map(([doc]) => doc);
      const chain = { select: () => chain, lean: () => chain, then: (resolve, reject) => Promise.resolve(result).then(resolve, reject) };
      return chain;
    });
    t.mock.method(Model, "exists", async (filter) =>
      owned[Model.modelName].find(([doc, owner]) => doc._id === String(filter._id) && owner === String(filter.penyedia)) ? { _id: filter._id } : null
    );
  }
  t.mock.method(Penginapan, "findById", async () => ({ jumlahKamarTersedia: 1 }));
}

async function setup(t, role = "seller", data = seed()) {
  const store = fakeOrders(t, data);
  fakeListings(t);
  fakeAccount(t, role);
  const call = await serve(t, "/x", express.Router().use("/admin", adminRoutes).use("/transaksi", transactionRoutes));
  return { store, call };
}

const ids = (res) => res.body.data.map((row) => row.id);
const mine = (call, token, query = "") => call("GET", `/transaksi/saya?page=1&limit=10${query}`, { token });
const all = (call, token, query = "") => call("GET", `/admin/transaksi?page=1&limit=10${query}`, { token });

describe("akses", () => {
  test("tanpa token 401, pembeli tidak boleh membuka daftar seller, seller tidak boleh membuka daftar admin", async (t) => {
    const { call } = await setup(t, "buyer");
    assert.equal((await call("GET", "/transaksi/saya")).status, 401);
    assert.equal((await call("GET", "/admin/transaksi")).status, 401);
    assert.equal((await mine(call, tokenFor({ id: SELLER_1, role: "buyer" }))).status, 403);
    assert.equal((await all(call, tokenFor({ id: SELLER_1, role: "seller" }))).status, 403);
  });
});

describe("admin", () => {
  test("melihat semua transaksi, terbaru dulu, dengan ID transaksi dan catatan tinjauan", async (t) => {
    const { call } = await setup(t, "admin");
    const res = await all(call, tokenFor({ id: ADMIN, role: "admin" }));

    assert.equal(res.status, 200);
    assert.deepEqual(ids(res), [A, B, C, D]);
    assert.equal(res.body.total, 4);
    const paid = res.body.data.find((row) => row.id === A);
    assert.equal(paid.trx, "4719");
    assert.equal(paid.metode, "ipaymu");
    assert.equal(paid.total, 500000);
    assert.equal(res.body.data.find((row) => row.id === C).reason, "Nominal kurang: dibayar 1");
    assert.equal(res.body.data.find((row) => row.id === B).metode, "qris");
  });
});

describe("seller", () => {
  test("hanya melihat pesanan layanannya sendiri", async (t) => {
    const { call } = await setup(t);
    assert.deepEqual(ids(await mine(call, tokenFor({ id: SELLER_1, role: "seller" }))), [A, B, D]);
    assert.deepEqual(ids(await mine(call, tokenFor({ id: SELLER_2, role: "seller" }))), [C]);
  });

  test("tidak menerima ID transaksi iPaymu maupun catatan tinjauan", async (t) => {
    const { call } = await setup(t);
    const res = await mine(call, tokenFor({ id: SELLER_2, role: "seller" }));
    const row = res.body.data[0];

    assert.equal("trx" in row, false);
    assert.equal("reason" in row, false);
    assert.equal(JSON.stringify(res.body).includes("4719"), false);
    const own = await mine(call, tokenFor({ id: SELLER_1, role: "seller" }));
    assert.equal(JSON.stringify(own.body).includes("4719"), false);
    assert.equal(JSON.stringify(own.body).includes("Nominal kurang"), false);
  });

  test("seller tanpa layanan mendapat daftar kosong", async (t) => {
    const { call } = await setup(t);
    const res = await mine(call, tokenFor({ id: "65f000000000000000000099", role: "seller" }));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, []);
    assert.equal(res.body.total, 0);
  });

  test("pesanan QRIS yang menunggu membawa nama pengirim dan waktu unggah untuk diputuskan", async (t) => {
    const { call } = await setup(t);
    const res = await mine(call, tokenFor({ id: SELLER_1, role: "seller" }), "&status=menunggu");
    assert.deepEqual(ids(res), [B]);
    assert.equal(res.body.data[0].qris.nama_pengirim, "Budi");
    assert.equal(res.body.data[0].qris.diunggah_at, UPLOADED.toISOString());
    assert.equal(res.body.data[0].qris.bentrok, false);
    assert.equal(JSON.stringify(res.body).includes("bukti.png"), false); // alamat bukti tidak dikirim
  });
});

describe("saringan dan halaman", () => {
  test("status, jenis, dan metode", async (t) => {
    const { call } = await setup(t, "admin");
    const token = tokenFor({ id: ADMIN, role: "admin" });
    assert.deepEqual(ids(await all(call, token, "&status=paid")), [A]);
    assert.deepEqual(ids(await all(call, token, "&status=cancelled")), [D]);
    assert.deepEqual(ids(await all(call, token, "&kind=tourGuide")), [C]);
    assert.deepEqual(ids(await all(call, token, "&metode=qris")), [B]);
    assert.deepEqual(ids(await all(call, token, "&metode=ipaymu")), [A, C, D]);
    assert.deepEqual(ids(await all(call, token, "&status=menunggu")), [B]);
  });

  test("nilai yang tidak dikenal diabaikan, bukan menjadi saringan atau galat", async (t) => {
    const { call } = await setup(t, "admin");
    const token = tokenFor({ id: ADMIN, role: "admin" });
    assert.equal((await all(call, token, "&status=aneh&kind=aneh&metode=aneh")).body.total, 4);
    assert.equal((await all(call, token, "&status[$ne]=paid")).body.total, 4);
  });

  test("halaman memotong hasil dan halaman di luar jangkauan kosong", async (t) => {
    const { call } = await setup(t, "admin");
    const token = tokenFor({ id: ADMIN, role: "admin" });
    const second = await call("GET", "/admin/transaksi?page=2&limit=2", { token });
    assert.deepEqual(ids(second), [C, D]);
    assert.equal(second.body.totalPages, 2);
    const far = await call("GET", "/admin/transaksi?page=99&limit=2", { token });
    assert.equal(far.status, 200);
    assert.deepEqual(far.body.data, []);
    assert.equal(far.body.total, 4);
  });

  test("tanpa ?page= tetap dipaginasi", async (t) => {
    const { call } = await setup(t, "admin");
    const res = await call("GET", "/admin/transaksi", { token: tokenFor({ id: ADMIN, role: "admin" }) });
    assert.equal(res.body.page, 1);
    assert.equal(res.body.limit, 10);
  });
});

// Pesanan yang lewat batas bayar tidak lagi ditunggu: iPaymu setelah PAYMENT_EXPIRY_HOURS (2 jam),
// QRIS 24 jam tanpa bukti atau setelah batas unggah ulang. Yang lunas, batal, gagal, atau
// sedang diperiksa tidak pernah kedaluwarsa, setua apa pun.
const X = {
  ipaymuNew: "65f0000000000000000000e1",
  ipaymuOld: "65f0000000000000000000e2",
  qrisNew: "65f0000000000000000000e3",
  qrisOld: "65f0000000000000000000e4",
  rejectedLate: "65f0000000000000000000e5",
  rejectedSoon: "65f0000000000000000000e6",
  waitingOld: "65f0000000000000000000e7",
  paidOld: "65f0000000000000000000e8",
  cancelledOld: "65f0000000000000000000e9",
  failedOld: "65f0000000000000000000ea",
  noStatus: "65f0000000000000000000eb",
  ipaymuExpired: "65f0000000000000000000ec",
  ipaymuCancelled: "65f0000000000000000000ed",
};
const qris = (hours, qrisField) => ({ metode_bayar: "qris", ...(qrisField && { qris: qrisField }), createdAt: ago(hours) });
const expirySeed = () => ({
  penginapan: [
    stay(X.ipaymuNew, ago(0.5)),
    stay(X.ipaymuOld, ago(5)),
    stay(X.qrisNew, ago(2), qris(2)),
    stay(X.qrisOld, ago(30), qris(30)),
    stay(X.rejectedLate, ago(40), qris(40, { status: "ditolak", batas_unggah_ulang: ago(1) })),
    stay(X.rejectedSoon, ago(40), qris(40, { status: "ditolak", batas_unggah_ulang: ago(-5) })),
    stay(X.waitingOld, ago(100), qris(100, { status: "menunggu", diunggah_at: UPLOADED, nama_pengirim: "Budi" })),
    stay(X.paidOld, ago(500), { status_pembayaran: "paid" }),
    stay(X.cancelledOld, ago(500), { status_pembayaran: "cancelled" }),
    stay(X.failedOld, ago(500), { status_pembayaran: "failed" }),
    // Pesanan lama tanpa kolom status sama sekali; Mongoose mengisinya "pending" saat dibaca.
    stay(X.noStatus, ago(9000), { status_pembayaran: undefined }),
    // iPaymu sendiri yang menyatakan kedaluwarsa (-2) atau batal (2).
    stay(X.ipaymuExpired, ago(500), { status_pembayaran: "failed", status_ipaymu: -2 }),
    stay(X.ipaymuCancelled, ago(500), { status_pembayaran: "failed", status_ipaymu: 2 }),
  ],
  rental: [],
  tourGuide: [],
});
const sorted = (list) => [...list].sort();

describe("kedaluwarsa", () => {
  test("tiap baris membawa tanda kedaluwarsa menurut metodenya", async (t) => {
    const { call } = await setup(t, "admin", expirySeed());
    const res = await call("GET", "/admin/transaksi?page=1&limit=50", { token: tokenFor({ id: ADMIN, role: "admin" }) });
    assert.equal(res.body.total, 13);
    const flag = Object.fromEntries(res.body.data.map((row) => [row.id, row.expired]));

    assert.deepEqual(flag, {
      [X.ipaymuNew]: false,
      [X.ipaymuOld]: true,
      [X.qrisNew]: false,
      [X.qrisOld]: true,
      [X.rejectedLate]: true,
      [X.rejectedSoon]: false,
      [X.waitingOld]: false, // bukti yang sedang diperiksa masih ditunggu, setua apa pun
      [X.paidOld]: false,
      [X.cancelledOld]: false,
      [X.failedOld]: false,
      [X.noStatus]: true,
      [X.ipaymuExpired]: true,
      [X.ipaymuCancelled]: false,
    });
  });

  test("saringan 'pending' hanya yang masih ditunggu, 'kedaluwarsa' hanya yang sudah lewat", async (t) => {
    const { call } = await setup(t, "admin", expirySeed());
    const token = tokenFor({ id: ADMIN, role: "admin" });

    assert.deepEqual(sorted(ids(await all(call, token, "&status=pending"))), sorted([X.ipaymuNew, X.qrisNew, X.rejectedSoon, X.waitingOld]));
    assert.deepEqual(sorted(ids(await all(call, token, "&status=kedaluwarsa"))), sorted([X.ipaymuOld, X.qrisOld, X.rejectedLate, X.noStatus, X.ipaymuExpired]));
    assert.deepEqual(ids(await all(call, token, "&status=paid")), [X.paidOld]);
    assert.deepEqual(ids(await all(call, token, "&status=cancelled")), [X.cancelledOld]);
    assert.deepEqual(sorted(ids(await all(call, token, "&status=failed"))), sorted([X.failedOld, X.ipaymuCancelled]));
    assert.deepEqual(ids(await all(call, token, "&status=menunggu")), [X.waitingOld]);
  });

  test("saringan digabung dengan metode dan jenis, dan semua pesanan tetap muncul tanpa saringan", async (t) => {
    const { call } = await setup(t, "admin", expirySeed());
    const token = tokenFor({ id: ADMIN, role: "admin" });

    assert.deepEqual(sorted(ids(await all(call, token, "&status=kedaluwarsa&metode=qris"))), sorted([X.qrisOld, X.rejectedLate]));
    // pesanan lama tanpa kolom metode dan status dianggap iPaymu yang pending
    assert.deepEqual(sorted(ids(await all(call, token, "&status=kedaluwarsa&metode=ipaymu"))), sorted([X.ipaymuOld, X.noStatus, X.ipaymuExpired]));
    assert.deepEqual(ids(await all(call, token, "&status=kedaluwarsa&kind=rental")), []);
    assert.equal((await all(call, token, "")).body.total, 13);
    // jumlah per saringan menjumlah ke total: tidak ada pesanan yang hilang atau ganda
    const parts = await Promise.all(["pending", "kedaluwarsa", "paid", "cancelled", "failed"].map((s) => all(call, token, `&status=${s}`)));
    assert.equal(parts.reduce((sum, res) => sum + res.body.total, 0), 13);
  });

  test("seller melihat tanda dan saringan yang sama untuk layanannya", async (t) => {
    const { call } = await setup(t, "seller", expirySeed());
    const token = tokenFor({ id: SELLER_1, role: "seller" });
    assert.deepEqual(sorted(ids(await mine(call, token, "&status=kedaluwarsa"))), sorted([X.ipaymuOld, X.qrisOld, X.rejectedLate, X.noStatus, X.ipaymuExpired]));
    const res = await mine(call, token, "");
    assert.equal(res.body.data.find((row) => row.id === X.ipaymuOld).expired, true);
  });

  test("masukan aneh pada status tidak dipakai sebagai operator", async (t) => {
    const { call } = await setup(t, "admin", expirySeed());
    const res = await all(call, tokenFor({ id: ADMIN, role: "admin" }), "&status[$nor]=x&status=kedaluwarsa%24");
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 13);
  });
});
