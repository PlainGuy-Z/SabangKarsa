const ipaymu = require("../utils/ipaymu");
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const BOOKING_TYPES = {
  PNG: { Model: Booking, totalKey: "total_harga" },
  RNT: { Model: BookingRental, totalKey: "totalHarga" },
  TG: { Model: BookingTourGuide, totalKey: "totalHarga" },
};

// Kode status dari Cek Transaksi iPaymu.
const PAID = [1, 6, 7]; // berhasil, berhasil belum cair, escrow
const FAILED = [-2, 2, 5]; // kedaluwarsa, batal, gagal

const sameSession = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase();

// Cari pesanan milik transaksi ini. Referensi dari iPaymu lebih dipercaya daripada
// isi notifikasi; bila iPaymu tidak mengirimnya, ID sesi pesanan harus cocok.
async function findBooking(transaction, notified) {
  const reference = String(transaction.ReferenceId || notified.reference_id || "");
  const match = /^(PNG|RNT|TG)-([0-9a-f]{24})$/i.exec(reference);
  if (!match) return null;

  const type = BOOKING_TYPES[match[1].toUpperCase()];
  const booking = await type.Model.findById(match[2]);
  if (!booking) return null;
  if (!transaction.ReferenceId && !sameSession(transaction.SessionId, booking.payment_id)) return null;
  return { ...type, booking };
}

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

// Notifikasi dari iPaymu (publik). Isinya hanya dianggap petunjuk:
// status pesanan diambil dari Cek Transaksi.
exports.handleNotify = async (req, res) => {
  if (!ipaymu.isConfigured()) {
    return res.status(503).json({ error: "Pembayaran belum dikonfigurasi" });
  }
  const notified = req.body || {};
  if (!ipaymu.verifyCallbackSignature(notified, req.get("x-signature"))) {
    console.warn("Notifikasi iPaymu ditolak: tanda tangan tidak cocok");
    return res.status(401).json({ error: "Tanda tangan tidak valid" });
  }
  const transactionId = String(notified.trx_id ?? "");
  if (!/^\d+$/.test(transactionId)) {
    return res.status(400).json({ error: "trx_id tidak valid" });
  }

  let transaction;
  try {
    transaction = await ipaymu.checkTransaction(transactionId);
  } catch (err) {
    console.error("Cek transaksi iPaymu gagal:", err.message);
    return res.status(502).json({ error: "Cek transaksi gagal" }); // iPaymu akan mengirim ulang
  }

  try {
    const found = await findBooking(transaction, notified);
    if (found) {
      await applyStatus(found, transaction);
    } else {
      console.warn(`Notifikasi iPaymu trx ${transactionId} tidak cocok dengan pesanan mana pun`);
    }
    res.json({ status: "OK" });
  } catch (err) {
    console.error("Gagal memproses notifikasi iPaymu:", err.message);
    res.status(500).json({ error: "Gagal memproses notifikasi" });
  }
};
