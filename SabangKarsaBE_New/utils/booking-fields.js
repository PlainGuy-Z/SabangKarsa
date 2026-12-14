// Kolom metode bayar yang sama untuk ketiga jenis pesanan.
// Isi bukti tidak ikut terkirim ke pembeli atau penjual kecuali diminta.
const mongoose = require("mongoose");

const hidden = (type) => ({ type, select: false });

const paymentMethodFields = {
  // Pesanan lama tidak punya kolom ini dan dianggap iPaymu.
  metode_bayar: { type: String, enum: ["ipaymu", "qris"], default: "ipaymu" },
  qris: {
    status: { type: String, enum: ["menunggu", "ditolak"] },
    diunggah_at: Date,
    batas_unggah_ulang: Date,
    alasan_tolak: hidden(String),
    nama_pengirim: hidden(String),
    bukti_url: hidden(String),
    bukti_hash: hidden(String),
    diputuskan_oleh: hidden(mongoose.Schema.Types.ObjectId),
    diputuskan_at: hidden(Date),
  },
};

module.exports = { paymentMethodFields };
