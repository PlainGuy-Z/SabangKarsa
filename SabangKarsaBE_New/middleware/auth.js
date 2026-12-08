const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ✅ Middleware cek token biasa
// Untuk halaman publik: kenali pengguna yang masuk, pengunjung tetap dilayani.
const optionalUser = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = req.cookies?.token || (header.startsWith("Bearer ") ? header.slice(7) : "");
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    // Tanpa token yang sah, perlakukan sebagai pengunjung.
  }
  next();
};

const verifyToken = async (req, res, next) => {
  let token;
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ error: "Token tidak ditemukan" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(403).json({ error: "Token tidak valid" });
  }

  // Token berlaku sehari. Hak admin dibaca dari database agar bisa dicabut saat itu juga.
  if (decoded.role === "admin") {
    try {
      const user = await User.findById(decoded.id).select("role");
      if (!user) return res.status(403).json({ error: "Token tidak valid" });
      decoded.role = user.role;
    } catch (err) {
      console.error("Gagal memeriksa role admin:", err.message);
      return res.status(500).json({ error: "Gagal memeriksa akses" });
    }
  }

  req.user = decoded;
  next();
};

// ✅ Middleware cek kalau user adalah admin
const verifyAdmin = (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Hanya admin yang diizinkan" });
  }
  next();
};

// Penjual atau admin. Role dibaca dari database, karena token bisa sudah usang
// (misalnya penjual baru disetujui atau dicabut).
const verifySeller = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("role");
    if (!user || !["seller", "admin"].includes(user.role)) {
      return res.status(403).json({ error: "Hanya penjual yang diizinkan" });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: "Gagal memeriksa akses" });
  }
};

// Unggahan file (multipart) hanya untuk penjual; JSON biasa diteruskan.
const verifySellerUpload = (req, res, next) =>
  req.is("multipart/form-data") ? verifySeller(req, res, next) : next();

module.exports = { verifyToken, verifyAdmin, verifySeller, verifySellerUpload, optionalUser };
