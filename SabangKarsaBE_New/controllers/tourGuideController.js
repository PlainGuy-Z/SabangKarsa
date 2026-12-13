const TourGuide = require("../models/TourGuide");
const { sendError } = require("../utils/errors");
const { sendListing } = require("../utils/listing-response");
const { pickListingFields } = require("../utils/listing-fields");
const { parsePaging } = require("../utils/pagination");
const { listPage } = require("../utils/listing-page");

// Buat tour guide
exports.createTourGuide = async (req, res) => {
  try {
    const fotoUrl = req.file?.path || "";
    const guide = await TourGuide.create({
      ...pickListingFields(TourGuide, req.body),
      penyedia: req.user.id,
      foto: fotoUrl,
    });
    res.status(201).json(guide);
  } catch (err) {
    sendError(res, err);
  }
};

const CONTACTS = ["no_hp"];
const LISTING = {
  contacts: CONTACTS,
  searchFields: ["name", "kataKata", "wilayah"],
  nameField: "name",
  priceField: "harga",
};

// Ambil semua tour guide
exports.getAllTourGuides = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) return await listPage(req, res, paging, TourGuide, LISTING);

    const guides = await TourGuide.find().populate("penyedia", "name");
    sendListing(req, res, guides, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

// Ambil tour guide by ID
exports.getTourGuideById = async (req, res) => {
  try {
    const guide = await TourGuide.findById(req.params.id).populate("penyedia", "name");
    if (!guide) return res.status(404).json({ error: "Tour guide tidak ditemukan" });
    sendListing(req, res, guide, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

//  Update rental (hanya jika pemilik)
exports.updateTourGuide = async (req, res) => {
  try {
    const tourGuide = await TourGuide.findById(req.params.id);
    if (!tourGuide) return res.status(404).json({ error: "Tour Guide tidak ditemukan" });
    if (tourGuide.penyedia.toString() !== req.user.id && req.user.role !== "admin")
      return res.status(403).json({ error: "Akses ditolak" });

    Object.assign(tourGuide, pickListingFields(TourGuide, req.body, { isAdmin: req.user.role === "admin" }));
    if (req.file) tourGuide.foto = req.file.path;

    await tourGuide.save();
    res.json(tourGuide);
  } catch (err) {
    sendError(res, err);
  }
};

//  Hapus rental
exports.deleteTourGuide = async (req, res) => {
  try {
    const tourGuide = await TourGuide.findById(req.params.id);
    if (!tourGuide) return res.status(404).json({ error: "Tour Guide tidak ditemukan" });
    if (tourGuide.penyedia.toString() !== req.user.id && req.user.role !== "admin")
      return res.status(403).json({ error: "Akses ditolak" });

    await tourGuide.deleteOne();
    res.json({ message: "Tour Guide dihapus" });
  } catch (err) {
    sendError(res, err);
  }
};
