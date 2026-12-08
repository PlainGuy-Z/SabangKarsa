const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { isMailConfigured, sendMail } = require("./mailer");

const RESEND_MS = 2 * 60 * 1000;
const lastSent = new Map(); // id pengguna -> waktu kirim terakhir

// Kunci terpisah, supaya tautan verifikasi tidak bisa dipakai sebagai token sesi.
const secret = () => `${process.env.JWT_SECRET}:verify-email`;

async function sendVerification(user) {
  const id = String(user._id);
  if (Date.now() - (lastSent.get(id) || 0) < RESEND_MS) return;
  lastSent.set(id, Date.now());

  const token = jwt.sign({ id, email: user.email }, secret(), { expiresIn: "1d" });
  const link = `${process.env.FRONTEND_URL.replace(/\/$/, "")}/api/auth/verify-email?token=${token}`;
  try {
    await sendMail({
      to: user.email,
      subject: "Verifikasi email SabangKarsa",
      text:
        `Buka tautan ini untuk memverifikasi email Anda (berlaku 24 jam):\n${link}\n\n` +
        "Abaikan pesan ini bila Anda tidak mendaftar di SabangKarsa.",
    });
  } catch (err) {
    lastSent.delete(id);
    console.error("Gagal mengirim email verifikasi:", err.message);
  }
}

function readToken(token) {
  try {
    return jwt.verify(String(token), secret());
  } catch {
    return null;
  }
}

const page = (message, form = "") =>
  `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
  `<title>Verifikasi email</title><body><h1>SabangKarsa</h1><p>${message}</p>${form}` +
  `<p><a href="/">Kembali ke beranda</a></p></body></html>`;

const INVALID = page("Tautan tidak berlaku atau sudah kedaluwarsa.");

// Membuka tautan hanya menampilkan tombol; pemindai email tidak ikut memverifikasi.
function showConfirmation(req, res) {
  const { token } = req.query;
  if (!readToken(token)) return res.status(400).send(INVALID);
  // Token sudah lolos verifikasi, jadi hanya berisi karakter JWT.
  res.send(
    page(
      "Tekan tombol di bawah bila Anda yang mendaftar.",
      `<form method="post" action="verify-email"><input type="hidden" name="token" value="${token}">` +
        `<button type="submit">Verifikasi email saya</button></form>`
    )
  );
}

async function confirmEmail(req, res) {
  const data = readToken(req.body?.token);
  if (!data) return res.status(400).send(INVALID);
  try {
    await User.updateOne({ _id: data.id, email: data.email }, { emailVerified: true });
    res.send(page("Email Anda sudah terverifikasi."));
  } catch (err) {
    console.error("Gagal memverifikasi email:", err.message);
    res.status(500).send(page("Terjadi kesalahan. Silakan coba lagi."));
  }
}

// Akun yang belum memverifikasi email tidak boleh memesan atau mengajukan jadi penjual.
// Akun lama (tanpa penanda) dan server tanpa pengaturan email tidak diblokir.
async function requireVerifiedEmail(req, res, next) {
  if (!isMailConfigured()) return next();
  try {
    const user = await User.findById(req.user.id).select("emailVerified email name");
    if (user?.emailVerified !== false) return next();
    await sendVerification(user);
    res.status(403).json({ error: "Verifikasi email Anda dulu. Tautannya kami kirim ke email Anda." });
  } catch (err) {
    console.error("Gagal memeriksa verifikasi email:", err.message);
    res.status(500).json({ error: "Gagal memeriksa akun" });
  }
}

module.exports = { sendVerification, showConfirmation, confirmEmail, requireVerifiedEmail };
