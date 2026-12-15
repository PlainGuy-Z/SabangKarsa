// Mengubah status pesanan berdasarkan jawaban iPaymu. Dipakai notifikasi dan cek ulang.
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const Penginapan = require("../models/Penginapan");

const BOOKING_TYPES = {
  PNG: { Model: Booking, kind: "penginapan", label: "nama", totalKey: "total_harga", item: "penginapan", from: "check_in_date", to: "check_out_date" },
  RNT: { Model: BookingRental, kind: "rental", label: "name", totalKey: "totalHarga", item: "rental", from: "tanggalMulai", to: "tanggalSelesai" },
  TG: { Model: BookingTourGuide, kind: "tourGuide", label: "name", totalKey: "totalHarga", item: "tourGuide", from: "tanggalMulai", to: "tanggalSelesai" },
};

// Kode status dari iPaymu.
const PAID = [1, 6, 7]; // berhasil, berhasil belum cair, escrow
const FAILED = [-2, 2, 5]; // kedaluwarsa, batal, gagal
const REFUNDED = 3;
const IPAYMU_EXPIRED = -2;

// Gagal karena iPaymu menyatakan waktunya habis, bukan karena dibatalkan atau ditolak.
const expiredAtIpaymu = (booking) => booking.status_pembayaran === "failed" && booking.status_ipaymu === IPAYMU_EXPIRED;

const sameSession = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase();

// Catatan untuk diperiksa manusia; tampil di /api/admin/pembayaran-bermasalah.
// Notifikasi yang berulang tidak membuka lagi catatan yang sudah ditutup admin.
async function flag(Model, filter, reason) {
  const result = await Model.updateOne(
    { ...filter, perlu_tinjauan: { $ne: reason } },
    { perlu_tinjauan: reason, tinjauan_selesai: null }
  );
  if (result.matchedCount) console.warn(`Pesanan ${filter._id} perlu dicek manual: ${reason}`);
}

// Pembayaran bisa datang setelah tanggalnya dilepas dan dibayar orang lain.
async function isOverbooked({ Model, item, from, to, booking }) {
  const paid = await Model.find({
    [item]: booking[item],
    status_pembayaran: "paid",
    [from]: { $lt: booking[to] },
    [to]: { $gt: booking[from] },
  });
  if (paid.length < 2) return false;
  if (item !== "penginapan") return true;
  const place = await Penginapan.findById(booking.penginapan);
  const rooms = paid.reduce((sum, other) => sum + other.jumlah_kamar, 0);
  return Boolean(place) && rooms > place.jumlahKamarTersedia;
}

async function applyStatus(found, transaction) {
  const { Model, totalKey, booking } = found;
  const status = Number(transaction.Status);

  if (PAID.includes(status)) {
    if (!(Number(transaction.Amount) >= booking[totalKey])) {
      const detail = `dibayar ${transaction.Amount}, biaya ${transaction.Fee ?? "?"}, tagihan ${booking[totalKey]}`;
      await flag(Model, { _id: booking._id }, `Nominal kurang: ${detail}`);
      return;
    }
    // Pesanan yang sudah dibatalkan tidak dihidupkan lagi.
    const trx = transaction.TransactionId ? String(transaction.TransactionId) : null;
    const result = await Model.updateOne(
      { _id: booking._id, status_pembayaran: { $in: ["pending", "failed"] } },
      { status_pembayaran: "paid", ...(trx && { trx_id: trx }) }
    );
    if (!result.modifiedCount) {
      await flag(Model, { _id: booking._id, status_pembayaran: "cancelled" }, "Dibayar setelah pesanan dibatalkan");
      // Satu pesanan bisa punya beberapa transaksi (misalnya pembeli ganti metode lalu membayar keduanya).
      if (trx) {
        const other = { _id: booking._id, status_pembayaran: "paid", trx_id: { $exists: true, $ne: trx } };
        await flag(Model, other, `Dibayar lebih dari sekali: transaksi tambahan ${trx}`);
      }
    } else if (await isOverbooked(found)) {
      await flag(Model, { _id: booking._id }, "Jadwal bentrok dengan pesanan lunas lain");
    }
  } else if (status === REFUNDED) {
    await flag(Model, { _id: booking._id }, "iPaymu melaporkan refund");
  } else if (FAILED.includes(status)) {
    await Model.updateOne({ _id: booking._id, status_pembayaran: "pending" }, { status_pembayaran: "failed", status_ipaymu: status });
  }
}

module.exports = { BOOKING_TYPES, PAID, IPAYMU_EXPIRED, expiredAtIpaymu, sameSession, applyStatus, flag, isOverbooked };
