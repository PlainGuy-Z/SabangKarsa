const { CloudinaryStorage } = require("multer-storage-cloudinary");
const multer = require("multer");
const cloudinary = require("../utils/cloudinary");

const paketStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "sabangkarsa/paket", 
    allowed_formats: ["jpg", "jpeg", "png"],
  },
});

const uploadPaket = multer({
  storage: paketStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/jpg"].includes(file.mimetype);
    cb(allowed ? null : new Error("Format file tidak didukung"), allowed);
  },
});

module.exports = uploadPaket;
