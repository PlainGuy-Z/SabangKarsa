// Aturan bersama untuk pemesanan. Harga dan jumlah selalu ditentukan di server.
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 365;

const isObjectId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

const WIB_MS = 7 * 60 * 60 * 1000;

// Awal hari ini di Sabang, sebanding dengan tanggal "YYYY-MM-DD" dari formulir.
const todayInSabang = (now) => new Date(new Date(now.getTime() + WIB_MS).toISOString().slice(0, 10));

function parseDateRange(startValue, endValue, now = new Date()) {
  if (typeof startValue !== "string" || typeof endValue !== "string") return null;
  const start = new Date(startValue);
  const end = new Date(endValue);
  const days = Math.ceil((end - start) / DAY_MS);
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

// Pesanan pending yang sudah lewat batas bayar tidak lagi menahan tanggal.
const activeBookingFilter = (now = new Date()) => ({
  $or: [
    { status_pembayaran: "paid" },
    { status_pembayaran: "pending", createdAt: { $gte: holdSince(now) } },
  ],
});

module.exports = {
  DAY_MS,
  isObjectId,
  parseDateRange,
  parsePositiveInteger,
  paymentExpiryHours,
  holdSince,
  activeBookingFilter,
};
