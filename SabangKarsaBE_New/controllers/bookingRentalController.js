const BookingRental = require("../models/BookingRental");
const Rental = require("../models/Rental");
const ipaymu = require("../utils/ipaymu");
const { isObjectId, parseDateRange, activeBookingFilter } = require("../utils/booking");
const { startPayment, PAYMENT_UNAVAILABLE, PAYMENT_FAILED } = require("../utils/payment");

exports.createBooking = async (req, res) => {
  try {
    const { rental, tanggalMulai, tanggalSelesai } = req.body;
    const range = parseDateRange(tanggalMulai, tanggalSelesai);
    if (!isObjectId(rental) || !range) {
      return res.status(400).json({ error: "Data pesanan tidak valid" });
    }
    if (!ipaymu.isConfigured()) {
      return res.status(503).json({ error: PAYMENT_UNAVAILABLE });
    }

    const item = await Rental.findById(rental);
    if (!item) {
      return res.status(404).json({ error: "Rental tidak ditemukan" });
    }

    // Step 1: cek apakah sudah dibooking di tanggal yang overlap
    const existingBookings = await BookingRental.find({
      rental,
      tanggalMulai: { $lt: range.end },
      tanggalSelesai: { $gt: range.start },
      ...activeBookingFilter(),
    });
    if (existingBookings.length > 0) {
      return res.status(400).json({ error: "Rental sudah dibooking di tanggal tersebut" });
    }

    // Step 2: hitung total harga di server
    const totalHarga = Math.round(item.harga * range.days);
    if (!(totalHarga > 0)) {
      return res.status(400).json({ error: "Harga Rental belum tersedia" });
    }

    // Step 3: simpan booking
    const booking = await BookingRental.create({
      user: req.user.id,
      rental,
      tanggalMulai: range.start,
      tanggalSelesai: range.end,
      totalHarga,
      status_pembayaran: "pending",
    });

    // Step 4: buat halaman pembayaran iPaymu
    const redirect_url = await startPayment(booking, "RNT", {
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


// Ambil booking milik user
exports.getUserBookings = async (req, res) => {
  try {
    const bookings = await BookingRental.find({ user: req.user.id }).populate("rental");
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Ambil semua booking (admin)
exports.getAllBookings = async (req, res) => {
  try {
    const bookings = await BookingRental.find().populate("user rental");
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getBookingsForSeller = async (req, res) => {
  try {
    // Cari semua rental milik seller ini
    const rentalSeller = await Rental.find({ penyedia: req.user.id }).select('_id');
    const rentalIds = rentalSeller.map(p => p._id);
    
    // Cari booking untuk rental tersebut
    const bookings = await BookingRental.find({ rental: { $in: rentalIds } })
      .populate("user")
      .populate("rental");

    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings
    });
  } catch (err) {
    console.error("[getBookingsForSeller - Rental]", err.message);
    res.status(500).json({
      success: false,
      error: "Terjadi kesalahan pada server"
    });
  }
};

// Update status pembayaran manual (admin)
exports.updateBookingStatus = async (req, res) => {
  try {
    const booking = await BookingRental.findById(req.params.id);
    if (!booking) return res.status(404).json({ error: "Booking tidak ditemukan" });

    if (req.body.status_pembayaran) booking.status_pembayaran = req.body.status_pembayaran;
    if (req.body.payment_id) booking.payment_id = req.body.payment_id;

    await booking.save();
    res.json(booking);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Callback Midtrans (public)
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

    const booking = await BookingRental.findOne({ payment_id: order_id });
    if (!booking) return res.status(404).json({ error: "Booking tidak ditemukan" });

    if (transaction_status === "capture" || transaction_status === "settlement") {
      booking.status_pembayaran = "paid";
    } else if (["cancel", "deny", "expire"].includes(transaction_status)) {
      booking.status_pembayaran = "failed";
    }
    await booking.save();

    res.status(200).json({ message: "Callback processed" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
