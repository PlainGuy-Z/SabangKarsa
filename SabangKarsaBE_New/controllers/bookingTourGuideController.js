const Booking = require("../models/BookingTourGuide");
const TourGuide = require("../models/TourGuide");
const ipaymu = require("../utils/ipaymu");
const { isObjectId, parseDateRange, activeBookingFilter } = require("../utils/booking");
const { startPayment, overQrisLimit, QRIS_OVER_LIMIT, PAYMENT_UNAVAILABLE, PAYMENT_FAILED } = require("../utils/payment");
const { reserve, ReserveError } = require("../utils/reserve");
const { methodOf } = require("../utils/payment-method");
const { sendError } = require("../utils/errors");
const { parsePaging, orderFilter, paginate } = require("../utils/pagination");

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
    const metode = methodOf(req.paymentSettings); // dibaca sekali oleh middleware bookingOpen
    if (metode === "ipaymu" && !ipaymu.isConfigured()) {
      return res.status(503).json({ error: PAYMENT_UNAVAILABLE });
    }

    const item = await TourGuide.findById(tourGuide);
    if (!item) {
      return res.status(404).json({ error: "Tour Guide tidak ditemukan" });
    }

    // Step 1: hitung total harga di server
    const totalHarga = Math.round(item.harga * range.days);
    if (!(totalHarga > 0)) {
      return res.status(400).json({ error: "Harga Tour Guide belum tersedia" });
    }

    if (overQrisLimit(metode, totalHarga)) {
      return res.status(400).json({ error: QRIS_OVER_LIMIT });
    }

    // Step 2-3: cek tanggal lalu simpan, terkunci agar tidak bisa disalip
    const booking = await reserve({ userId: req.user.id, itemId: tourGuide, ip: req.ip }, async (hold) => {
      const existingBookings = await Booking.find({
        tourGuide,
        tanggalMulai: { $lt: range.end },
        tanggalSelesai: { $gt: range.start },
        ...activeBookingFilter(),
      });
      if (existingBookings.length > 0) {
        throw new ReserveError(400, "Tour Guide sudah dibooking di tanggal tersebut");
      }

      return Booking.create({
        ...hold,
        user: req.user.id,
        tourGuide,
        tanggalMulai: range.start,
        tanggalSelesai: range.end,
        lokasiJemput,
        totalHarga,
        status_pembayaran: "pending",
        metode_bayar: metode,
      });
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
    if (err instanceof ReserveError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("❌ Error in createBooking:", err);
    res.status(500).json({ error: "Gagal membuat pesanan" });
  }
};


// Ambil semua booking user
exports.getUserBookings = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) {
      return res.json(await paginate(Booking, orderFilter(Booking, req.query, { user: req.user.id }), paging, { populate: "tourGuide" }));
    }
    const data = await Booking.find({ user: req.user.id }).populate("tourGuide");
    res.json(data);
  } catch (err) {
    sendError(res, err);
  }
};

// Ambil semua booking (admin)
exports.getAllBookings = async (req, res) => {
  try {
    const data = await Booking.find().populate("user", "name email no_hp").populate("tourGuide");
    res.json(data);
  } catch (err) {
    sendError(res, err);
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
    sendError(res, err);
  }
};

exports.getBookingsForSeller = async (req, res) => {
  try {
    // Cari semua rental milik seller ini
    const tourguideSeller = await TourGuide.find({ penyedia: req.user.id }).select('_id');
    const tourguideIds = tourguideSeller.map(p => p._id);

    const paging = parsePaging(req.query);
    if (paging) {
      const result = await paginate(Booking, orderFilter(Booking, req.query, { tourGuide: { $in: tourguideIds } }), paging, {
        populate: [{ path: "user", select: "name email no_hp" }, { path: "tourGuide" }],
      });
      return res.status(200).json({ success: true, ...result });
    }

    // Cari semua booking di mana tourGuide adalah user seller ini
    const bookings = await Booking.find({ tourGuide: { $in: tourguideIds } })
      .populate("user", "name email no_hp")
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
