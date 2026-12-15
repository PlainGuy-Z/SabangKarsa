// Status pembayaran untuk halaman pembeli: dibaca berulang, jadi harus ringan, privat, dan dibatasi per akun.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeSettings } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");

const reconcile = require("../utils/reconcile");
const { skipGlobalLimit } = require("../middleware/security");
const paymentRoutes = require("../routes/paymentRoutes");

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const ROOM = { _id: "65f0000000000000000000aa", nama: "Villa" };
const IDS = {
  paid: "65f0000000000000000000d1",
  waiting: "65f0000000000000000000d2",
  failed: "65f0000000000000000000d3",
  old: "65f0000000000000000000d4",
  qrisWaiting: "65f0000000000000000000d5",
  qrisPaid: "65f0000000000000000000d6",
  qrisUnpaid: "65f0000000000000000000d7",
  qrisRejected: "65f0000000000000000000d8",
  qrisCancelled: "65f0000000000000000000d9",
  stranger: "65f0000000000000000000da",
};
let account = 0;

const order = (id, owner, extra = {}) => ({
  _id: id, user: owner, penginapan: ROOM, check_in_date: new Date("2027-03-01"), check_out_date: new Date("2027-03-03"),
  jumlah_kamar: 1, total_harga: 500000, status_pembayaran: "pending", metode_bayar: "ipaymu", createdAt: ago(0.2), ...extra,
});

async function setup(t) {
  account += 1;
  const me = `65f00000000000000000${String(account).padStart(4, "0")}`;
  const stranger = "65f0000000000000000009ff";
  const qris = (status, extra = {}) => ({
    metode_bayar: "qris", createdAt: ago(1), qris: { status, ...(status === "ditolak" && { batas_unggah_ulang: ago(-5) }) }, ...extra,
  });
  const store = fakeOrders(t, {
    penginapan: [
      order(IDS.paid, me, { status_pembayaran: "paid", trx_id: "4719" }),
      order(IDS.waiting, me),
      order(IDS.failed, me, { status_pembayaran: "failed" }),
      order(IDS.old, me, { createdAt: ago(30) }),
      order(IDS.qrisWaiting, me, qris("menunggu")),
      order(IDS.qrisPaid, me, { ...qris(undefined), status_pembayaran: "paid" }),
      order(IDS.qrisUnpaid, me, qris(undefined)),
      order(IDS.qrisRejected, me, qris("ditolak")),
      order(IDS.qrisCancelled, me, { ...qris(undefined), status_pembayaran: "cancelled" }),
      order(IDS.stranger, stranger),
    ],
  });
  fakeSettings(t);
  const reconciles = [];
  t.mock.method(reconcile, "reconcileSoon", () => reconciles.push(Date.now()));
  const call = await serve(t, "/payments", paymentRoutes);
  const token = tokenFor({ id: me });
  const status = (id, as = token, jenis = "penginapan") => call("GET", `/status/${jenis}/${id}`, { token: as });
  return { store, call, token, me, status, reconciles };
}

describe("keadaan pesanan iPaymu", () => {
  test("lunas", async (t) => {
    const { status, reconciles } = await setup(t);
    const res = await status(IDS.paid);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { jenis: "penginapan", id: IDS.paid, metode: "ipaymu", keadaan: "lunas" });
    assert.equal(res.cacheControl, "no-store");
    assert.equal(reconciles.length, 0, "yang sudah lunas tidak perlu dicek ke iPaymu");
  });

  test("menunggu pembayaran: iPaymu dicek ulang supaya webhook yang terlambat tidak membuat pembeli menunggu", async (t) => {
    const { status, reconciles } = await setup(t);
    const res = await status(IDS.waiting);
    assert.equal(res.body.keadaan, "menunggu_bayar");
    assert.equal(reconciles.length, 1);
  });

  test("gagal atau dibatalkan, dan lewat batas bayar", async (t) => {
    const { status } = await setup(t);
    assert.equal((await status(IDS.failed)).body.keadaan, "dibatalkan");
    assert.equal((await status(IDS.old)).body.keadaan, "kedaluwarsa");
  });
});

describe("keadaan pesanan QRIS", () => {
  test("menunggu pemeriksaan, lunas, belum unggah, ditolak, dan dibatalkan", async (t) => {
    const { status, reconciles } = await setup(t);
    const got = {};
    for (const key of ["qrisWaiting", "qrisPaid", "qrisUnpaid", "qrisRejected", "qrisCancelled"]) {
      const res = await status(IDS[key]);
      assert.equal(res.body.metode, "qris");
      got[key] = res.body.keadaan;
    }
    assert.deepEqual(got, {
      qrisWaiting: "menunggu",
      qrisPaid: "lunas",
      qrisUnpaid: "bisa_unggah",
      qrisRejected: "ditolak",
      qrisCancelled: "dibatalkan",
    });
    assert.equal(reconciles.length, 0, "iPaymu tidak tahu apa-apa soal pesanan QRIS");
  });
});

describe("batas akses", () => {
  test("pesanan orang lain, id ngawur, dan jenis ngawur semuanya 404 tanpa bocoran", async (t) => {
    const { status, reconciles } = await setup(t);
    for (const res of [
      await status(IDS.stranger),
      await status("65f0000000000000000000ee"),
      await status("bukan-id"),
      await status(IDS.paid, undefined, "aneh"),
      await status(IDS.paid, undefined, "__proto__"),
    ]) {
      assert.equal(res.status, 404);
      assert.deepEqual(res.body, { error: "Pesanan tidak ditemukan" });
    }
    assert.equal(reconciles.length, 0);
  });

  test("tanpa token 401", async (t) => {
    const { call } = await setup(t);
    assert.equal((await call("GET", `/status/penginapan/${IDS.paid}`)).status, 401);
  });

  test("jawaban hanya berisi empat kolom: tidak ada nominal, ID transaksi, atau kontak", async (t) => {
    const { status } = await setup(t);
    const res = await status(IDS.paid);
    assert.deepEqual(Object.keys(res.body).sort(), ["id", "jenis", "keadaan", "metode"]);
    assert.equal(JSON.stringify(res.body).includes("4719"), false);
  });
});

describe("pembatas", () => {
  test("per akun: satu pembeli yang terus bertanya dibatasi, pembeli lain tidak ikut terkunci", async (t) => {
    const { status, token } = await setup(t);
    let last;
    for (let i = 0; i < 61; i += 1) last = await status(IDS.paid, token);
    assert.equal(last.status, 429);

    const { status: other, token: otherToken } = await setup(t);
    assert.equal((await other(IDS.paid, otherToken)).status, 200);
  });

  test("pembatas global tidak menghitung polling status, tetapi tetap menghitung rute lain", () => {
    assert.equal(skipGlobalLimit({ path: "/api/payments/status/penginapan/abc" }), true);
    assert.equal(skipGlobalLimit({ path: "/payments/status/rental/abc" }), true);
    assert.equal(skipGlobalLimit({ path: "/health" }), true);
    assert.equal(skipGlobalLimit({ path: "/api/booking/rental/me" }), false);
    assert.equal(skipGlobalLimit({ path: "/api/auth/login" }), false);
    assert.equal(skipGlobalLimit({ path: "/api/payments/qris/penginapan/abc" }), false);
  });
});
