// Alur pembayaran dari awal sampai akhir lewat rute yang sebenarnya: pembeli, seller, admin, dan webhook.
const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const { tokenFor, serve, fakeIpaymu, fakeLocks } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");
const { payload } = require("./qris-fixtures");

const User = require("../models/User");
const Penginapan = require("../models/Penginapan");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");
const proofStorage = require("../utils/proof-storage");
const reconcile = require("../utils/reconcile");
const adminRoutes = require("../routes/adminUserRoutes");
const paymentRoutes = require("../routes/paymentRoutes");
const transactionRoutes = require("../routes/transactionRoutes");

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const SELLER = "65f000000000000000000051";
const OTHER_SELLER = "65f000000000000000000052";
const ADMIN = "65f0000000000000000000ad";
const ROOM = { _id: "65f0000000000000000000a1", nama: "Villa" }; // milik SELLER
const ORDER = "65f0000000000000000000b1";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SETTINGS = { qris_aktif: true, qris_payload: payload(), qris_merchant: "PLACEHOLDER" };

let account = 0;
let files;
beforeEach(() => (files = { saved: [], removed: [] }));

// Pembeli seperti yang dibaca dua jalur: sebagai id (halaman bayar) dan sebagai orang (daftar transaksi).
const person = (id) => ({ _id: id, name: "Budi", email: "b@a.test", no_hp: "0811", toString: () => id });

const order = (buyer, extra = {}) => ({
  _id: ORDER, user: person(buyer), penginapan: ROOM,
  check_in_date: new Date("2027-03-01"), check_out_date: new Date("2027-03-03"), jumlah_kamar: 1, total_harga: 500000,
  status_pembayaran: "pending", metode_bayar: "ipaymu", payment_id: "SESSION-1", createdAt: ago(0.5), ...extra,
});

async function setup(t, method) {
  account += 1;
  const buyer = `65f00000000000000000${String(account).padStart(4, "0")}`;
  const store = fakeOrders(t, { penginapan: [order(buyer, method === "qris" ? { metode_bayar: "qris", payment_id: undefined } : {})] }, SETTINGS);
  fakeLocks(t);
  t.mock.method(console, "warn", () => {});
  t.mock.method(proofStorage, "uploadProof", async (buffer) => {
    files.saved.push(buffer);
    return `https://res.cloudinary.com/test/image/authenticated/v1/bukti/${files.saved.length}.png`;
  });
  t.mock.method(proofStorage, "removeProof", async (url) => files.removed.push(url));
  const reconciles = [];
  t.mock.method(reconcile, "reconcileSoon", () => reconciles.push(1));
  t.mock.method(Penginapan, "find", (filter) => {
    const result = String(filter.penyedia) === SELLER ? [ROOM] : [];
    const chain = { select: () => chain, lean: () => chain, then: (resolve, reject) => Promise.resolve(result).then(resolve, reject) };
    return chain;
  });
  // Seller ini tidak punya rental atau pemandu wisata.
  for (const Model of [Rental, TourGuide]) {
    t.mock.method(Model, "find", () => {
      const chain = { select: () => chain, lean: () => chain, then: (resolve, reject) => Promise.resolve([]).then(resolve, reject) };
      return chain;
    });
    t.mock.method(Model, "exists", async () => null);
  }
  t.mock.method(Penginapan, "exists", async (filter) => (String(filter.penyedia) === SELLER && filter._id === ROOM._id ? { _id: ROOM._id } : null));
  t.mock.method(Penginapan, "findById", async () => ({ jumlahKamarTersedia: 1 }));
  const roles = { [ADMIN]: "admin", [SELLER]: "seller", [OTHER_SELLER]: "seller", [buyer]: "buyer" };
  t.mock.method(User, "findById", (id) => ({ select: async () => (roles[String(id)] ? { role: roles[String(id)] } : null) }));

  const router = express.Router().use("/payments", paymentRoutes).use("/transaksi", transactionRoutes).use("/admin", adminRoutes);
  const call = await serve(t, "/api", router);
  const tokens = {
    buyer: tokenFor({ id: buyer, role: "buyer" }),
    seller: tokenFor({ id: SELLER, role: "seller" }),
    other: tokenFor({ id: OTHER_SELLER, role: "seller" }),
    admin: tokenFor({ id: ADMIN, role: "admin" }),
  };

  const status = async () => (await call("GET", `/payments/status/penginapan/${ORDER}`, { token: tokens.buyer })).body.keadaan;
  const rowFor = async (who, path) => (await call("GET", path, { token: tokens[who] })).body.data.find((row) => row.id === ORDER);
  const sellerRow = () => rowFor("seller", "/transaksi/saya?page=1&limit=50");
  const adminRow = () => rowFor("admin", "/admin/transaksi?page=1&limit=50");
  const upload = async (file = PNG, name = "Budi Santoso") => {
    const form = new FormData();
    form.set("nama_pengirim", name);
    form.set("bukti", new Blob([file], { type: "image/png" }), "bukti.png");
    const response = new Response(form);
    return call("POST", `/payments/qris/penginapan/${ORDER}/bukti`, {
      token: tokens.buyer,
      headers: { "Content-Type": response.headers.get("content-type") },
      raw: Buffer.from(await response.arrayBuffer()),
    });
  };
  const decide = (who, aksi, alasan) => {
    const stored = store.penginapan[0].qris?.diunggah_at;
    return call("PUT", `/transaksi/qris/penginapan/${ORDER}`, {
      token: tokens[who],
      body: { aksi, alasan, diunggah_at: stored && new Date(stored).toISOString() },
    });
  };
  return { store, call, tokens, status, sellerRow, adminRow, upload, decide, reconciles };
}

describe("QRIS: dari bayar sampai lunas, tiap pihak melihat hal yang sama", () => {
  test("unggah, ditolak seller, unggah ulang, disetujui seller", async (t) => {
    const { store, status, sellerRow, adminRow, upload, decide } = await setup(t, "qris");

    assert.equal(await status(), "bisa_unggah");
    assert.equal((await sellerRow()).qris.status, null);

    assert.equal((await upload()).status, 200);
    assert.equal(await status(), "menunggu");
    let row = await sellerRow();
    assert.equal(row.status, "pending");
    assert.equal(row.qris.status, "menunggu");
    assert.equal(row.qris.nama_pengirim, "Budi Santoso");

    assert.equal((await decide("seller", "tolak", "Nominal tidak sesuai")).status, 200);
    assert.equal(await status(), "ditolak");
    row = await sellerRow();
    assert.equal(row.qris.status, "ditolak");
    assert.equal(row.qris.alasan_tolak, "Nominal tidak sesuai");
    assert.equal(row.status, "pending", "ditolak belum berarti batal: pembeli boleh mencoba lagi");

    assert.equal((await upload(Buffer.concat([PNG, Buffer.from([4])]))).status, 200);
    assert.equal(await status(), "menunggu");

    assert.equal((await decide("seller", "setujui")).status, 200);
    assert.equal(await status(), "lunas");
    assert.equal((await sellerRow()).status, "paid");
    assert.equal((await adminRow()).status, "paid");
    assert.equal(store.penginapan[0].qris.diputuskan_oleh, SELLER);
    assert.equal(files.removed.length >= 1, true, "bukti yang ditolak dibuang saat unggah ulang");
  });

  test("setelah lunas tidak ada yang bisa mengubahnya lagi, termasuk admin dan pembeli", async (t) => {
    const { store, upload, decide, status } = await setup(t, "qris");
    await upload();
    await decide("seller", "setujui");

    assert.equal((await decide("admin", "batalkan", "salah")).status, 409);
    assert.equal((await decide("seller", "tolak", "salah")).status, 409);
    assert.equal((await upload(Buffer.concat([PNG, Buffer.from([9])]))).status, 409);
    assert.equal(store.penginapan[0].status_pembayaran, "paid");
    assert.equal(await status(), "lunas");
  });

  test("dibatalkan seller: pembeli melihat dibatalkan, seller dan admin melihat alasannya sebagai status batal", async (t) => {
    const { status, sellerRow, adminRow, upload, decide } = await setup(t, "qris");
    await upload();
    assert.equal((await decide("seller", "batalkan", "Uang tidak masuk")).status, 200);

    assert.equal(await status(), "dibatalkan");
    assert.equal((await sellerRow()).status, "cancelled");
    assert.equal((await adminRow()).status, "cancelled");
  });

  test("seller lain tidak melihat dan tidak bisa memutuskan pesanan ini sama sekali", async (t) => {
    const { call, tokens, upload, decide, store } = await setup(t, "qris");
    await upload();

    const theirs = await call("GET", "/transaksi/saya?page=1&limit=50", { token: tokens.other });
    assert.deepEqual(theirs.body.data, []);
    assert.equal((await decide("other", "setujui")).status, 404);
    assert.equal((await call("GET", `/transaksi/qris/penginapan/${ORDER}/bukti`, { token: tokens.other })).status, 404);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });

  test("pembeli tidak bisa menyetujui pesanannya sendiri", async (t) => {
    const { decide, upload, store } = await setup(t, "qris");
    await upload();
    assert.equal((await decide("buyer", "setujui")).status, 403);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });
});

// Notifikasi iPaymu yang sah, ditandatangani dengan nomor VA.
function webhook({ reference = `PNG-${ORDER}`, trxId = "4719" } = {}) {
  const body = { trx_id: trxId, reference_id: reference, sid: "SESSION-1", status: "berhasil", status_code: "1" };
  const canonical = JSON.stringify({ additional_info: [], reference_id: reference, sid: "SESSION-1", status: "berhasil", status_code: 1, trx_id: Number(trxId) });
  return { body, signature: crypto.createHmac("sha256", process.env.IPAYMU_VA).update(canonical).digest("hex") };
}
const iPaymuSays = (data) => () => ({ payload: { Status: 200, Success: true, Data: { ReferenceId: `PNG-${ORDER}`, SessionId: "SESSION-1", Amount: 500000, Status: 1, TransactionId: 4719, ...data } } });
const sendWebhook = (call, hook = webhook()) =>
  call("POST", "/payments/ipaymu/notify", {
    headers: { "X-Signature": hook.signature, "Content-Type": "application/x-www-form-urlencoded" },
    raw: new URLSearchParams(hook.body).toString(),
  });

describe("iPaymu: webhook yang datang setelah pembeli kembali", () => {
  test("menunggu, lalu lunas otomatis; seller tidak perlu mengecek apa pun", async (t) => {
    const { call, status, sellerRow, adminRow, reconciles } = await setup(t, "ipaymu");

    assert.equal(await status(), "menunggu_bayar");
    assert.equal(reconciles.length, 1, "pembeli yang menunggu memicu pencocokan ke iPaymu");

    fakeIpaymu(t, iPaymuSays({}));
    assert.equal((await sendWebhook(call)).status, 200);

    assert.equal(await status(), "lunas");
    const seller = await sellerRow();
    assert.equal(seller.status, "paid");
    assert.equal(seller.metode, "ipaymu");
    assert.equal("trx" in seller, false, "seller tidak menerima ID transaksi iPaymu");
    const admin = await adminRow();
    assert.equal(admin.status, "paid");
    assert.equal(admin.trx, "4719");
    assert.equal(admin.reason, null);
  });

  test("notifikasi yang dikirim dua kali tidak mengubah apa pun dan tidak menandai pembayaran ganda", async (t) => {
    const { call, adminRow, status } = await setup(t, "ipaymu");
    fakeIpaymu(t, iPaymuSays({}));
    await sendWebhook(call);
    await sendWebhook(call);

    assert.equal(await status(), "lunas");
    assert.equal((await adminRow()).reason, null);
  });

  test("nominal kurang: tetap menunggu, admin diberi catatan, seller tidak melihat catatannya", async (t) => {
    const { call, status, sellerRow, adminRow } = await setup(t, "ipaymu");
    fakeIpaymu(t, iPaymuSays({ Amount: 100000 }));
    await sendWebhook(call);

    assert.equal(await status(), "menunggu_bayar");
    assert.equal((await sellerRow()).status, "pending");
    assert.match((await adminRow()).reason, /Nominal kurang/);
    assert.equal("reason" in (await sellerRow()), false);
  });

  test("iPaymu menjawab kedaluwarsa: pembeli dan admin melihat kedaluwarsa, bukan gagal", async (t) => {
    const { call, status, adminRow } = await setup(t, "ipaymu");
    fakeIpaymu(t, iPaymuSays({ Status: -2 }));
    await sendWebhook(call);

    assert.equal(await status(), "kedaluwarsa");
    const row = await adminRow();
    assert.equal(row.status, "failed");
    assert.equal(row.expired, true);
  });

  test("iPaymu menjawab batal: tetap gagal, tidak ditandai kedaluwarsa", async (t) => {
    const { call, status, adminRow } = await setup(t, "ipaymu");
    fakeIpaymu(t, iPaymuSays({ Status: 2 }));
    await sendWebhook(call);

    assert.equal(await status(), "dibatalkan");
    assert.equal((await adminRow()).expired, false);
  });

  test("dibayar setelah pesanan dibatalkan: tetap batal, uangnya dicatat untuk admin", async (t) => {
    const { call, store, status, adminRow } = await setup(t, "ipaymu");
    store.penginapan[0].status_pembayaran = "cancelled";
    fakeIpaymu(t, iPaymuSays({}));
    await sendWebhook(call);

    assert.equal(await status(), "dibatalkan");
    assert.match((await adminRow()).reason, /dibatalkan/i);
  });

  test("klaim berhasil yang dipalsukan (tanda tangan salah) tidak mengubah apa pun", async (t) => {
    const { call, store, status } = await setup(t, "ipaymu");
    const sent = fakeIpaymu(t, iPaymuSays({}));
    const forged = { ...webhook(), signature: "0".repeat(64) };

    assert.equal((await sendWebhook(call, forged)).status, 401);
    assert.equal(sent.length, 0);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
    assert.equal(await status(), "menunggu_bayar");
  });

  test("seller tidak bisa melunasi atau membatalkan pesanan iPaymu dengan tangannya sendiri", async (t) => {
    const { call, tokens, store } = await setup(t, "ipaymu");
    for (const aksi of ["setujui", "batalkan", "tolak"]) {
      const res = await call("PUT", `/transaksi/qris/penginapan/${ORDER}`, {
        token: tokens.seller,
        body: { aksi, alasan: "coba", diunggah_at: new Date().toISOString() },
      });
      assert.equal(res.status, 409, aksi); // bukan pesanan QRIS yang menunggu
    }
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });
});
