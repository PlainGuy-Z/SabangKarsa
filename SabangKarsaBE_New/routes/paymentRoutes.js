const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { reconcileSoon } = require('../utils/reconcile');

// @route   POST /payments/ipaymu/notify
// @desc    Notifikasi pembayaran dari iPaymu
// @access  Public (tanda tangan diperiksa, status dicek ulang ke iPaymu)
router.post('/ipaymu/notify', express.urlencoded({ extended: false }), paymentController.handleNotify);

// @route   GET /payments/ipaymu/reconcile
// @desc    Pemicu cek ulang untuk cron atau pemantau; tidak mengembalikan data
router.get('/ipaymu/reconcile', (req, res) => {
  reconcileSoon();
  res.json({ status: 'OK' });
});

module.exports = router;
