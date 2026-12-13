const express = require("express");
const router = express.Router();
const {verifyToken} = require("../middleware/auth");
const { updateRoleUserByAdmin, getAllUsersWithVerifikasi, reviewVerifikasi, openDocument, listVerifikasi, getSummary } = require("../controllers/userAdminController");
const { verifyAdmin } = require("../middleware/auth");
const { listFlaggedPayments, resolveFlaggedPayment } = require("../controllers/flaggedPaymentController");


/**
 * @swagger
 * tags:
 *   name: AdminUser
 *   description: API khusus admin untuk kelola user & verifikasi
 */

/**
 * @swagger
 * /api/admin/users:
 *   get:
 *     summary: Dapatkan semua user + data verifikasi mereka
 *     tags: [AdminUser]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Berhasil
 *       403:
 *         description: Hanya admin
 *       500:
 *         description: Server error
 */
router.get("/users", verifyToken, verifyAdmin, getAllUsersWithVerifikasi);

/**
 * @swagger
 * /api/admin/users/{userId}/role:
 *   put:
 *     summary: Update role user (misalnya buyer → seller)
 *     tags: [AdminUser]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [role]
 *             properties:
 *               role:
 *                 type: string
 *                 enum: [buyer, seller, admin]
 *     responses:
 *       200:
 *         description: Berhasil diupdate
 *       400:
 *         description: Role tidak valid
 *       404:
 *         description: User tidak ditemukan
 *       500:
 *         description: Server error
 */
router.put("/users/:userId/role", verifyToken, verifyAdmin, updateRoleUserByAdmin);

router.get("/summary", verifyToken, verifyAdmin, getSummary);

router.get("/verifikasi", verifyToken, verifyAdmin, listVerifikasi);

router.put("/verifikasi/:id/status", verifyToken, verifyAdmin, reviewVerifikasi);

router.get("/verifikasi/:id/dokumen/:jenis", verifyToken, verifyAdmin, openDocument);

// Untuk mengatur TRUST_PROXY_HOPS: "ip" seharusnya alamat Anda sendiri.
router.get("/ip", verifyToken, verifyAdmin, (req, res) => {
  res.json({ ip: req.ip, forwardedFor: req.headers["x-forwarded-for"] || null });
});

// Pembayaran yang perlu diperiksa atau direfund secara manual.
router.get("/pembayaran-bermasalah", verifyToken, verifyAdmin, listFlaggedPayments);
router.put("/pembayaran-bermasalah/:jenis/:id/selesai", verifyToken, verifyAdmin, resolveFlaggedPayment);

module.exports = router;
