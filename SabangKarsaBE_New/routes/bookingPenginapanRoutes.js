const express = require("express");
const {
  createBooking,
  getMyBookings,
  getBookingById,
  updatePaymentStatus,
  deleteBooking,
  getBookingsForSeller,
} = require("../controllers/bookingPenginapanController");

const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { requireVerifiedEmail } = require("../utils/email-verification");
const checkPayments = require("../middleware/checkPayments");
const { bookingLimiter } = require("../middleware/security");
const bookingOpen = require("../middleware/bookingOpen");
const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: BookingPenginapan
 *   description: API untuk booking penginapan (dengan iPaymu)
 */

/**
 * @swagger
 * /api/booking/penginapan:
 *   post:
 *     summary: Buat booking penginapan + generate payment iPaymu
 *     tags: [BookingPenginapan]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - penginapan
 *               - check_in_date
 *               - check_out_date
 *               - jumlah_kamar
 *             properties:
 *               penginapan:
 *                 type: string
 *               check_in_date:
 *                 type: string
 *                 format: date
 *               check_out_date:
 *                 type: string
 *                 format: date
 *               jumlah_kamar:
 *                 type: number
 *     responses:
 *       201:
 *         description: Booking berhasil + data payment iPaymu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 booking:
 *                   $ref: '#/components/schemas/BookingPenginapan'
 *                 payment:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                     redirect_url:
 *                       type: string
 *       400:
 *         description: Error input
 */
router.post("/", verifyToken, bookingOpen, bookingLimiter, requireVerifiedEmail, createBooking);

/**
 * @swagger
 * /api/booking/penginapan:
 *   get:
 *     summary: Ambil semua booking milik user saat ini
 *     tags: [BookingPenginapan]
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
 *                 $ref: '#/components/schemas/BookingPenginapan'
 */
router.get("/", verifyToken, checkPayments, getMyBookings);

/**
 * @swagger
 * /api/booking/penginapan/seller:
 *   get:
 *     summary: Ambil semua booking yang masuk untuk penginapan (sebagai seller)
 *     tags: [BookingPenginapan]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar booking untuk penginapan ini
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingPenginapan'
 */
router.get("/seller", verifyToken, getBookingsForSeller);

/**
 * @swagger
 * /api/booking/penginapan/{id}:
 *   get:
 *     summary: Ambil detail booking penginapan berdasarkan ID
 *     tags: [BookingPenginapan]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID booking
 *     responses:
 *       200:
 *         description: Detail booking ditemukan
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookingPenginapan'
 *       404:
 *         description: Booking tidak ditemukan
 */
router.get("/:id", verifyToken, getBookingById);

/**
 * @swagger
 * /api/booking/penginapan/{id}:
 *   delete:
 *     summary: Hapus booking penginapan
 *     tags: [BookingPenginapan]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID booking
 *     responses:
 *       200:
 *         description: Booking dihapus
 *       404:
 *         description: Booking tidak ditemukan
 */
router.delete("/:id", verifyToken, deleteBooking);

/**
 * @swagger
 * /api/booking/penginapan/{id}/payment-status:
 *   put:
 *     summary: Update status pembayaran booking (admin/manual/callback)
 *     tags: [BookingPenginapan]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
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
 *               payment_id:
 *                 type: string
 *     responses:
 *       200:
 *         description: Booking ter-update
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookingPenginapan'
 *       400:
 *         description: Error
 */
router.put("/:id/payment-status", verifyToken, verifyAdmin, updatePaymentStatus);


module.exports = router;
