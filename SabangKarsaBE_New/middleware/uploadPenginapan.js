const multer = require("multer");
const cloudinaryStorage = require("../utils/cloudinary-storage");

const penginapanStorage = cloudinaryStorage({
  folder: "sabangkarsa/penginapan", 
  allowed_formats: ["jpg", "jpeg", "png"],
});

const uploadPenginapan = multer({
  storage: penginapanStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung'), false);
    }
  }
});

module.exports = uploadPenginapan;
