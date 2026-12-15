// Pesanan QRIS: mencari menurut jenisnya dan menentukan apa yang boleh dilakukan.
const Penginapan = require("../models/Penginapan");
const { BOOKING_TYPES } = require("./payment-status");
const { isObjectId, QRIS_UPLOAD_MS } = require("./booking");

const TYPES = Object.fromEntries(Object.values(BOOKING_TYPES).map((type) => [type.kind, type]));

// Kolom tersembunyi yang boleh dibaca pemiliknya dan admin.
const DETAILS = "+qris.alasan_tolak +qris.nama_pengirim +qris.bukti_url";

// Pesanan QRIS yang bukti bayarnya menunggu keputusan.
const WAITING = { metode_bayar: "qris", status_pembayaran: "pending", "qris.status": "menunggu" };

const typeOf = (jenis, id) => (Object.hasOwn(TYPES, jenis) && isObjectId(id) ? TYPES[jenis] : null);

const uploadDeadline = (booking) =>
  booking.qris?.status === "ditolak"
    ? booking.qris.batas_unggah_ulang
    : new Date(booking.createdAt.getTime() + QRIS_UPLOAD_MS);

function stateOf(booking, now = new Date()) {
  if (booking.status_pembayaran === "paid") return "lunas";
  if (booking.status_pembayaran !== "pending") return "dibatalkan";
  if (booking.qris?.status === "menunggu") return "menunggu";
  if (!(uploadDeadline(booking) >= now)) return "kedaluwarsa";
  return booking.qris?.status === "ditolak" ? "ditolak" : "bisa_unggah";
}

const canUpload = (state) => state === "bisa_unggah" || state === "ditolak";

// Sebelum disetujui: apakah jadwalnya sudah terisi pesanan lain yang lunas?
async function slotTaken({ Model, item, from, to, booking }) {
  const itemId = booking[item]?._id ?? booking[item];
  const paid = await Model.find({
    _id: { $ne: booking._id },
    [item]: itemId,
    status_pembayaran: "paid",
    [from]: { $lt: booking[to] },
    [to]: { $gt: booking[from] },
  });
  if (!paid.length) return false;
  if (item !== "penginapan") return true;
  const place = await Penginapan.findById(itemId);
  const rooms = paid.reduce((sum, other) => sum + other.jumlah_kamar, booking.jumlah_kamar);
  return Boolean(place) && rooms > place.jumlahKamarTersedia;
}

module.exports = { TYPES, DETAILS, WAITING, typeOf, uploadDeadline, stateOf, canUpload, slotTaken };
