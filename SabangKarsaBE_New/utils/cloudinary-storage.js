// Penyimpanan multer yang mengalirkan berkas langsung ke Cloudinary.
const cloudinary = require("./cloudinary");

const cloudinaryStorage = (params) => ({
  params,
  _handleFile(req, file, callback) {
    const upload = cloudinary.uploader.upload_stream({ ...params }, (err, result) => {
      if (err) return callback(err);
      callback(null, { path: result.secure_url, filename: result.public_id, size: result.bytes });
    });
    file.stream.pipe(upload);
  },
  _removeFile(req, file, callback) {
    cloudinary.uploader
      .destroy(file.filename, { type: params.type || "upload", invalidate: true })
      .then(() => callback(null), callback);
  },
});

module.exports = cloudinaryStorage;
