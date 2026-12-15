const mongoose = require("mongoose");
const { paymentMethodFields } = require("../utils/booking-fields");

const bookingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  penginapan: { type: mongoose.Schema.Types.ObjectId, ref: "Penginapan", required: true },
  check_in_date: { type: Date, required: true },
  check_out_date: { type: Date, required: true },
  jumlah_kamar: { type: Number, required: true },
  total_harga: { type: Number, required: true },
  status_pembayaran: {
    type: String,
    enum: ["pending", "paid", "failed", "cancelled"],
    default: "pending"
  },
  status_ipaymu: Number, // kode iPaymu saat pesanan digagalkan: -2 kedaluwarsa, 2 batal, 5 gagal
  payment_id: String,
  perlu_tinjauan: String, // alasan pembayaran ini harus dicek manual
  tinjauan_selesai: Date, // kapan admin menutup catatannya
  trx_id: String, // transaksi iPaymu yang melunasi
  ip_tag: { type: String, select: false }, // hanya diisi bila batas per IP dinyalakan
  ...paymentMethodFields,
}, { timestamps: true });

bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ "qris.status": 1 });
bookingSchema.index({ "qris.bukti_hash": 1 });
bookingSchema.index({ penginapan: 1, createdAt: -1 });

module.exports = mongoose.model("Booking", bookingSchema);
