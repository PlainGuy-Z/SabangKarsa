// Pengaturan QRIS, antrean verifikasi, dan keputusan admin.
const { SETTINGS_ID, getSettings } = require("../utils/payment-method");
const PengaturanPembayaran = require("../models/PengaturanPembayaran");
const { TYPES, DETAILS, WAITING, typeOf, slotTaken } = require("../utils/qris-orders");
const { decodeQr, qrDataUrl } = require("../utils/qris-image");
const { readQris, QrisError } = require("../utils/qris");
const { flag, isOverbooked } = require("../utils/payment-status");
const { QRIS_UPLOAD_MS } = require("../utils/booking");
const { temporaryDocumentUrl } = require("../utils/documents");
const { parsePaging, pageResult } = require("../utils/pagination");
const { ownsBooking } = require("../utils/transactions");

const MAX_REASON = 300;
const OUTCOMES = ["setujui", "tolak", "batalkan"];

// Admin boleh memutuskan semuanya; seller hanya pesanan untuk layanannya (jawaban 404 agar
// pesanan seller lain tidak ketahuan ada).
const NOT_FOUND = { error: "Pesanan tidak ditemukan" };
const mayAct = (req, type, id) => req.user.role === "admin" || ownsBooking(type, id, req.user.id);

const fail = (res, err, context) => {
  console.error(`${context}:`, err.message);
  res.status(500).json({ error: "Terjadi kesalahan pada server" });
};

exports.countWaiting = async () => {
  const counts = await Promise.all(Object.values(TYPES).map(({ Model }) => Model.countDocuments(WAITING)));
  return counts.reduce((sum, n) => sum + n, 0);
};

async function settingsView(settings) {
  return {
    aktif: Boolean(settings?.qris_aktif),
    pemesanan_ditutup: Boolean(settings?.pemesanan_ditutup),
    tersedia: Boolean(settings?.qris_payload),
    merchant: settings?.qris_merchant || null,
    qr: settings?.qris_payload ? await qrDataUrl(settings.qris_payload) : null,
    diubah: settings?.updatedAt || null,
  };
}

const save = (req, changes) =>
  PengaturanPembayaran.findByIdAndUpdate(
    SETTINGS_ID,
    { ...changes, diubah_oleh: req.user.id },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

exports.showSettings = async (req, res) => {
  try {
    res.json(await settingsView(await getSettings()));
  } catch (err) {
    fail(res, err, "Gagal membaca pengaturan pembayaran");
  }
};

// Saklar QRIS (aktif) dan saklar pemesanan (pemesanan_ditutup); salah satu atau keduanya.
exports.setActive = async (req, res) => {
  const { aktif, pemesanan_ditutup: ditutup } = req.body || {};
  const sent = [aktif, ditutup].filter((value) => value !== undefined);
  if (!sent.length || sent.some((value) => typeof value !== "boolean")) {
    return res.status(400).json({ error: "Data tidak valid" });
  }
  try {
    if (aktif && !(await getSettings())?.qris_payload) {
      return res.status(409).json({ error: "Unggah gambar QRIS dulu sebelum menyalakan" });
    }
    const changes = {};
    if (aktif !== undefined) changes.qris_aktif = aktif;
    if (ditutup !== undefined) changes.pemesanan_ditutup = ditutup;
    const settings = await save(req, changes);
    if (aktif !== undefined) console.warn(`QRIS ${aktif ? "dinyalakan" : "dimatikan"} oleh admin ${req.user.id}`);
    if (ditutup !== undefined) console.warn(`Pemesanan ${ditutup ? "ditutup" : "dibuka"} oleh admin ${req.user.id}`);
    res.json(await settingsView(settings));
  } catch (err) {
    fail(res, err, "Gagal mengubah pengaturan pembayaran");
  }
};

// Tanpa simpan=ya hanya memeriksa, supaya admin melihat nama merchantnya dulu.
exports.uploadQris = async (req, res) => {
  try {
    const payload = req.file && decodeQr(req.file.buffer);
    if (!payload) {
      return res.status(400).json({ error: "QR tidak terbaca. Unggah gambar QRIS (JPG atau PNG) yang jelas." });
    }
    const { merchant } = readQris(payload);
    if (req.body?.simpan !== "ya") {
      return res.json({ merchant, qr: await qrDataUrl(payload) });
    }
    const settings = await save(req, { qris_payload: payload, qris_merchant: merchant });
    console.warn(`Gambar QRIS diganti oleh admin ${req.user.id} (merchant ${merchant})`);
    res.json(await settingsView(settings));
  } catch (err) {
    if (err instanceof QrisError) return res.status(err.status).json({ error: err.message });
    fail(res, err, "Gagal menyimpan QRIS");
  }
};

// Tiga koleksi digabung; yang tanggal layanannya paling dekat didahulukan.
exports.listWaiting = async (req, res) => {
  try {
    const paging = parsePaging(req.query) || parsePaging({ ...req.query, page: "1" });
    const keys = await Promise.all(
      Object.values(TYPES).map(async (type) => {
        const docs = await type.Model.find(WAITING).select(`_id ${type.from}`).lean();
        return docs.map((doc) => ({ type, id: String(doc._id), at: Number(doc[type.from]) || 0 }));
      })
    );
    const all = keys.flat().sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    const data = await Promise.all(
      all.slice(paging.skip, paging.skip + paging.limit).map(async ({ type, id }) => {
        const booking = await type.Model.findById(id)
          .select(DETAILS)
          .populate("user", "name email no_hp")
          .populate(type.item, type.label);
        if (!booking) return null;
        return {
          jenis: type.kind,
          id,
          item: booking[type.item]?.[type.label] || "-",
          pembeli: booking.user?.name || "-",
          email: booking.user?.email || "-",
          telepon: booking.user?.no_hp || "-",
          total: booking[type.totalKey],
          dari: booking[type.from],
          sampai: booking[type.to],
          nama_pengirim: booking.qris?.nama_pengirim || "-",
          diunggah_at: booking.qris?.diunggah_at,
          bentrok: await slotTaken({ ...type, booking }),
        };
      })
    );
    res.json(pageResult(data.filter(Boolean), paging, all.length));
  } catch (err) {
    fail(res, err, "Gagal mengambil antrean verifikasi");
  }
};

exports.openProof = async (req, res) => {
  try {
    const type = typeOf(req.params.jenis, req.params.id);
    if (type && !(await mayAct(req, type, req.params.id))) return res.status(404).json(NOT_FOUND);
    const booking = type && (await type.Model.findById(req.params.id).select(DETAILS));
    const url = booking && temporaryDocumentUrl(booking.qris?.bukti_url);
    if (!url) return res.status(404).json({ error: "Bukti tidak ditemukan" });
    res.set("Cache-Control", "no-store");
    res.redirect(url);
  } catch (err) {
    fail(res, err, "Gagal membuka bukti");
  }
};

function changesFor(aksi, reason, now) {
  if (aksi === "setujui") return { $set: { status_pembayaran: "paid" }, $unset: { "qris.status": 1 } };
  if (aksi === "tolak") {
    return {
      $set: {
        "qris.status": "ditolak",
        "qris.alasan_tolak": reason,
        "qris.batas_unggah_ulang": new Date(now.getTime() + QRIS_UPLOAD_MS),
      },
      // Gambar yang salah kirim boleh dipakai lagi di pesanan yang benar.
      $unset: { "qris.bukti_hash": 1 },
    };
  }
  return { $set: { status_pembayaran: "cancelled", "qris.alasan_tolak": reason }, $unset: { "qris.status": 1 } };
}

exports.decide = async (req, res) => {
  const { jenis, id } = req.params;
  const { aksi, alasan, diunggah_at } = req.body || {};
  const type = typeOf(jenis, id);
  const seen = typeof diunggah_at === "string" ? new Date(diunggah_at) : null;
  const reason = typeof alasan === "string" ? alasan.trim() : "";
  if (!type || !OUTCOMES.includes(aksi) || !seen || Number.isNaN(seen.getTime())) {
    return res.status(400).json({ error: "Data tidak valid" });
  }
  if (aksi !== "setujui" && (!reason || reason.length > MAX_REASON)) {
    return res.status(400).json({ error: "Alasan harus diisi (paling panjang 300 huruf)" });
  }

  try {
    if (!(await mayAct(req, type, id))) return res.status(404).json(NOT_FOUND);
    const now = new Date();
    const changes = changesFor(aksi, reason, now);
    Object.assign(changes.$set, { "qris.diputuskan_oleh": req.user.id, "qris.diputuskan_at": now });
    // Waktu unggah ikut dicocokkan: admin hanya memutuskan bukti yang benar-benar dilihatnya.
    const result = await type.Model.updateOne({ _id: id, ...WAITING, "qris.diunggah_at": seen }, changes);
    if (!result.modifiedCount) {
      return res.status(409).json({ error: "Pesanan sudah berubah. Muat ulang daftarnya." });
    }
    console.warn(`Bukti QRIS pesanan ${id}: ${aksi} oleh ${req.user.role} ${req.user.id}`);

    if (aksi === "setujui") {
      const booking = await type.Model.findById(id);
      if (booking && (await isOverbooked({ ...type, booking }))) {
        await flag(type.Model, { _id: booking._id }, "Jadwal bentrok dengan pesanan lunas lain");
      }
    }
    res.json({ message: "Keputusan disimpan" });
  } catch (err) {
    fail(res, err, "Gagal menyimpan keputusan");
  }
};
