// Daftar transaksi: tiga koleksi pesanan digabung menjadi satu daftar.
// Admin melihat semuanya; seller hanya pesanan untuk layanan yang ia sediakan.
const Penginapan = require("../models/Penginapan");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");
const { BOOKING_TYPES, IPAYMU_EXPIRED, expiredAtIpaymu } = require("./payment-status");
const { WAITING, slotTaken, stateOf } = require("./qris-orders");
const { holdSince, pendingHoldClauses } = require("./booking");
const { pageResult } = require("./pagination");

const TYPES = Object.values(BOOKING_TYPES);
const STATUSES = ["paid", "pending", "failed", "cancelled"];
const WAITING_FILTER = "menunggu"; // bukan status pesanan: bukti QRIS yang menunggu keputusan
const EXPIRED_FILTER = "kedaluwarsa"; // bukan status pesanan: pending yang sudah lewat batas bayar
const METHODS = ["ipaymu", "qris"];

// Model layanan untuk tiap jenis pesanan; dimuat langsung supaya tidak bergantung pada urutan muat model.
const LISTINGS = { penginapan: Penginapan, rental: Rental, tourGuide: TourGuide };
const listingModel = ({ kind }) => LISTINGS[kind];

async function ownedListingIds(type, owner) {
  const listings = await listingModel(type).find({ penyedia: owner }).select("_id").lean();
  return listings.map((listing) => String(listing._id));
}

// Apakah pesanan ini untuk layanan milik `owner`?
async function ownsBooking(type, bookingId, owner) {
  const booking = await type.Model.findById(bookingId).select(type.item);
  const listing = booking?.[type.item];
  if (!listing) return false;
  return Boolean(await listingModel(type).exists({ _id: listing._id ?? listing, penyedia: owner }));
}

function filterFor(type, { status, metode }, listingIds) {
  const filter = {};
  if (listingIds) filter[type.item] = { $in: listingIds };
  if (status === WAITING_FILTER) Object.assign(filter, WAITING);
  // "pending" hanya yang masih ditunggu; yang sudah lewat batas bayar masuk "kedaluwarsa".
  // Keduanya memakai aturan yang sama dengan penahan tanggal, jadi tidak ada pesanan yang jatuh di antaranya.
  else if (status === "pending") filter.$or = pendingHoldClauses();
  // Pesanan lama bisa tidak punya kolom status sama sekali; Mongoose membacanya sebagai "pending",
  // jadi di sini ikut dihitung supaya semua saringan menjumlah ke total.
  // Ditambah pesanan yang dinyatakan kedaluwarsa oleh iPaymu sendiri; "failed" jadi tanpa mereka.
  else if (status === EXPIRED_FILTER) {
    filter.$or = [
      { status_pembayaran: { $in: ["pending", null] }, $nor: pendingHoldClauses() },
      { status_pembayaran: "failed", status_ipaymu: IPAYMU_EXPIRED },
    ];
  } else if (status === "failed") Object.assign(filter, { status_pembayaran: "failed", status_ipaymu: { $ne: IPAYMU_EXPIRED } });
  else if (STATUSES.includes(status)) filter.status_pembayaran = status;
  if (metode === "qris") filter.metode_bayar = "qris";
  if (metode === "ipaymu") filter.metode_bayar = { $ne: "qris" }; // pesanan lama tidak punya kolomnya
  return filter;
}

// Pembeli, layanan, dan (khusus admin) siapa yang memutuskan bukti QRIS.
// Masih pending tetapi sudah lewat batas bayar: iPaymu setelah PAYMENT_EXPIRY_HOURS, QRIS setelah
// 24 jam tanpa bukti atau setelah batas unggah ulang. Bukti yang sedang diperiksa tidak pernah kedaluwarsa.
function isExpired(booking, qris) {
  if (expiredAtIpaymu(booking)) return true;
  if ((booking.status_pembayaran ?? "pending") !== "pending") return false;
  if (!booking.createdAt) return true;
  return qris ? stateOf(booking) === "kedaluwarsa" : booking.createdAt < holdSince();
}

function detailsOf(type, ids, admin) {
  const query = type.Model.find({ _id: { $in: ids } })
    .select("+qris.nama_pengirim +qris.alasan_tolak" + (admin ? " +qris.diputuskan_oleh" : ""))
    .populate("user", "name email no_hp")
    .populate(type.item, type.label);
  return admin ? query.populate({ path: "qris.diputuskan_oleh", select: "name role", model: "User" }) : query;
}

async function rowOf(type, booking, admin) {
  const qris = booking.metode_bayar === "qris";
  const waiting = qris && booking.status_pembayaran === "pending" && booking.qris?.status === "menunggu";
  const row = {
    kind: type.kind,
    id: String(booking._id),
    item: booking[type.item]?.[type.label] || "-",
    buyer: booking.user?.name || "-",
    email: booking.user?.email || "-",
    phone: booking.user?.no_hp || "-",
    total: booking[type.totalKey],
    from: booking[type.from],
    to: booking[type.to],
    status: booking.status_pembayaran ?? "pending",
    expired: isExpired(booking, qris),
    metode: qris ? "qris" : "ipaymu",
    createdAt: booking.createdAt,
  };
  if (qris) {
    row.qris = {
      status: booking.qris?.status ?? null,
      nama_pengirim: booking.qris?.nama_pengirim ?? null,
      diunggah_at: booking.qris?.diunggah_at ?? null,
      alasan_tolak: booking.qris?.alasan_tolak ?? null,
      bentrok: waiting ? await slotTaken({ ...type, booking }) : false,
      ...(admin && { diputuskan_oleh: booking.qris?.diputuskan_oleh?.name ?? null, diputuskan_at: booking.qris?.diputuskan_at ?? null }),
    };
  }
  if (admin) {
    row.trx = booking.trx_id || null;
    row.reason = booking.perlu_tinjauan && !booking.tinjauan_selesai ? booking.perlu_tinjauan : null;
  }
  return row;
}

// Id dan waktunya dulu untuk menentukan isi halaman, baru detail satu halaman itu.
async function transactionPage({ paging, kind, status, metode, owner }) {
  const types = TYPES.filter((type) => !TYPES.some((known) => known.kind === kind) || type.kind === kind);
  const admin = !owner;

  const keys = await Promise.all(
    types.map(async (type) => {
      const listingIds = owner ? await ownedListingIds(type, owner) : null;
      if (listingIds && !listingIds.length) return [];
      const docs = await type.Model.find(filterFor(type, { status, metode: METHODS.includes(metode) ? metode : "" }, listingIds))
        .select("_id createdAt")
        .lean();
      return docs.map((doc) => ({ type, id: String(doc._id), at: Number(doc.createdAt) || 0 }));
    })
  );
  const everything = keys.flat().sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
  const slice = everything.slice(paging.skip, paging.skip + paging.limit);

  const found = new Map();
  await Promise.all(
    types.map(async (type) => {
      const ids = slice.filter((entry) => entry.type === type).map((entry) => entry.id);
      if (!ids.length) return;
      for (const booking of await detailsOf(type, ids, admin)) found.set(`${type.kind}:${booking._id}`, booking);
    })
  );
  const data = (
    await Promise.all(
      slice.map(({ type, id }) => {
        const booking = found.get(`${type.kind}:${id}`);
        return booking && rowOf(type, booking, admin);
      })
    )
  ).filter(Boolean);
  return pageResult(data, paging, everything.length);
}

module.exports = { transactionPage, ownsBooking, ownedListingIds };
