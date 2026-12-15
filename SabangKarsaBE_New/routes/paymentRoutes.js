const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { reconcileSoon } = require('../utils/reconcile');
const qrisController = require('../controllers/qrisController');
const { verifyToken } = require('../middleware/auth');
const { proofLimiter, statusLimiter } = require('../middleware/security');
const uploadImage = require('../middleware/uploadImage');

// @route   GET /payments/metode
// @desc    Metode untuk pesanan baru (ipaymu atau qris)
// @access  Public
router.get('/metode', qrisController.getMethod);

// @route   GET /payments/qris/:jenis/:id
// @desc    Halaman bayar QRIS milik pembeli (QR berisi nominal pesanan)
router.get('/qris/:jenis/:id', verifyToken, qrisController.getPayment);

// @route   POST /payments/qris/:jenis/:id/bukti
// @desc    Unggah bukti transfer (bukti: JPG/PNG, nama_pengirim)
router.post('/qris/:jenis/:id/bukti', verifyToken, proofLimiter, uploadImage('bukti'), qrisController.uploadProof);

// @route   GET /payments/status/:jenis/:id
// @desc    Keadaan pembayaran pesanan milik sendiri (iPaymu atau QRIS), untuk dipantau halaman bayar
router.get('/status/:jenis/:id', verifyToken, statusLimiter, paymentController.getStatus);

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
