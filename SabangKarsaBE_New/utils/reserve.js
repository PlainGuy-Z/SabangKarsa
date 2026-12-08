const crypto = require("crypto");
const { ipKeyGenerator } = require("express-rate-limit");
const Lock = require("../models/Lock");
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const { holdSince } = require("./booking");

const MAX_PENDING = 3;
const MAX_ABANDONED = 6; // per akun dalam 24 jam
const ABANDONED_WINDOW_MS = 24 * 60 * 60 * 1000;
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

async function countBookings(filter) {
  const counts = await Promise.all(
    [Booking, BookingRental, BookingTourGuide].map((Model) => Model.countDocuments(filter))
  );
  return counts.reduce((sum, count) => sum + count, 0);
}

const stillHeld = () => ({ status_pembayaran: "pending", createdAt: { $gte: holdSince() } });

async function assertAccountLimits(userId) {
  if ((await countBookings({ user: userId, ...stillHeld() })) >= MAX_PENDING) {
    throw new ReserveError(
      429,
      `Anda masih punya ${MAX_PENDING} pesanan yang belum dibayar. Selesaikan pembayaran atau tunggu sampai kedaluwarsa.`
    );
  }

  // Tanpa ini, tanggal bisa ditahan terus dengan memesan ulang setiap kali kedaluwarsa.
  const abandoned = await countBookings({
    user: userId,
    createdAt: { $gte: new Date(Date.now() - ABANDONED_WINDOW_MS) },
    $or: [
      { status_pembayaran: { $in: ["failed", "cancelled"] } },
      { status_pembayaran: "pending", createdAt: { $lt: holdSince() } },
    ],
  });
  if (abandoned >= MAX_ABANDONED) {
    throw new ReserveError(429, "Terlalu banyak pesanan yang tidak dibayar dalam 24 jam terakhir. Silakan coba lagi besok.");
  }
}

// Batas per IP mati secara bawaan: di balik proxy, banyak orang bisa terlihat ber-IP sama.
function maxPendingPerIp() {
  const max = Number(process.env.MAX_PENDING_PER_IP);
  return Number.isInteger(max) && max > 0 ? max : 0;
}

// Yang disimpan hanya sidik alamat IP, bukan alamatnya.
const ipTag = (ip) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(ipKeyGenerator(ip)).digest("hex").slice(0, 32);

async function assertIpLimit(tag) {
  if ((await countBookings({ ip_tag: tag, ...stillHeld() })) >= maxPendingPerIp()) {
    throw new ReserveError(429, "Terlalu banyak pesanan belum dibayar dari jaringan ini. Silakan coba lagi nanti.");
  }
}

// Cek ketersediaan dan simpan pesanan tanpa bisa disalip permintaan lain.
// `work` melempar ReserveError bila pesanan tidak bisa dibuat.
// Isi argumennya harus ikut disimpan di pesanan.
const reserve = ({ userId, itemId, ip }, work) => {
  const tag = maxPendingPerIp() && ip ? ipTag(ip) : null;
  const guarded = () =>
    withLock(`item:${itemId}`, async () => {
      await assertAccountLimits(userId);
      if (tag) await assertIpLimit(tag);
      return work(tag ? { ip_tag: tag } : {});
    });
  return withLock(`user:${userId}`, () => (tag ? withLock(`ip:${tag}`, guarded) : guarded()));
};

module.exports = { reserve, ReserveError };
