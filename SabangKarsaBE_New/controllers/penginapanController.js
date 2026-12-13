const mongoose = require("mongoose");
const Penginapan = require("../models/Penginapan");
const Booking = require("../models/Booking");
const { sendError } = require("../utils/errors");
const { sendListing } = require("../utils/listing-response");
const { pickListingFields } = require("../utils/listing-fields");
const { parsePaging } = require("../utils/pagination");
const { listPage } = require("../utils/listing-page");

//  Create penginapan
exports.createPenginapan = async (req, res) => {
  try {
    const penginapan = await Penginapan.create({
      ...pickListingFields(Penginapan, req.body),
      penyedia: req.user.id,
      gambar: req.file?.path,
    });
    res.status(201).json(penginapan);
  } catch (err) {
    sendError(res, err);
  }
};

const CONTACTS = ["no_telepon", "email"];
const LISTING = {
  contacts: CONTACTS,
  searchFields: ["nama"],
  typeField: "tipePeningapan",
  nameField: "nama",
  priceField: "hargaPerMalam",
  ratingField: "rating",
};

//  Get all
exports.getAllPenginapan = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) return await listPage(req, res, paging, Penginapan, LISTING);

    const data = await Penginapan.find().populate("penyedia", "name");
    sendListing(req, res, data, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

//  Get by ID
exports.getPenginapanById = async (req, res) => {
  try {
    const penginapan = await Penginapan.findById(req.params.id).populate("penyedia", "name");
    if (!penginapan)
      return res.status(404).json({ error: "Penginapan tidak ditemukan" });
    sendListing(req, res, penginapan, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

// Satu rating per akun, dihitung dalam satu update supaya tidak bisa disalip.
async function addRating(penginapanId, userId, rating, res) {
  const reviewer = new mongoose.Types.ObjectId(userId);
  const count = { $ifNull: ["$jumlah_review", 0] };
  const result = await Penginapan.updateOne({ _id: penginapanId, reviewers: { $ne: reviewer } }, [
    {
      $set: {
        rating: {
          $divide: [
            { $add: [{ $multiply: [{ $ifNull: ["$rating", 0] }, count] }, rating] },
            { $add: [count, 1] },
          ],
        },
        jumlah_review: { $add: [count, 1] },
        reviewers: { $concatArrays: [{ $ifNull: ["$reviewers", []] }, [reviewer]] },
      },
    },
  ]);
  if (!result.matchedCount) {
    return res.status(409).json({ error: "Anda sudah memberi rating" });
  }
  res.json(await Penginapan.findById(penginapanId));
}

//  Update
exports.updatePenginapan = async (req, res) => {
  try {
    const penginapan = await Penginapan.findById(req.params.id);
    if (!penginapan)
      return res.status(404).json({ error: "Penginapan tidak ditemukan" });

    // Jika user pemilik atau admin => boleh update semua
    if (penginapan.penyedia.toString() === req.user.id || req.user.role === "admin") {
      Object.assign(penginapan, pickListingFields(Penginapan, req.body, { isAdmin: req.user.role === "admin" }));
      if (req.file) penginapan.gambar = req.file.path;
    }
    // Pengguna lain hanya boleh memberi rating 1 sampai 5
    else if (req.body.add_review) {
      const newRating = req.body.add_review.rating;
      if (!Number.isInteger(newRating) || newRating < 1 || newRating > 5) {
        return res.status(400).json({ error: "Rating harus 1 sampai 5" });
      }
      const stayed = await Booking.exists({
        user: req.user.id,
        penginapan: penginapan._id,
        status_pembayaran: "paid",
        check_in_date: { $lte: new Date() },
      });
      if (!stayed) {
        return res.status(403).json({ error: "Rating hanya bisa diberikan setelah Anda menginap" });
      }
      await addRating(penginapan._id, req.user.id, newRating, res);
      return;
    }
    else {
      return res.status(403).json({ error: "Akses ditolak" });
    }

    await penginapan.save();
    res.json(penginapan);
  } catch (err) {
    sendError(res, err);
  }
};


//  Delete
exports.deletePenginapan = async (req, res) => {
  try {
    const penginapan = await Penginapan.findById(req.params.id);
    if (!penginapan)
      return res.status(404).json({ error: "Penginapan tidak ditemukan" });
    if (
      penginapan.penyedia.toString() !== req.user.id &&
      req.user.role !== "admin"
    )
      return res.status(403).json({ error: "Akses ditolak" });

    await penginapan.deleteOne();
    res.json({ message: "Penginapan dihapus" });
  } catch (err) {
    sendError(res, err);
  }
};
