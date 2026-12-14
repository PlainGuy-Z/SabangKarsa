// Satu gambar kecil ditampung di memori supaya isinya bisa diperiksa sebelum disimpan.
const multer = require("multer");

const MAX_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5, parts: 8, fieldSize: 1024 },
});

const uploadImage = (field) => {
  const receive = upload.single(field);
  return (req, res, next) =>
    receive(req, res, (err) => {
      if (!err) return next();
      const message = err.code === "LIMIT_FILE_SIZE" ? "Ukuran gambar paling besar 5 MB" : "Berkas tidak bisa diterima";
      res.status(400).json({ error: message });
    });
};

module.exports = uploadImage;
