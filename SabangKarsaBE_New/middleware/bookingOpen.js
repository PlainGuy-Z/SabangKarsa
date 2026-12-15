// Menahan pesanan baru saat admin menutup pemesanan. Pembayaran pesanan lama tidak lewat sini.
// Pengaturan yang dibaca di sini juga dipakai controller untuk memilih metode bayar, supaya saklar
// dan metode diputuskan dari satu bacaan yang sama.
const { getSettings, isClosed, BOOKING_CLOSED } = require("../utils/payment-method");

module.exports = async function bookingOpen(req, res, next) {
  try {
    const settings = await getSettings();
    if (isClosed(settings)) return res.status(503).json({ error: BOOKING_CLOSED });
    req.paymentSettings = settings;
    next();
  } catch (err) {
    console.error("Gagal membaca status pemesanan:", err.message);
    res.status(500).json({ error: "Terjadi kesalahan pada server" });
  }
};
