const ipaymu = require("./ipaymu");
const { BOOKING_TYPES } = require("./payment-status");
const { MAX_AMOUNT } = require("./qris");

const PAYMENT_UNAVAILABLE = "Pembayaran belum tersedia. Silakan coba lagi nanti.";
const PAYMENT_FAILED = "Gagal membuat pembayaran. Silakan coba lagi.";

// Diperiksa sebelum pesanan dibuat, supaya tanggal tidak tertahan pesanan yang tak bisa dibayar.
const QRIS_OVER_LIMIT =
  "Total melebihi batas QRIS Rp10.000.000 per transaksi. Kurangi jumlah hari atau kamar, atau hubungi admin.";
const overQrisLimit = (metode, total) => metode === "qris" && total > MAX_AMOUNT;

// Membuat halaman bayar untuk pesanan baru. Pesanan dihapus bila gagal,
// supaya tanggalnya tidak tertahan. Mengembalikan URL atau null.
async function startPayment(booking, prefix, { product, description, amount, user }) {
  // QRIS tidak butuh iPaymu: web menampilkannya di halaman pemesanan. Alamat ini membuka
  // pesanannya di Pesanan Saya, untuk klien yang hanya mengikuti alamat.
  if (booking.metode_bayar === "qris") {
    return `/pesanan?tab=${BOOKING_TYPES[prefix].kind.toLowerCase()}&bayar=${booking._id}`;
  }
  try {
    const { sessionId, url } = await ipaymu.createPayment({
      referenceId: `${prefix}-${booking._id}`,
      product,
      description,
      amount,
      buyerName: user.name,
      buyerEmail: user.email,
    });
    booking.payment_id = sessionId;
    await booking.save();
    return url;
  } catch (err) {
    console.error("Gagal membuat pembayaran:", err.message);
    await booking.deleteOne();
    return null;
  }
}

module.exports = { startPayment, overQrisLimit, QRIS_OVER_LIMIT, PAYMENT_UNAVAILABLE, PAYMENT_FAILED };
