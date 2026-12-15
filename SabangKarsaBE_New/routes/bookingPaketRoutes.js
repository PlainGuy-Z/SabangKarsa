const express = require("express");
const { createBooking, getMyBookings, getAllBookings } = require("../controllers/bookingPaketController");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { requireVerifiedEmail } = require("../utils/email-verification");
const { bookingLimiter } = require("../middleware/security");
const bookingOpen = require("../middleware/bookingOpen");

const router = express.Router();

router.post("/", verifyToken, bookingLimiter, bookingOpen, requireVerifiedEmail, createBooking);
router.get("/me", verifyToken, getMyBookings);
router.get("/", verifyToken, verifyAdmin, getAllBookings); // bisa dibatasi hanya admin

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: BookingPaket
 *   description: API untuk booking paket wisata
 */

/**
 * @swagger
 * /api/booking/paket:
 *   post:
 *     summary: Buat booking paket wisata
 *     tags: [BookingPaket]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paket
 *               - tanggal
 *               - jumlahOrang
 *             properties:
 *               paket:
 *                 type: string
 *                 description: ID paket wisata
 *               tanggal:
 *                 type: string
 *                 format: date
 *               jumlahOrang:
 *                 type: number
 *     responses:
 *       201:
 *         description: Booking berhasil dibuat
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookingPaket'
 *       400:
 *         description: Input tidak lengkap
 */
/**
 * @swagger
 * /api/booking/paket/me:
 *   get:
 *     summary: Ambil semua booking paket milik user saat ini
 *     tags: [BookingPaket]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List booking milik user
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingPaket'
 */
/**
 * @swagger
 * /api/booking/paket:
 *   get:
 *     summary: Ambil semua booking paket (hanya admin / super admin)
 *     tags: [BookingPaket]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List semua booking paket
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/BookingPaket'
 */
    