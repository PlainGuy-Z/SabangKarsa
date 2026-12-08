const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const { isObjectId } = require("../utils/booking");

const KINDS = {
  penginapan: { Model: Booking, item: "penginapan", label: "nama" },
  rental: { Model: BookingRental, item: "rental", label: "name" },
  tourGuide: { Model: BookingTourGuide, item: "tourGuide", label: "name" },
};

const open = ({ Model, item, label }) =>
  Model.find({ perlu_tinjauan: { $ne: null }, tinjauan_selesai: null }).populate([
    { path: "user", select: "name email no_hp" },
    { path: item, select: label },
  ]);

exports.listFlaggedPayments = async (req, res) => {
  try {
    const [penginapan, rental, tourGuide] = await Promise.all(Object.values(KINDS).map(open));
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
