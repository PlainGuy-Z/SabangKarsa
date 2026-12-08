const BookingPaket = require("../models/BookingPaket");
const PaketWisata = require("../models/PaketWisata");
const { isObjectId, parsePositiveInteger } = require("../utils/booking");

exports.createBooking = async (req, res) => {
  try {
    const { paket, tanggal } = req.body;
    const jumlahOrang = parsePositiveInteger(req.body.jumlahOrang);
    if (!isObjectId(paket) || !jumlahOrang || typeof tanggal !== "string" || Number.isNaN(Date.parse(tanggal))) {
      return res.status(400).json({ error: "Data pesanan tidak valid" });
    }

    const item = await PaketWisata.findById(paket);
    if (!item) return res.status(404).json({ error: "Paket tidak ditemukan" });

    // Nama, harga, dan penyedia diambil dari data paket, bukan dari pembeli.
    const booking = await BookingPaket.create({
      user: req.user.id,
      paket: item.nama,
      tanggal,
      jumlahOrang,
      totalHarga: Math.round(item.hargaPerOrang * jumlahOrang),
      penyedia: item.penyedia,
    });

    res.status(201).json(booking);
  } catch (err) {
    console.error("Error di createBooking paket:", err.message);
    res.status(500).json({ error: "Gagal membuat pesanan" });
  }
};

exports.getMyBookings = async (req, res) => {
  try {
    const bookings = await BookingPaket.find({ user: req.user.id }).populate("penyedia", "name email");
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getAllBookings = async (req, res) => {
  try {
    const bookings = await BookingPaket.find().populate("user", "name").populate("penyedia", "name");
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
