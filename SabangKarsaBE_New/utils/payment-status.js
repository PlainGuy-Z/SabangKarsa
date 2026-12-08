// Mengubah status pesanan berdasarkan jawaban iPaymu. Dipakai notifikasi dan cek ulang.
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const BOOKING_TYPES = {
  PNG: { Model: Booking, totalKey: "total_harga" },
  RNT: { Model: BookingRental, totalKey: "totalHarga" },
  TG: { Model: BookingTourGuide, totalKey: "totalHarga" },
};

// Kode status dari iPaymu.
const PAID = [1, 6, 7]; // berhasil, berhasil belum cair, escrow
const FAILED = [-2, 2, 5]; // kedaluwarsa, batal, gagal

const sameSession = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase();

async function applyStatus({ Model, totalKey, booking }, transaction) {
  const status = Number(transaction.Status);

  if (PAID.includes(status)) {
    if (!(Number(transaction.Amount) >= booking[totalKey])) {
      console.warn(`Nominal iPaymu kurang untuk pesanan ${booking._id}; perlu dicek manual`);
      return;
    }
    // Pesanan yang sudah dibatalkan admin tidak dihidupkan lagi.
    await Model.updateOne(
      { _id: booking._id, status_pembayaran: { $in: ["pending", "failed"] } },
      { status_pembayaran: "paid" }
    );
  } else if (FAILED.includes(status)) {
    await Model.updateOne({ _id: booking._id, status_pembayaran: "pending" }, { status_pembayaran: "failed" });
  }
}

module.exports = { BOOKING_TYPES, PAID, sameSession, applyStatus };
