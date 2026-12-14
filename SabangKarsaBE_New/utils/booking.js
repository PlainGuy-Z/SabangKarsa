// Aturan bersama untuk pemesanan. Harga dan jumlah selalu ditentukan di server.
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 365;

const isObjectId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

const WIB_MS = 7 * 60 * 60 * 1000;

// Awal hari ini di Sabang, sebanding dengan tanggal "YYYY-MM-DD" dari formulir.
const todayInSabang = (now) => new Date(new Date(now.getTime() + WIB_MS).toISOString().slice(0, 10));

// Hanya "YYYY-MM-DD" yang benar-benar ada di kalender. Jam akan membuat dua pesanan
// di hari yang sama tampak tidak bersinggungan.
function parseDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

function parseDateRange(startValue, endValue, now = new Date()) {
  const start = parseDay(startValue);
  const end = parseDay(endValue);
  if (!start || !end) return null;
  const days = (end - start) / DAY_MS;
  if (!(days >= 1 && days <= MAX_DAYS)) return null;
  if (start < todayInSabang(now)) return null;
  return { start, end, days };
}

function parsePositiveInteger(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 ? number : null;
}

// Batas bayar: dikirim ke iPaymu dan dipakai untuk melepas tanggal yang tidak dibayar.
function paymentExpiryHours() {
  const hours = Number(process.env.PAYMENT_EXPIRY_HOURS);
  return Number.isInteger(hours) && hours >= 1 && hours <= 24 ? hours : 2;
}

const holdSince = (now = new Date()) => new Date(now.getTime() - paymentExpiryHours() * 60 * 60 * 1000);

// QRIS diverifikasi manusia, jadi aturannya lain dari iPaymu. Pesanan tanpa kolom metode adalah iPaymu.
const QRIS_UPLOAD_MS = DAY_MS;
const BY_IPAYMU = { status_pembayaran: "pending", metode_bayar: { $ne: "qris" } };
const BY_QRIS = { status_pembayaran: "pending", metode_bayar: "qris" };

// Pesanan QRIS yang masih boleh menerima bukti: belum pernah unggah, atau baru ditolak.
const uploadClauses = (now = new Date()) => [
  { ...BY_QRIS, "qris.status": null, createdAt: { $gte: new Date(now.getTime() - QRIS_UPLOAD_MS) } },
  { ...BY_QRIS, "qris.status": "ditolak", "qris.batas_unggah_ulang": { $gte: now } },
];

// Pesanan belum lunas yang masih menahan tanggalnya.
const pendingHoldClauses = (now = new Date()) => [
  { ...BY_IPAYMU, createdAt: { $gte: holdSince(now) } },
  ...uploadClauses(now),
  { ...BY_QRIS, "qris.status": "menunggu" },
];

// Pesanan yang dibiarkan tidak dibayar. Batas QRIS 24 jam, jadi jendela hitungnya digeser sehari.
function abandonedClauses(now = new Date()) {
  const dayAgo = new Date(now.getTime() - DAY_MS);
  return [
    { status_pembayaran: { $in: ["failed", "cancelled"] }, createdAt: { $gte: dayAgo } },
    { ...BY_IPAYMU, createdAt: { $gte: dayAgo, $lt: holdSince(now) } },
    {
      ...BY_QRIS,
      "qris.status": null,
      createdAt: { $gte: new Date(dayAgo.getTime() - QRIS_UPLOAD_MS), $lt: new Date(now.getTime() - QRIS_UPLOAD_MS) },
    },
    { ...BY_QRIS, "qris.status": "ditolak", "qris.batas_unggah_ulang": { $gte: dayAgo, $lt: now } },
  ];
}

// Pesanan pending yang sudah lewat batas bayar tidak lagi menahan tanggal.
const activeBookingFilter = (now = new Date()) => ({
  $or: [{ status_pembayaran: "paid" }, ...pendingHoldClauses(now)],
});

module.exports = {
  DAY_MS,
  isObjectId,
  parseDateRange,
  parsePositiveInteger,
  paymentExpiryHours,
  holdSince,
  QRIS_UPLOAD_MS,
  uploadClauses,
  pendingHoldClauses,
  abandonedClauses,
  activeBookingFilter,
};
