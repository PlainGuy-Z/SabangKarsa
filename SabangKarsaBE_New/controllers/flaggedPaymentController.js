const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const flagged = (Model) => Model.find({ perlu_tinjauan: { $ne: null } }).populate("user", "name email no_hp");

exports.listFlaggedPayments = async (req, res) => {
  try {
    const [penginapan, rental, tourGuide] = await Promise.all([Booking, BookingRental, BookingTourGuide].map(flagged));
    res.json({ penginapan, rental, tourGuide });
  } catch (err) {
    console.error("Gagal mengambil pembayaran bermasalah:", err.message);
    res.status(500).json({ error: "Gagal mengambil data" });
  }
};
