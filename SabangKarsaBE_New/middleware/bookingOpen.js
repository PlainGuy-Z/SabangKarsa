// Menahan pesanan baru saat admin menutup pemesanan. Pembayaran pesanan lama tidak lewat sini.
const { bookingClosed, BOOKING_CLOSED } = require("../utils/payment-method");

module.exports = async function bookingOpen(req, res, next) {
  try {
    if (await bookingClosed()) return res.status(503).json({ error: BOOKING_CLOSED });
    next();
  } catch (err) {
    console.error("Gagal membaca status pemesanan:", err.message);
    res.status(500).json({ error: "Terjadi kesalahan pada server" });
  }
};
