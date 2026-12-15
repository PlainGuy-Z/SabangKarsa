const rateLimit = require("express-rate-limit");

// Origin yang boleh memanggil API lintas domain.
const PRODUCTION_ORIGINS = ["https://sabangkarsa.com", "https://www.sabangkarsa.com"];
const normalize = (origin) => String(origin).trim().replace(/\/+$/, "");

function isAllowedOrigin(origin) {
  const allowed = [
    ...PRODUCTION_ORIGINS,
    ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:5173"]),
    ...(process.env.CORS_ORIGIN || "").split(","),
    process.env.FRONTEND_URL || "",
  ]
    .map(normalize)
    .filter(Boolean);
  return Boolean(origin) && allowed.includes(normalize(origin));
}

const { ipKeyGenerator } = rateLimit;
const emailOf = (req) => (typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "");

const attemptLimiter = (limit, keyGenerator, options = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    keyGenerator,
    skipSuccessfulRequests: true,
    message: { error: "Terlalu banyak percobaan, coba lagi dalam 15 menit" },
    ...options,
  });

// Di belakang proxy banyak orang bisa terlihat satu IP, jadi batas utama per akun.
const loginLimiters = [
  attemptLimiter(10, (req) => `${ipKeyGenerator(req.ip)}|${emailOf(req)}`),
  attemptLimiter(30, (req) => emailOf(req) || ipKeyGenerator(req.ip)), // dari IP mana pun
  attemptLimiter(100, (req) => ipKeyGenerator(req.ip)), // menebak banyak akun
];

// Pendaftaran yang berhasil ikut dihitung, supaya akun tidak dibuat massal.
const registerLimiter = attemptLimiter(50, (req) => ipKeyGenerator(req.ip), { skipSuccessfulRequests: false });

// Cukup untuk pembeli sungguhan, tetapi menahan pemesanan massal.
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user.id),
  message: { error: "Terlalu banyak pesanan. Coba lagi dalam satu jam." },
});

// Unggah bukti: cukup untuk beberapa kali salah kirim.
const proofLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user.id),
  message: { error: "Terlalu banyak unggahan. Coba lagi dalam satu jam." },
});

// Polling status pembayaran oleh halaman bayar: wajar berkali-kali per menit, tetapi dibatasi per akun.
// Tidak dihitung pembatas global karena di belakang proxy banyak pembeli terlihat satu IP.
const statusLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  keyGenerator: (req) => String(req.user.id),
  message: { error: "Terlalu sering memeriksa status. Coba lagi sebentar." },
});

const skipGlobalLimit = (req) => req.path === "/health" || /^\/(api\/)?payments\/status\//.test(req.path);

const phoneCheckLimiter = attemptLimiter(30, (req) => ipKeyGenerator(req.ip), { skipSuccessfulRequests: false });

module.exports = { isAllowedOrigin, loginLimiters, registerLimiter, bookingLimiter, proofLimiter, statusLimiter, skipGlobalLimit, phoneCheckLimiter };
