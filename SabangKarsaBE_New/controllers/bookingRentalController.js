const BookingRental = require("../models/BookingRental");
const Rental = require("../models/Rental");
const ipaymu = require("../utils/ipaymu");
const { isObjectId, parseDateRange, activeBookingFilter } = require("../utils/booking");
const { startPayment, overQrisLimit, QRIS_OVER_LIMIT, PAYMENT_UNAVAILABLE, PAYMENT_FAILED } = require("../utils/payment");
const { reserve, ReserveError } = require("../utils/reserve");
const { methodOf } = require("../utils/payment-method");
const { sendError } = require("../utils/errors");
const { parsePaging, orderFilter, paginate } = require("../utils/pagination");

exports.createBooking = async (req, res) => {
  try {
    const { rental, tanggalMulai, tanggalSelesai } = req.body;
    const range = parseDateRange(tanggalMulai, tanggalSelesai);
    if (!isObjectId(rental) || !range) {
      return res.status(400).json({ error: "Data pesanan tidak valid" });
    }
    const metode = methodOf(req.paymentSettings); // dibaca sekali oleh middleware bookingOpen
    if (metode === "ipaymu" && !ipaymu.isConfigured()) {
      return res.status(503).json({ error: PAYMENT_UNAVAILABLE });
    }

    const item = await Rental.findById(rental);
    if (!item) {
      return res.status(404).json({ error: "Rental tidak ditemukan" });
    }

    // Step 1: hitung total harga di server
    const totalHarga = Math.round(item.harga * range.days);
    if (!(totalHarga > 0)) {
      return res.status(400).json({ error: "Harga Rental belum tersedia" });
    }

    if (overQrisLimit(metode, totalHarga)) {
      return res.status(400).json({ error: QRIS_OVER_LIMIT });
    }

    // Step 2-3: cek tanggal lalu simpan, terkunci agar tidak bisa disalip
    const booking = await reserve({ userId: req.user.id, itemId: rental, ip: req.ip }, async (hold) => {
      const existingBookings = await BookingRental.find({
        rental,
        tanggalMulai: { $lt: range.end },
        tanggalSelesai: { $gt: range.start },
        ...activeBookingFilter(),
      });
      if (existingBookings.length > 0) {
        throw new ReserveError(400, "Rental sudah dibooking di tanggal tersebut");
      }

      return BookingRental.create({
        ...hold,
        user: req.user.id,
        rental,
        tanggalMulai: range.start,
        tanggalSelesai: range.end,
        totalHarga,
        status_pembayaran: "pending",
        metode_bayar: metode,
      });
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
    if (err instanceof ReserveError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("❌ Error in createBooking:", err);
    res.status(500).json({ error: "Gagal membuat pesanan" });
  }
};


// Ambil booking milik user
exports.getUserBookings = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) {
      return res.json(await paginate(BookingRental, orderFilter(BookingRental, req.query, { user: req.user.id }), paging, { populate: "rental" }));
    }
    const bookings = await BookingRental.find({ user: req.user.id }).populate("rental");
    res.json(bookings);
  } catch (err) {
    sendError(res, err);
  }
};

// Ambil semua booking (admin)
exports.getAllBookings = async (req, res) => {
  try {
    const bookings = await BookingRental.find().populate("user", "name email no_hp").populate("rental");
    res.json(bookings);
  } catch (err) {
    sendError(res, err);
  }
};

exports.getBookingsForSeller = async (req, res) => {
  try {
    // Cari semua rental milik seller ini
    const rentalSeller = await Rental.find({ penyedia: req.user.id }).select('_id');
    const rentalIds = rentalSeller.map(p => p._id);
    
    const paging = parsePaging(req.query);
    if (paging) {
      const result = await paginate(BookingRental, orderFilter(BookingRental, req.query, { rental: { $in: rentalIds } }), paging, {
        populate: [{ path: "user", select: "name email no_hp" }, { path: "rental" }],
      });
      return res.status(200).json({ success: true, ...result });
    }

    // Cari booking untuk rental tersebut
    const bookings = await BookingRental.find({ rental: { $in: rentalIds } })
      .populate("user", "name email no_hp")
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
    sendError(res, err);
  }
};

