// Pesan error untuk klien: cukup jelas untuk diperbaiki, tanpa detail server.
const SERVER_ERROR = "Terjadi kesalahan pada server";

function sendError(res, err) {
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: `Data tidak valid: ${Object.keys(err.errors || {}).join(", ")}` });
  }
  if (err.name === "CastError") return res.status(400).json({ error: "Data tidak valid" });
  if (err.code === 11000) return res.status(400).json({ error: "Data sudah ada" });
  console.error(err);
  return res.status(500).json({ error: SERVER_ERROR });
}

// Penangan terakhir Express: JSON rusak, berkas ditolak, dan error tak terduga.
// eslint-disable-next-line no-unused-vars
function handleError(err, req, res, next) {
  const isUpload = err.name === "MulterError";
  const status = isUpload ? 400 : err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) {
    console.error("❌ Unhandled Error:", err);
  } else {
    // Objek errornya membawa isi permintaan, yang bisa berisi kata sandi.
    console.warn(`Permintaan ditolak (${status}): ${req.method} ${req.path} ${err.type || err.code || err.name}`);
  }
  if (isUpload) return res.status(400).json({ error: "Berkas tidak bisa diterima" });
  res.status(status).json({ error: status === 500 ? SERVER_ERROR : "Permintaan tidak valid" });
}

module.exports = { sendError, handleError };
