// Bukti transfer disimpan tertutup di Cloudinary, tanpa diperkecil agar tetap terbaca.
const cloudinary = require("./cloudinary");
const { parseDocumentUrl } = require("./documents");

const uploadProof = (buffer) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { folder: "sabangkarsa/bukti-bayar", type: "authenticated", resource_type: "image", allowed_formats: ["jpg", "png"] },
        (err, result) => (err ? reject(err) : resolve(result.secure_url))
      )
      .end(buffer);
  });

// Berkas yang tidak terpakai dibuang. Gagal menghapus tidak membatalkan apa pun.
async function removeProof(url) {
  const file = parseDocumentUrl(url);
  if (!file) return;
  try {
    await cloudinary.uploader.destroy(file.publicId, { type: file.type, resource_type: file.resourceType, invalidate: true });
  } catch (err) {
    console.error("Gagal menghapus bukti lama:", err.message);
  }
}

module.exports = { uploadProof, removeProof };
