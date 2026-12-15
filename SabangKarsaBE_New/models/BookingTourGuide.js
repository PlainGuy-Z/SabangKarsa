const mongoose = require("mongoose");
const { paymentMethodFields } = require("../utils/booking-fields");

const bookingTourGuideSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tourGuide: { type: mongoose.Schema.Types.ObjectId, ref: "TourGuide", required: true },
  tanggalMulai: { type: Date, required: true },
  tanggalSelesai: { type: Date, required: true },
  lokasiJemput: { type: String, required: true },
  totalHarga: { type: Number, required: true },
  payment_id: { type: String }, // ID sesi pembayaran iPaymu
  perlu_tinjauan: String, // alasan pembayaran ini harus dicek manual
  tinjauan_selesai: Date, // kapan admin menutup catatannya
  trx_id: String, // transaksi iPaymu yang melunasi
  ip_tag: { type: String, select: false }, // hanya diisi bila batas per IP dinyalakan
  ...paymentMethodFields,
  status_pembayaran: {
    type: String,
    enum: ["pending", "paid", "failed", "cancelled"],
    default: "pending"
  },
  status_ipaymu: Number // kode iPaymu saat pesanan digagalkan: -2 kedaluwarsa, 2 batal, 5 gagal
}, { timestamps: true });

bookingTourGuideSchema.index({ user: 1, createdAt: -1 });
bookingTourGuideSchema.index({ "qris.status": 1 });
bookingTourGuideSchema.index({ "qris.bukti_hash": 1 });
bookingTourGuideSchema.index({ tourGuide: 1, createdAt: -1 });

module.exports = mongoose.model("BookingTourGuide", bookingTourGuideSchema);
