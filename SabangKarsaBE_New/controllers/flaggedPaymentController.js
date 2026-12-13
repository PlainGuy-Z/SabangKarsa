const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const { isObjectId } = require("../utils/booking");
const { parsePaging, pageResult } = require("../utils/pagination");

const KINDS = {
  penginapan: { Model: Booking, item: "penginapan", label: "nama" },
  rental: { Model: BookingRental, item: "rental", label: "name" },
  tourGuide: { Model: BookingTourGuide, item: "tourGuide", label: "name" },
};

const OPEN = { perlu_tinjauan: { $ne: null }, tinjauan_selesai: null };

const open = ({ Model, item, label }, extra = {}) =>
  Model.find({ ...OPEN, ...extra }).populate([
    { path: "user", select: "name email no_hp" },
    { path: item, select: label },
  ]);

exports.countFlagged = async () => {
  const counts = await Promise.all(Object.values(KINDS).map(({ Model }) => Model.countDocuments(OPEN)));
  return counts.reduce((sum, n) => sum + n, 0);
};

// Tiga koleksi digabung: id dan waktunya dulu untuk menentukan isi halaman, baru detailnya.
async function flaggedPage(paging, only) {
  const kinds = Object.entries(KINDS).filter(([kind]) => !Object.hasOwn(KINDS, only) || kind === only);
  const keys = await Promise.all(
    kinds.map(async ([kind, { Model }]) => {
      const docs = await Model.find(OPEN).select("_id createdAt").lean();
      return docs.map((doc) => ({ kind, id: String(doc._id), at: Number(doc.createdAt) || 0 }));
    })
  );
  const all = keys.flat().sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
  const rows = all.slice(paging.skip, paging.skip + paging.limit);

  const found = new Map();
  await Promise.all(
    kinds.map(async ([kind, config]) => {
      const ids = rows.filter((row) => row.kind === kind).map((row) => row.id);
      if (!ids.length) return;
      const bookings = await open(config, { _id: { $in: ids } });
      bookings.forEach((booking) => found.set(`${kind}:${booking._id}`, booking));
    })
  );
  const data = rows
    .map(({ kind, id }) => ({ kind, booking: found.get(`${kind}:${id}`) }))
    .filter((row) => row.booking);
  return pageResult(data, paging, all.length);
}

exports.listFlaggedPayments = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) return res.json(await flaggedPage(paging, req.query.kind));

    const [penginapan, rental, tourGuide] = await Promise.all(Object.values(KINDS).map((kind) => open(kind)));
    res.json({ penginapan, rental, tourGuide });
  } catch (err) {
    console.error("Gagal mengambil pembayaran bermasalah:", err.message);
    res.status(500).json({ error: "Gagal mengambil data" });
  }
};

// Hanya menutup catatan; status pesanan dan uangnya tidak disentuh.
exports.resolveFlaggedPayment = async (req, res) => {
  const { jenis, id } = req.params;
  const alasan = req.body?.alasan;
  if (!Object.hasOwn(KINDS, jenis) || !isObjectId(id) || typeof alasan !== "string" || !alasan) {
    return res.status(400).json({ error: "Data tidak valid" });
  }
  try {
    // Alasan ikut dicocokkan agar catatan baru yang belum dibaca tidak ikut tertutup.
    const result = await KINDS[jenis].Model.updateOne(
      { _id: id, perlu_tinjauan: alasan, tinjauan_selesai: null },
      { tinjauan_selesai: new Date() }
    );
    if (!result.matchedCount) {
      return res.status(409).json({ error: "Catatan sudah berubah. Muat ulang daftarnya." });
    }
    res.json({ message: "Catatan ditutup" });
  } catch (err) {
    console.error("Gagal menutup catatan pembayaran:", err.message);
    res.status(500).json({ error: "Gagal menyimpan" });
  }
};
