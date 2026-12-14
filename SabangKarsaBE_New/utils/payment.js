const ipaymu = require("./ipaymu");
const { BOOKING_TYPES } = require("./payment-status");

const PAYMENT_UNAVAILABLE = "Pembayaran belum tersedia. Silakan coba lagi nanti.";
const PAYMENT_FAILED = "Gagal membuat pembayaran. Silakan coba lagi.";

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

module.exports = { startPayment, PAYMENT_UNAVAILABLE, PAYMENT_FAILED };
