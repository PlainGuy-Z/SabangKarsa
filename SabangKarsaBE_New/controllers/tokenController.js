const jwt = require("jsonwebtoken");

// Hanya memberi tahu apakah sesi masih aktif. Token tidak dikirim balik,
// supaya cookie httpOnly tetap tidak bisa dibaca JavaScript.
exports.checkToken = async (req, res) => {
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
    jwt.verify(token, process.env.JWT_SECRET);
    res.status(200).json({ active: true });
  } catch (error) {
    res.status(200).json({ active: false });
  }
};
