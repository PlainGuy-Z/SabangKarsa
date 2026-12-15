const express = require("express");
const {
  createBooking,
  getUserBookings,
  getAllBookings,
  updateBookingStatus,
  getBookingsForSeller,
} = require("../controllers/bookingTourGuideController");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { requireVerifiedEmail } = require("../utils/email-verification");
const checkPayments = require("../middleware/checkPayments");
const { bookingLimiter } = require("../middleware/security");
const bookingOpen = require("../middleware/bookingOpen");

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: BookingTourGuide
 *   description: API untuk booking tour guide (dengan iPaymu)
 */


/**
 * @swagger
 * /api/booking/tour-guide:
 *   post:
 *     summary: Buat booking tour guide + generate payment iPaymu
 *     tags: [BookingTourGuide]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - tourGuide
 *               - tanggalMulai
 *               - tanggalSelesai
 *               - lokasiJemput
 *             properties:
 *               tourGuide:
 *                 type: string
 *               tanggalMulai:
 *                 type: string
 *                 format: date
 *               tanggalSelesai:
 *                 type: string
 *                 format: date
 *               lokasiJemput:
 *                 type: string
 *     responses:
 *       201:
 *         description: Booking berhasil + data payment iPaymu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 booking:
 *                   $ref: '#/components/schemas/BookingTourGuide'
 *                 payment:
 *                   type: object
 *                   properties:
 *                     redirect_url:
 *                       type: string
 *       400:
 *         description: Error input
 */
router.post("/", verifyToken, bookingOpen, bookingLimiter, requireVerifiedEmail, createBooking);

/**
 * @swagger
 * /api/booking/tour-guide/me:
 *   get:
 *     summary: Ambil semua booking milik user saat ini
 *     tags: [BookingTourGuide]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar booking milik user
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingTourGuide'
 */
router.get("/me", verifyToken, checkPayments, getUserBookings);

/**
 * @swagger
 * /api/booking/tour-guide:
 *   get:
 *     summary: Admin - Ambil semua booking tour guide
 *     tags: [BookingTourGuide]
 *     responses:
 *       200:
 *         description: Semua booking
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingTourGuide'
 */
router.get("/", verifyToken, verifyAdmin, getAllBookings);

/**
 * @swagger
 * /api/booking/tour-guide/{id}/status:
 *   patch:
 *     summary: Update status pembayaran booking (admin/manual)
 *     tags: [BookingTourGuide]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: ID booking
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status_pembayaran:
 *                 type: string
 *                 enum: [pending, paid, failed, cancelled]
 *     responses:
 *       200:
 *         description: Booking ter-update
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookingTourGuide'
 *       400:
 *         description: Error
 */
router.patch("/:id/status", verifyToken, verifyAdmin, updateBookingStatus);

/**
 * @swagger
 * /api/booking/tour-guide/seller:
 *   get:
 *     summary: Ambil semua booking yang masuk untuk tour guide (sebagai seller)
 *     tags: [BookingTourGuide]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar booking untuk tour guide ini
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingTourGuide'
 */
router.get("/seller", verifyToken, getBookingsForSeller);


module.exports = router;
