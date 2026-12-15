const ipaymu = require("../utils/ipaymu");
const reconcile = require("../utils/reconcile");
const { BOOKING_TYPES, sameSession, applyStatus, expiredAtIpaymu } = require("../utils/payment-status");
const { typeOf, stateOf } = require("../utils/qris-orders");
const { holdSince } = require("../utils/booking");

// Cari pesanan milik transaksi ini. Referensi dari iPaymu lebih dipercaya daripada
// isi notifikasi; bila iPaymu tidak mengirimnya, ID sesi pesanan harus cocok.
async function findBooking(transaction, notified) {
  const reference = String(transaction.ReferenceId || notified.reference_id || "");
  const match = /^(PNG|RNT|TG)-([0-9a-f]{24})$/i.exec(reference);
  if (!match) return null;

  const type = BOOKING_TYPES[match[1].toUpperCase()];
  const booking = await type.Model.findById(match[2]);
  if (!booking) return null;
  if (!transaction.ReferenceId && !sameSession(transaction.SessionId, booking.payment_id)) return null;
  return { ...type, booking };
}

// Notifikasi dari iPaymu (publik). Isinya hanya dianggap petunjuk:
// status pesanan diambil dari Cek Transaksi.
exports.handleNotify = async (req, res) => {
  if (!ipaymu.isConfigured()) {
    return res.status(503).json({ error: "Pembayaran belum dikonfigurasi" });
  }
  const notified = req.body || {};
  if (!ipaymu.verifyCallbackSignature(notified, req.get("x-signature"))) {
    console.warn("Notifikasi iPaymu ditolak: tanda tangan tidak cocok");
    return res.status(401).json({ error: "Tanda tangan tidak valid" });
  }
  const transactionId = String(notified.trx_id ?? "");
  if (!/^\d+$/.test(transactionId)) {
    return res.status(400).json({ error: "trx_id tidak valid" });
  }

  let transaction;
  try {
    transaction = await ipaymu.checkTransaction(transactionId);
  } catch (err) {
    console.error("Cek transaksi iPaymu gagal:", err.message);
    return res.status(502).json({ error: "Cek transaksi gagal" }); // iPaymu akan mengirim ulang
  }

  try {
    const found = await findBooking(transaction, notified);
    if (found) {
      await applyStatus(found, transaction);
    } else {
      const detail = `status ${transaction.Status}, nominal ${transaction.Amount}, referensi ${transaction.ReferenceId}`;
      console.warn(`Notifikasi iPaymu trx ${transactionId} tidak cocok dengan pesanan mana pun (${detail})`);
    }
    res.json({ status: "OK" });
  } catch (err) {
    console.error("Gagal memproses notifikasi iPaymu:", err.message);
    res.status(500).json({ error: "Gagal memproses notifikasi" });
  }
};

// Status ringan untuk halaman bayar pembeli, dibaca berulang. Hanya pesanan milik sendiri.
function ipaymuState(booking) {
  if (booking.status_pembayaran === "paid") return "lunas";
  if (expiredAtIpaymu(booking)) return "kedaluwarsa";
  if (booking.status_pembayaran !== "pending") return "dibatalkan";
  return booking.createdAt >= holdSince() ? "menunggu_bayar" : "kedaluwarsa";
}

exports.getStatus = async (req, res) => {
  const { jenis, id } = req.params;
  const type = typeOf(jenis, id);
  const notFound = () => res.status(404).json({ error: "Pesanan tidak ditemukan" });
  if (!type) return notFound();
  try {
    const booking = await type.Model.findById(id);
    if (!booking || String(booking.user?._id ?? booking.user) !== String(req.user.id)) return notFound();

    const qris = booking.metode_bayar === "qris";
    const keadaan = qris ? stateOf(booking) : ipaymuState(booking);
    // Webhook yang terlambat tidak boleh membuat pembeli menunggu pencocokan berkala.
    if (!qris && keadaan === "menunggu_bayar") reconcile.reconcileSoon();

    res.set("Cache-Control", "no-store");
    res.json({ jenis: type.kind, id: String(booking._id), metode: qris ? "qris" : "ipaymu", keadaan });
  } catch (err) {
    console.error("Gagal membaca status pembayaran:", err.message);
    res.status(500).json({ error: "Gagal membaca status" });
  }
};
