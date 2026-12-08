const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');

// @route   POST /payments/ipaymu/notify
// @desc    Notifikasi pembayaran dari iPaymu
// @access  Public (tanda tangan diperiksa, status dicek ulang ke iPaymu)
router.post('/ipaymu/notify', express.urlencoded({ extended: false }), paymentController.handleNotify);

module.exports = router;
