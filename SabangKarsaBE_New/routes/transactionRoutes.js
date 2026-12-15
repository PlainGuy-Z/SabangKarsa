const express = require("express");
const router = express.Router();
const { verifyToken, verifySeller } = require("../middleware/auth");
const { listMine } = require("../controllers/transactionController");
const qris = require("../controllers/qrisAdminController");

// @route   GET /transaksi/saya
// @desc    Transaksi untuk layanan milik seller yang masuk (hanya baca)
router.get("/saya", verifyToken, verifySeller, listMine);

// Keputusan dan bukti QRIS: admin untuk semua, seller hanya untuk layanannya (dicek di pengendali).
// @route   GET /transaksi/qris/:jenis/:id/bukti
router.get("/qris/:jenis/:id/bukti", verifyToken, verifySeller, qris.openProof);
// @route   PUT /transaksi/qris/:jenis/:id
router.put("/qris/:jenis/:id", verifyToken, verifySeller, qris.decide);

module.exports = router;
