const Booking = require("../models/BookingTourGuide");
const TourGuide = require("../models/TourGuide");
const ipaymu = require("../utils/ipaymu");
const { isObjectId, parseDateRange, activeBookingFilter } = require("../utils/booking");
const { startPayment, PAYMENT_UNAVAILABLE, PAYMENT_FAILED } = require("../utils/payment");

exports.createBooking = async (req, res) => {
  try {
    const { tourGuide, tanggalMulai, tanggalSelesai, lokasiJemput } = req.body;
    const range = parseDateRange(tanggalMulai, tanggalSelesai);
    if (!isObjectId(tourGuide) || !range) {
      return res.status(400).json({ error: "Data pesanan tidak valid" });
    }
    if (typeof lokasiJemput !== "string" || !lokasiJemput.trim() || lokasiJemput.length > 200) {
      return res.status(400).json({ error: "Lokasi jemput harus diisi" });
    }
    if (!ipaymu.isConfigured()) {
      return res.status(503).json({ error: PAYMENT_UNAVAILABLE });
    }

    const item = await TourGuide.findById(tourGuide);
    if (!item) {
      return res.status(404).json({ error: "Tour Guide tidak ditemukan" });
    }

    // Step 1: cek apakah sudah dibooking di tanggal yang overlap
    const existingBookings = await Booking.find({
      tourGuide,
      tanggalMulai: { $lt: range.end },
      tanggalSelesai: { $gt: range.start },
      ...activeBookingFilter(),
    });
    if (existingBookings.length > 0) {
      return res.status(400).json({ error: "Tour Guide sudah dibooking di tanggal tersebut" });
    }

    // Step 2: hitung total harga di server
    const totalHarga = Math.round(item.harga * range.days);
    if (!(totalHarga > 0)) {
      return res.status(400).json({ error: "Harga Tour Guide belum tersedia" });
    }

    // Step 3: simpan booking
    const booking = await Booking.create({
      user: req.user.id,
      tourGuide,
      tanggalMulai: range.start,
      tanggalSelesai: range.end,
      lokasiJemput,
      totalHarga,
      status_pembayaran: "pending",
    });

    // Step 4: buat halaman pembayaran iPaymu
    const redirect_url = await startPayment(booking, "TG", {
      product: item.name,
      description: `${range.days} hari`,
      amount: totalHarga,
      user: req.user,
    });
    if (!redirect_url) {
      return res.status(502).json({ error: PAYMENT_FAILED });
    }

    res.status(201).json({ booking, payment: { redirect_url } });
  } catch (err) {
    console.error("❌ Error in createBooking:", err);
    res.status(500).json({ error: "Gagal membuat pesanan" });
  }
};


// Ambil semua booking user
exports.getUserBookings = async (req, res) => {
  try {
    const data = await Booking.find({ user: req.user.id }).populate("tourGuide");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Ambil semua booking (admin)
exports.getAllBookings = async (req, res) => {
  try {
    const data = await Booking.find().populate("user tourGuide");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Update status booking manual (admin)
exports.updateBookingStatus = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ error: "Booking tidak ditemukan" });

    booking.status_pembayaran = req.body.status_pembayaran || booking.status_pembayaran;
    await booking.save();
    res.json(booking);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Callback Midtrans
exports.handleMidtransCallback = async (req, res) => {
  try {
    const { order_id, transaction_status, status_code, gross_amount, signature_key } = req.body;

    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (serverKey && signature_key) {
      const crypto = require('crypto');
      const hash = crypto.createHash('sha512')
        .update(order_id + status_code + gross_amount + serverKey)
        .digest('hex');
      if (hash !== signature_key) {
        return res.status(403).json({ error: 'Invalid signature' });
      }
    }

    const booking = await Booking.findOne({ payment_id: order_id });
    if (!booking) return res.status(404).json({ error: "Booking tidak ditemukan" });

    if (transaction_status === "capture" || transaction_status === "settlement") {
      booking.status_pembayaran = "paid";
    } else if (transaction_status === "cancel" || transaction_status === "deny" || transaction_status === "expire") {
      booking.status_pembayaran = "failed";
    }
    await booking.save();
    res.status(200).json({ message: "Callback processed" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


exports.getBookingsForSeller = async (req, res) => {
  try {
    // Cari semua rental milik seller ini
    const tourguideSeller = await TourGuide.find({ penyedia: req.user.id }).select('_id');
    const tourguideIds = tourguideSeller.map(p => p._id);

    // Cari semua booking di mana tourGuide adalah user seller ini
    const bookings = await Booking.find({ tourGuide: { $in: tourguideIds } })
      .populate("user")
      .populate("tourGuide");  // opsional

    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings
    });
  } catch (err) {
    console.error("[getBookingsForSeller - TourGuide]", err.message);
    res.status(500).json({
      success: false,
      error: "Terjadi kesalahan pada server"
    });
  }
};
