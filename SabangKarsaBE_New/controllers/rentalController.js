const Rental = require("../models/Rental");
const { sendError } = require("../utils/errors");
const { sendListing } = require("../utils/listing-response");
const { pickListingFields } = require("../utils/listing-fields");
const { parsePaging } = require("../utils/pagination");
const { listPage } = require("../utils/listing-page");

//  Buat rental
exports.createRental = async (req, res) => {
  try {
    const { name, type, harga, deskripsi, namaPenyedia, no_telepon } = req.body;

    const rental = await Rental.create({
      name,
      type,
      harga,
      deskripsi,
      gambar: req.file?.path || "",
      penyedia: req.user.id,
      namaPenyedia,
      no_telepon,
    });

    const populated = await rental.populate("penyedia", "name email");
    res.status(201).json({
      _id: populated._id,
      name: populated.name,
      type: populated.type,
      harga: populated.harga,
      deskripsi: populated.deskripsi,
      gambar: populated.gambar,
      namaPenyedia: populated.namaPenyedia,
      no_telepon: populated.no_telepon,
      penyedia: populated.penyedia,
      createdAt: populated.createdAt,
    });
  } catch (err) {
    sendError(res, err);
  }
};

const CONTACTS = ["no_telepon"];
const LISTING = {
  contacts: CONTACTS,
  searchFields: ["name", "namaPenyedia"],
  typeField: "type",
  nameField: "name",
  priceField: "harga",
};

//  Ambil semua rental
exports.getAllRental = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) return await listPage(req, res, paging, Rental, LISTING);

    const data = await Rental.find().populate("penyedia", "name");
    sendListing(req, res, data, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

//  Ambil 1 rental by ID
exports.getRentalById = async (req, res) => {
  try {
    const rental = await Rental.findById(req.params.id).populate("penyedia", "name");
    if (!rental) return res.status(404).json({ error: "Rental tidak ditemukan" });
    sendListing(req, res, rental, CONTACTS);
  } catch (err) {
    sendError(res, err);
  }
};

//  Update rental (hanya jika pemilik)
exports.updateRental = async (req, res) => {
  try {
    const rental = await Rental.findById(req.params.id);
    if (!rental) return res.status(404).json({ error: "Rental tidak ditemukan" });
    if (rental.penyedia.toString() !== req.user.id && req.user.role !== "admin")
      return res.status(403).json({ error: "Akses ditolak" });

    Object.assign(rental, pickListingFields(Rental, req.body, { isAdmin: req.user.role === "admin" }));
    if (req.file) rental.gambar = req.file.path;

    await rental.save();
    res.json(rental);
  } catch (err) {
    sendError(res, err);
  }
};

//  Hapus rental
exports.deleteRental = async (req, res) => {
  try {
    const rental = await Rental.findById(req.params.id);
    if (!rental) return res.status(404).json({ error: "Rental tidak ditemukan" });
    if (rental.penyedia.toString() !== req.user.id && req.user.role !== "admin")
      return res.status(403).json({ error: "Akses ditolak" });

    await rental.deleteOne();
    res.json({ message: "Rental dihapus" });
  } catch (err) {
    sendError(res, err);
  }
};
