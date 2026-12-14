// Metode pembayaran untuk pesanan baru. Pesanan lama membawa metodenya sendiri.
const PengaturanPembayaran = require("../models/PengaturanPembayaran");

const SETTINGS_ID = "pembayaran";

const getSettings = () => PengaturanPembayaran.findById(SETTINGS_ID);

async function activeMethod() {
  const settings = await getSettings();
  return settings?.qris_aktif && settings.qris_payload ? "qris" : "ipaymu";
}

module.exports = { SETTINGS_ID, getSettings, activeMethod };
