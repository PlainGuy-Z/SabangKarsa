const mongoose = require("mongoose");
const Penginapan = require("../models/Penginapan");
const Booking = require("../models/Booking");

//  Create penginapan
exports.createPenginapan = async (req, res) => {
  try {
    delete req.body.penyedia;
    delete req.body.pemilik_id;
    delete req.body.rating;
    delete req.body.jumlah_review;
    delete req.body.reviewers;
    const penginapan = await Penginapan.create({
      ...req.body,
      penyedia: req.user.id,
      gambar: req.file?.path,
    });
    res.status(201).json(penginapan);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

//  Get all
exports.getAllPenginapan = async (req, res) => {
  try {
    const data = await Penginapan.find().populate("penyedia", "name email");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

//  Get by ID
exports.getPenginapanById = async (req, res) => {
  try {
    const penginapan = await Penginapan.findById(req.params.id).populate(
      "penyedia",
      "name email"
    );
    if (!penginapan)
      return res.status(404).json({ error: "Penginapan tidak ditemukan" });
    res.json(penginapan);
  } catch (err) {
    res.status(500).json({ error: err.message });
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
      delete req.body.penyedia;
      delete req.body.pemilik_id;
      delete req.body.reviewers;
      if (req.user.role !== "admin") {
        delete req.body.rating;
        delete req.body.jumlah_review;
      }
      Object.assign(penginapan, req.body);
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
};
