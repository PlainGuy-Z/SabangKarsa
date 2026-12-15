// Metode pembayaran untuk pesanan baru, dan apakah pesanan baru sedang ditutup.
// Pesanan lama membawa metodenya sendiri.
const PengaturanPembayaran = require("../models/PengaturanPembayaran");

const SETTINGS_ID = "pembayaran";
const BOOKING_CLOSED = "Pemesanan sedang ditutup sementara.";

const getSettings = () => PengaturanPembayaran.findById(SETTINGS_ID);

const methodOf = (settings) => (settings?.qris_aktif && settings.qris_payload ? "qris" : "ipaymu");

// Kolom yang belum ada berarti terbuka, supaya deploy tidak menutup pemesanan tanpa sengaja.
const isClosed = (settings) => Boolean(settings?.pemesanan_ditutup);

const activeMethod = async () => methodOf(await getSettings());

const bookingClosed = async () => isClosed(await getSettings());

module.exports = { SETTINGS_ID, BOOKING_CLOSED, getSettings, methodOf, isClosed, activeMethod, bookingClosed };
