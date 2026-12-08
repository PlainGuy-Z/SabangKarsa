const crypto = require("crypto");
const Lock = require("../models/Lock");
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const { DAY_MS } = require("./booking");

const MAX_PENDING = 3;
const STALE_MS = 30 * 1000;
const RETRIES = 30;

class ReserveError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withLock(key, work) {
  const owner = crypto.randomUUID();
  for (let attempt = 0; ; attempt += 1) {
    try {
      await Lock.create({ _id: key, owner });
      break;
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (attempt >= RETRIES) throw new ReserveError(409, "Sedang ada pemesanan lain. Silakan coba lagi.");
      // Kunci milik proses yang mati dibersihkan.
      await Lock.deleteOne({ _id: key, createdAt: { $lt: new Date(Date.now() - STALE_MS) } });
      await sleep(100);
    }
  }
  try {
    return await work();
  } finally {
    await Lock.deleteOne({ _id: key, owner }).catch(() => {});
  }
}

async function assertPendingLimit(userId) {
  const filter = {
    user: userId,
    status_pembayaran: "pending",
    createdAt: { $gte: new Date(Date.now() - DAY_MS) },
  };
  const counts = await Promise.all(
    [Booking, BookingRental, BookingTourGuide].map((Model) => Model.countDocuments(filter))
  );
  if (counts.reduce((sum, count) => sum + count, 0) >= MAX_PENDING) {
    throw new ReserveError(
      429,
      `Anda masih punya ${MAX_PENDING} pesanan yang belum dibayar. Selesaikan pembayaran atau tunggu sampai kedaluwarsa.`
    );
  }
}

// Cek ketersediaan dan simpan pesanan tanpa bisa disalip permintaan lain.
// `work` melempar ReserveError bila pesanan tidak bisa dibuat.
const reserve = ({ userId, itemId }, work) =>
  withLock(`user:${userId}`, () =>
    withLock(`item:${itemId}`, async () => {
      await assertPendingLimit(userId);
      return work();
    })
  );

module.exports = { reserve, ReserveError };
