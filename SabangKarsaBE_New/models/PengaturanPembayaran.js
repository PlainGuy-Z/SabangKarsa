const mongoose = require("mongoose");

// Satu dokumen saja: mode pembayaran yang sedang dipakai untuk pesanan baru.
const schema = new mongoose.Schema(
  {
    _id: { type: String, default: "pembayaran" },
    qris_aktif: { type: Boolean, default: false },
    pemesanan_ditutup: { type: Boolean, default: false }, // saklar admin: tahan semua pesanan baru
    qris_payload: String, // isi QRIS merchant, tanpa nominal
    qris_merchant: String,
    diubah_oleh: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("PengaturanPembayaran", schema);
