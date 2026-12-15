const Booking = require("../models/Booking");
const Penginapan = require("../models/Penginapan");
const ipaymu = require("../utils/ipaymu");
const { isObjectId, parseDateRange, parsePositiveInteger, activeBookingFilter } = require("../utils/booking");
const { startPayment, overQrisLimit, QRIS_OVER_LIMIT, PAYMENT_UNAVAILABLE, PAYMENT_FAILED } = require("../utils/payment");
const { reserve, ReserveError } = require("../utils/reserve");
const { methodOf } = require("../utils/payment-method");
const { sendError } = require("../utils/errors");
const { parsePaging, orderFilter, paginate } = require("../utils/pagination");

exports.createBooking = async (req, res) => {
  try {
    const { penginapan, check_in_date, check_out_date } = req.body;

    // Step 0: Validasi input
    const jumlah_kamar = parsePositiveInteger(req.body.jumlah_kamar);
    if (!jumlah_kamar) {
      return res.status(400).json({ error: "Jumlah kamar harus diisi minimal 1" });
    }
    const range = parseDateRange(check_in_date, check_out_date);
    if (!range) {
      return res.status(400).json({ error: "Tanggal check-in dan check-out tidak valid" });
    }
    if (!isObjectId(penginapan)) {
      return res.status(400).json({ error: "Penginapan tidak valid" });
    }
    const metode = methodOf(req.paymentSettings); // dibaca sekali oleh middleware bookingOpen
    if (metode === "ipaymu" && !ipaymu.isConfigured()) {
      return res.status(503).json({ error: PAYMENT_UNAVAILABLE });
    }

    const penginapanData = await Penginapan.findById(penginapan);
    if (!penginapanData) {
      return res.status(404).json({ error: "Penginapan tidak ditemukan" });
    }

    // Step 1: Hitung total harga di server
    const total_harga = Math.round(penginapanData.hargaPerMalam * range.days * jumlah_kamar);
    if (!(total_harga > 0)) {
      return res.status(400).json({ error: "Harga penginapan belum tersedia" });
    }

    if (overQrisLimit(metode, total_harga)) {
      return res.status(400).json({ error: QRIS_OVER_LIMIT });
    }

    // Step 2-3: Cek kamar lalu simpan, terkunci agar tidak bisa disalip
    const booking = await reserve({ userId: req.user.id, itemId: penginapan, ip: req.ip }, async (hold) => {
      const overlappingBookings = await Booking.find({
        penginapan,
        check_in_date: { $lt: range.end },
        check_out_date: { $gt: range.start },
        ...activeBookingFilter(),
      });

      const totalKamarTerbooking = overlappingBookings.reduce((sum, b) => sum + b.jumlah_kamar, 0);
      if (totalKamarTerbooking + jumlah_kamar > penginapanData.jumlahKamarTersedia) {
        throw new ReserveError(400, "Kamar tidak tersedia pada tanggal tersebut");
      }

      return Booking.create({
        ...hold,
        user: req.user.id,
        penginapan,
        check_in_date: range.start,
        check_out_date: range.end,
        jumlah_kamar,
        total_harga,
        status_pembayaran: "pending",
        metode_bayar: metode,
      });
    });

    // Step 4: Buat halaman pembayaran iPaymu
    const payment_url = await startPayment(booking, "PNG", {
      product: penginapanData.nama,
      description: `${jumlah_kamar} kamar, ${range.days} malam`,
      amount: total_harga,
      user: req.user,
    });
    if (!payment_url) {
      return res.status(502).json({ error: PAYMENT_FAILED });
    }

    res.status(201).json({
      success: true,
      message: "Booking berhasil dibuat",
      booking,
      payment_url,
    });
  } catch (err) {
    if (err instanceof ReserveError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("❌ Error in createBooking:", err);
    res.status(500).json({ error: "Gagal membuat pesanan" });
  }
};

exports.getMyBookings = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (paging) {
      return res.json(await paginate(Booking, orderFilter(Booking, req.query, { user: req.user.id }), paging, { populate: "penginapan" }));
    }
    const data = await Booking.find({ user: req.user.id }).populate(
      "penginapan"
    );
    res.json(data);
  } catch (err) {
    sendError(res, err);
  }
};

exports.getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate(
      "penginapan"
    );
    if (!booking)
      return res.status(404).json({ error: "Booking tidak ditemukan" });

    const allowed =
      booking.user.toString() === req.user.id ||
      req.user.role === "admin" ||
      booking.penginapan?.penyedia?.toString() === req.user.id;
    if (!allowed) return res.status(403).json({ error: "Akses ditolak" });

    res.json(booking);
  } catch (err) {
    sendError(res, err);
  }
};

exports.updatePaymentStatus = async (req, res) => {
  try {
    const { status_pembayaran, payment_id } = req.body;
    const booking = await Booking.findById(req.params.id);
    if (!booking)
      return res.status(404).json({ error: "Booking tidak ditemukan" });

    if (status_pembayaran) booking.status_pembayaran = status_pembayaran;
    if (payment_id) booking.payment_id = payment_id;

    await booking.save();
    res.json(booking);
  } catch (err) {
    sendError(res, err);
  }
};

exports.deleteBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking)
      return res.status(404).json({ error: "Booking tidak ditemukan" });

    if (booking.user.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ error: "Akses ditolak" });
    }

    // Bukti pesanan lunas dibutuhkan untuk layanan dan refund.
    if (booking.status_pembayaran === "paid" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Pesanan lunas tidak bisa dihapus. Hubungi kami untuk pembatalan." });
    }

    // Buktinya sedang diperiksa; uang pembeli mungkin sudah masuk.
    if (req.user.role !== "admin" && booking.metode_bayar === "qris" && booking.qris?.status === "menunggu") {
      return res.status(409).json({ error: "Bukti bayar sedang diperiksa. Hubungi admin untuk membatalkan." });
    }

    // Pembeli hanya membatalkan: pembayaran yang telat masih harus bisa dilacak.
    if (req.user.role !== "admin") {
      booking.status_pembayaran = "cancelled";
      await booking.save();
      return res.json({ message: "Booking dibatalkan" });
    }

    await booking.deleteOne();
    res.json({ message: "Booking dihapus" });
  } catch (err) {
    sendError(res, err);
  }
};


exports.getBookingsForSeller = async (req, res) => {
  try {
      // Cari semua penginapan milik seller ini
      const penginapanSeller = await Penginapan.find({ penyedia: req.user.id }).select('_id');
      const penginapanIds = penginapanSeller.map(p => p._id);

      const paging = parsePaging(req.query);
      if (paging) {
        const result = await paginate(Booking, orderFilter(Booking, req.query, { penginapan: { $in: penginapanIds } }), paging, {
          populate: [{ path: "user", select: "name email no_hp" }, { path: "penginapan" }],
        });
        return res.status(200).json({ success: true, ...result });
      }

      // Cari booking untuk penginapan tersebut
      const bookings = await Booking.find({ penginapan: { $in: penginapanIds } })
        .populate("user", "name email no_hp")
        .populate("penginapan");
  
      res.status(200).json({
        success: true,
        count: bookings.length,
        data: bookings
      });
    } catch (err) {
      console.error("[getBookingsForSeller - Penginapan]", err.message);
      res.status(500).json({
        success: false,
        error: "Terjadi kesalahan pada server"
      });
    }
};
