// Halaman bayar QRIS milik pembeli dan unggah bukti transfer.
const crypto = require("crypto");
const proofStorage = require("../utils/proof-storage");
const { getSettings, methodOf, isClosed } = require("../utils/payment-method");
const { TYPES, DETAILS, typeOf, uploadDeadline, stateOf, canUpload } = require("../utils/qris-orders");
const { imageType, qrDataUrl } = require("../utils/qris-image");
const { withAmount, QrisError } = require("../utils/qris");
const { uploadClauses } = require("../utils/booking");
const { withLock, ReserveError } = require("../utils/reserve");

const NOT_FOUND = "Pesanan tidak ditemukan";
const MAX_NAME = 100;
const REFUSED = {
  menunggu: "Bukti sudah dikirim dan sedang diperiksa admin",
  lunas: "Pesanan ini sudah lunas",
  dibatalkan: "Pesanan ini sudah dibatalkan",
  kedaluwarsa: "Batas unggah bukti sudah lewat. Jangan transfer; hubungi admin bila sudah membayar.",
};

// Hanya pesanan QRIS milik sendiri; selebihnya dianggap tidak ada.
async function findOwn(req) {
  const type = typeOf(req.params.jenis, req.params.id);
  if (!type) return null;
  const booking = await type.Model.findById(req.params.id).select(DETAILS).populate(type.item, type.label);
  if (!booking || booking.metode_bayar !== "qris" || String(booking.user) !== req.user.id) return null;
  return { ...type, booking };
}

async function view({ kind, item, label, totalKey, from, to, booking }) {
  const state = stateOf(booking);
  let qr = null;
  let merchant = null;
  if (canUpload(state)) {
    const settings = await getSettings();
    if (!settings?.qris_payload) throw new ReserveError(503, "QRIS belum tersedia. Hubungi admin.");
    qr = await qrDataUrl(withAmount(settings.qris_payload, booking[totalKey]));
    merchant = settings.qris_merchant;
  }
  return {
    jenis: kind,
    id: String(booking._id),
    item: booking[item]?.[label] || "-",
    total: booking[totalKey],
    dari: booking[from],
    sampai: booking[to],
    keadaan: state,
    batas: canUpload(state) ? uploadDeadline(booking) : null,
    alasan_tolak: booking.qris?.alasan_tolak || null,
    nama_pengirim: booking.qris?.nama_pengirim || null,
    qr,
    merchant,
  };
}

function fail(res, err, context) {
  if (err instanceof ReserveError || err instanceof QrisError) return res.status(err.status).json({ error: err.message });
  console.error(`${context}:`, err.message);
  return res.status(500).json({ error: "Terjadi kesalahan pada server" });
}

// Metode untuk pesanan baru dan apakah pemesanan sedang ditutup, untuk halaman layanan.
exports.getMethod = async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    const settings = await getSettings();
    res.json({ metode: methodOf(settings), pemesanan_ditutup: isClosed(settings) });
  } catch (err) {
    fail(res, err, "Gagal membaca metode pembayaran");
  }
};

exports.getPayment = async (req, res) => {
  try {
    const found = await findOwn(req);
    if (!found) return res.status(404).json({ error: NOT_FOUND });
    res.set("Cache-Control", "no-store");
    res.json(await view(found));
  } catch (err) {
    fail(res, err, "Gagal membuka halaman bayar QRIS");
  }
};

const REUSED = "Gambar ini sudah dipakai untuk pesanan lain. Hubungi admin bila keliru.";

// Satu gambar hanya untuk satu pesanan, di jenis mana pun.
async function isReused(hash, bookingId) {
  const found = await Promise.all(
    Object.values(TYPES).map(({ Model }) => Model.exists({ "qris.bukti_hash": hash, _id: { $ne: bookingId } }))
  );
  return found.some(Boolean);
}

async function attachProof(req, found, name) {
  const { Model, item, booking } = found;
  const hash = crypto.createHash("sha256").update(req.file.buffer).digest("hex");
  const previous = booking.qris?.bukti_url;
  if (await isReused(hash, booking._id)) throw new ReserveError(409, REUSED);

  // Diunggah dulu agar kunci pemesanan tidak tertahan selama pengiriman berkas.
  let url;
  try {
    url = await proofStorage.uploadProof(req.file.buffer);
  } catch (err) {
    console.error("Gagal menyimpan bukti:", err.message);
    throw new ReserveError(502, "Gagal menyimpan bukti. Silakan coba lagi.");
  }

  try {
    await withLock(`bukti:${hash}`, async () => {
      if (await isReused(hash, booking._id)) {
        throw new ReserveError(409, REUSED); // diperiksa lagi: bisa ada unggahan bersamaan
      }
      // Kunci yang sama dengan pemesanan: batas waktu tidak bisa disalip pesanan baru.
      await withLock(`item:${String(booking[item]?._id ?? booking[item])}`, async () => {
        const now = new Date();
        const result = await Model.updateOne(
          { _id: booking._id, user: req.user.id, $or: uploadClauses(now) },
          {
            $set: {
              "qris.status": "menunggu",
              "qris.bukti_url": url,
              "qris.bukti_hash": hash,
              "qris.nama_pengirim": name,
              "qris.diunggah_at": now,
            },
            $unset: {
              "qris.batas_unggah_ulang": 1,
              "qris.alasan_tolak": 1,
              "qris.diputuskan_oleh": 1,
              "qris.diputuskan_at": 1,
            },
          }
        );
        if (!result.modifiedCount) throw new ReserveError(409, "Pesanan sudah berubah. Muat ulang halaman.");
      });
    });
  } catch (err) {
    await proofStorage.removeProof(url);
    throw err;
  }
  if (previous) await proofStorage.removeProof(previous);
}

exports.uploadProof = async (req, res) => {
  try {
    const name = typeof req.body?.nama_pengirim === "string" ? req.body.nama_pengirim.trim() : "";
    if (!name || name.length > MAX_NAME) {
      return res.status(400).json({ error: "Nama pengirim harus diisi (paling panjang 100 huruf)" });
    }
    if (!req.file || !imageType(req.file.buffer)) {
      return res.status(400).json({ error: "Bukti harus berupa gambar JPG atau PNG" });
    }
    const found = await findOwn(req);
    if (!found) return res.status(404).json({ error: NOT_FOUND });
    const state = stateOf(found.booking);
    if (!canUpload(state)) return res.status(409).json({ error: REFUSED[state] });

    await attachProof(req, found, name);
    res.json(await view(await findOwn(req)));
  } catch (err) {
    fail(res, err, "Gagal menerima bukti");
  }
};
