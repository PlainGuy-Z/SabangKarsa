// Aturan bersama untuk pemesanan. Harga dan jumlah selalu ditentukan di server.
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 365;

const isObjectId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

function parseDateRange(startValue, endValue) {
  if (typeof startValue !== "string" || typeof endValue !== "string") return null;
  const start = new Date(startValue);
  const end = new Date(endValue);
  const days = Math.ceil((end - start) / DAY_MS);
  if (!(days >= 1 && days <= MAX_DAYS)) return null;
  return { start, end, days };
}

function parsePositiveInteger(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 ? number : null;
}

// Pesanan pending yang sudah lewat batas bayar (24 jam) tidak lagi menahan tanggal.
const activeBookingFilter = (now = new Date()) => ({
  $or: [
    { status_pembayaran: "paid" },
    { status_pembayaran: "pending", createdAt: { $gte: new Date(now.getTime() - DAY_MS) } },
  ],
});

module.exports = { DAY_MS, isObjectId, parseDateRange, parsePositiveInteger, activeBookingFilter };
