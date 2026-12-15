// Daftar transaksi dan keputusan QRIS dengan MongoDB sungguhan: kolom tersembunyi, populate, dan filter.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const mongoose = require("mongoose");
const { tokenFor, serve } = require("../helpers");

const User = require("../../models/User");
const Rental = require("../../models/Rental");
const Penginapan = require("../../models/Penginapan");
const Booking = require("../../models/Booking");
const BookingRental = require("../../models/BookingRental");
const BookingTourGuide = require("../../models/BookingTourGuide");
const TourGuide = require("../../models/TourGuide");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const MODELS = [User, Rental, Penginapan, TourGuide, Booking, BookingRental, BookingTourGuide];

before(async () => {
  if (!URI) return;
  await mongoose.connect(URI, { dbName: `sabang_uji_${crypto.randomUUID().slice(0, 8)}` });
  await Promise.all(MODELS.map((Model) => Model.init()));
});
after(async () => {
  if (!URI) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
beforeEach(async () => {
  if (URI) await Promise.all(MODELS.map((Model) => Model.deleteMany({})));
});

const person = (name, role) => User.create({ name, email: `${name.toLowerCase()}@a.test`, password: "hash", role });
const UPLOADED = new Date("2027-01-01T00:00:00.000Z");

async function world(t) {
  const [admin, sellerA, sellerB, buyer] = await Promise.all([person("Admin", "admin"), person("SellerA", "seller"), person("SellerB", "seller"), person("Budi", "buyer")]);
  const place = await Penginapan.create({ nama: "Pondok", lokasi: "Iboih", namaPenyedia: "A", tipePeningapan: "homestay", hargaPerMalam: 250000, penyedia: sellerA._id, jumlahKamarTersedia: 3 });
  const motor = await Rental.create({ name: "Motor", type: "motor", harga: 100000, penyedia: sellerB._id, namaPenyedia: "B", no_telepon: "08" });
  const stay = { user: buyer._id, penginapan: place._id, check_in_date: new Date("2027-03-01"), check_out_date: new Date("2027-03-03"), jumlah_kamar: 1, total_harga: 500000 };
  const proof = { status: "menunggu", diunggah_at: UPLOADED, nama_pengirim: "Budi Santoso", bukti_url: "https://res.cloudinary.com/test/image/authenticated/v1/x/1.png", bukti_hash: "h".repeat(64) };

  const paid = await Booking.create({ ...stay, status_pembayaran: "paid", trx_id: "4719", payment_id: "S-1" });
  const waiting = await Booking.create({ ...stay, check_in_date: new Date("2027-05-01"), check_out_date: new Date("2027-05-03"), metode_bayar: "qris", qris: proof });
  // Pesanan lama tidak punya kolom metode_bayar sama sekali dan dianggap iPaymu.
  const legacy = await Booking.collection.insertOne({ ...stay, check_in_date: new Date("2027-06-01"), check_out_date: new Date("2027-06-03"), status_pembayaran: "pending", createdAt: new Date(), updatedAt: new Date() });
  const decided = await BookingRental.create({
    user: buyer._id, rental: motor._id, tanggalMulai: new Date("2027-03-01"), tanggalSelesai: new Date("2027-03-03"), totalHarga: 200000,
    status_pembayaran: "paid", metode_bayar: "qris", qris: { diputuskan_oleh: sellerB._id, diputuskan_at: new Date(), nama_pengirim: "Budi", bukti_url: proof.bukti_url },
  });

  const router = express.Router()
    .use("/admin", require("../../routes/adminUserRoutes"))
    .use("/transaksi", require("../../routes/transactionRoutes"))
    .use("/payments", require("../../routes/paymentRoutes"));
  const call = await serve(t, "/api", router);
  const token = (who, role) => tokenFor({ id: String(who._id), role });
  return { call, admin, sellerA, sellerB, buyer, paid, waiting, legacy, decided, token };
}

const ids = (res) => res.body.data.map((row) => row.id).sort();

test("admin melihat semuanya dengan nama pemutus; seller hanya miliknya tanpa kolom rahasia", { skip }, async (t) => {
  const w = await world(t);
  const all = await w.call("GET", "/admin/transaksi?page=1&limit=50", { token: w.token(w.admin, "admin") });
  assert.equal(all.status, 200);
  assert.equal(all.body.total, 4);
  assert.equal(all.body.data.find((row) => row.id === String(w.paid._id)).trx, "4719");
  assert.equal(all.body.data.find((row) => row.id === String(w.decided._id)).qris.diputuskan_oleh, "SellerB");

  const mine = await w.call("GET", "/transaksi/saya?page=1&limit=50", { token: w.token(w.sellerA, "seller") });
  assert.deepEqual(ids(mine), [String(w.paid._id), String(w.waiting._id), String(w.legacy.insertedId)].sort());
  const text = JSON.stringify(mine.body);
  for (const secret of ["4719", "bukti_url", "bukti_hash", "res.cloudinary.com", "diputuskan"]) assert.equal(text.includes(secret), false, secret);
  assert.equal(mine.body.data.find((row) => row.id === String(w.waiting._id)).qris.nama_pengirim, "Budi Santoso");
});

test("saringan metode memperlakukan pesanan lama tanpa kolom sebagai iPaymu", { skip }, async (t) => {
  const w = await world(t);
  const admin = w.token(w.admin, "admin");
  const ipaymu = await w.call("GET", "/admin/transaksi?page=1&limit=50&metode=ipaymu", { token: admin });
  assert.deepEqual(ids(ipaymu), [String(w.paid._id), String(w.legacy.insertedId)].sort());
  const waiting = await w.call("GET", "/admin/transaksi?page=1&limit=50&status=menunggu", { token: admin });
  assert.deepEqual(ids(waiting), [String(w.waiting._id)]);
  const injected = await w.call("GET", "/admin/transaksi?page=1&limit=50&status[$ne]=paid&kind[$gt]=", { token: admin });
  assert.equal(injected.body.total, 4);
});

test("seller menyetujui bukti layanannya sendiri; seller lain 404; bukti yang sudah diputuskan 409", { skip }, async (t) => {
  const w = await world(t);
  const decide = (who, role) =>
    w.call("PUT", `/transaksi/qris/penginapan/${w.waiting._id}`, { token: w.token(who, role), body: { aksi: "setujui", diunggah_at: UPLOADED.toISOString() } });

  assert.equal((await decide(w.sellerB, "seller")).status, 404);
  assert.equal((await Booking.findById(w.waiting._id)).status_pembayaran, "pending");
  assert.equal((await decide(w.sellerA, "seller")).status, 200);
  const saved = await Booking.findById(w.waiting._id).select("+qris.diputuskan_oleh");
  assert.equal(saved.status_pembayaran, "paid");
  assert.equal(String(saved.qris.diputuskan_oleh), String(w.sellerA._id));
  assert.equal((await decide(w.sellerA, "seller")).status, 409);
  assert.equal((await decide(w.admin, "admin")).status, 409);
});

test("status pembayaran hanya untuk pembeli pemilik pesanan", { skip }, async (t) => {
  const w = await world(t);
  const status = (who, role, order) => w.call("GET", `/payments/status/penginapan/${order._id}`, { token: w.token(who, role) });
  assert.equal((await status(w.buyer, "buyer", w.paid)).body.keadaan, "lunas");
  assert.equal((await status(w.buyer, "buyer", w.waiting)).body.keadaan, "menunggu");
  assert.equal((await status(w.sellerA, "seller", w.paid)).status, 404);
});

test("pending dan kedaluwarsa saling melengkapi dengan MongoDB sungguhan", { skip }, async (t) => {
  const w = await world(t);
  const stale = await Booking.create({
    user: w.buyer._id, penginapan: w.paid.penginapan, check_in_date: new Date("2027-07-01"), check_out_date: new Date("2027-07-02"),
    jumlah_kamar: 1, total_harga: 100000,
  });
  await Booking.collection.updateOne({ _id: stale._id }, { $set: { createdAt: new Date(Date.now() - 5 * 3600 * 1000) } });
  const admin = w.token(w.admin, "admin");
  const list = (status) => w.call("GET", `/admin/transaksi?page=1&limit=50&status=${status}`, { token: admin });

  const expired = await list("kedaluwarsa");
  assert.deepEqual(ids(expired), [String(stale._id)]);
  assert.equal(expired.body.data[0].expired, true);
  const pending = await list("pending");
  assert.deepEqual(ids(pending), [String(w.waiting._id), String(w.legacy.insertedId)].sort());
  const parts = await Promise.all(["pending", "kedaluwarsa", "paid", "cancelled", "failed"].map(list));
  assert.equal(parts.reduce((sum, res) => sum + res.body.total, 0), 5); // 4 pesanan awal + 1 yang kedaluwarsa
});
