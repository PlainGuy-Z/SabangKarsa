const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ✅ Middleware cek token biasa
const verifyToken = (req, res, next) => {
  let token;
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ error: "Token tidak ditemukan" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: "Token tidak valid" });
  }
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

module.exports = { verifyToken, verifyAdmin, verifySeller, verifySellerUpload };
