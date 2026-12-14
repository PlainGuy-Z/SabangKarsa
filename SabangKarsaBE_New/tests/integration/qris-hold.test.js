// Aturan tahan tanggal QRIS dijalankan sebagai query MongoDB sungguhan.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
require("../helpers");

const BookingRental = require("../../models/BookingRental");
const { activeBookingFilter, uploadClauses, abandonedClauses } = require("../../utils/booking");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const NOW = new Date("2027-01-02T12:00:00Z");
const ago = (hours) => new Date(NOW.getTime() - hours * 60 * 60 * 1000);

// [nama, umur jam, isi, tanggal ditahan, boleh unggah, dihitung terbengkalai]
const CASES = [
  ["lama tanpa metode, 1 jam", 1, {}, true, false, false],
  ["lama tanpa metode, 3 jam", 3, {}, false, false, true],
  ["ipaymu 3 jam", 3, { metode_bayar: "ipaymu" }, false, false, true],
  ["ipaymu 25 jam", 25, { metode_bayar: "ipaymu" }, false, false, false],
  ["ipaymu batal", 1, { metode_bayar: "ipaymu", status_pembayaran: "cancelled" }, false, false, true],
  ["qris 3 jam", 3, { metode_bayar: "qris" }, true, true, false],
  ["qris 23 jam", 23, { metode_bayar: "qris" }, true, true, false],
  ["qris 25 jam", 25, { metode_bayar: "qris" }, false, false, true],
  ["qris 49 jam", 49, { metode_bayar: "qris" }, false, false, false],
  ["qris menunggu 10 hari", 240, { metode_bayar: "qris", qris: { status: "menunggu" } }, true, false, false],
  ["qris ditolak, masih ada waktu", 240, { metode_bayar: "qris", qris: { status: "ditolak", batas_unggah_ulang: ago(-1) } }, true, true, false],
  ["qris ditolak, lewat", 30, { metode_bayar: "qris", qris: { status: "ditolak", batas_unggah_ulang: ago(1) } }, false, false, true],
  ["qris ditolak, lewat lama", 60, { metode_bayar: "qris", qris: { status: "ditolak", batas_unggah_ulang: ago(30) } }, false, false, false],
  ["qris lunas", 240, { metode_bayar: "qris", status_pembayaran: "paid" }, true, false, false],
];

before(async () => {
  if (!URI) return;
  await mongoose.connect(URI, { dbName: `sabang_qrishold_${crypto.randomUUID().slice(0, 8)}` });
  delete process.env.PAYMENT_EXPIRY_HOURS;
  // Ditulis langsung ke koleksi: kolom yang tidak ada benar-benar tidak ada, seperti data lama.
  await BookingRental.collection.insertMany(
    CASES.map(([name, hours, extra]) => ({ nama: name, status_pembayaran: "pending", createdAt: ago(hours), ...extra }))
  );
});

after(async () => {
  if (!URI) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const names = async (filter) => (await BookingRental.collection.find(filter).toArray()).map((doc) => doc.nama).sort();
const expected = (column) => CASES.filter((row) => row[column]).map((row) => row[0]).sort();

test("filter tanggal ditahan", { skip }, async () => {
  assert.deepEqual(await names(activeBookingFilter(NOW)), expected(3));
});

test("filter boleh unggah bukti", { skip }, async () => {
  assert.deepEqual(await names({ $or: uploadClauses(NOW) }), expected(4));
});

test("filter pesanan terbengkalai", { skip }, async () => {
  assert.deepEqual(await names({ $or: abandonedClauses(NOW) }), expected(5));
});
