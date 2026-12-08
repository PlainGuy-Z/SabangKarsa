// Memindahkan dokumen verifikasi lama yang masih publik menjadi tertutup.
// Cek dulu:  node scripts/secure-verification-docs.js
// Jalankan:  node scripts/secure-verification-docs.js --apply
require("dotenv").config();
const mongoose = require("mongoose");
const cloudinary = require("../utils/cloudinary");
const VerifikasiSeller = require("../models/VerifikasiSeller");
const { DOCUMENT_FIELDS, parseDocumentUrl } = require("../utils/documents");

async function secureDocuments({ apply, log = console.log }) {
  let found = 0;
  for (const record of await VerifikasiSeller.find()) {
    let changed = false;
    for (const field of DOCUMENT_FIELDS) {
      const document = parseDocumentUrl(record[field]);
      if (!document || document.type !== "upload") continue;
      found += 1;
      log(`${apply ? "Menutup" : "Masih publik"}: pengajuan ${record._id}, ${field}`);
      if (!apply) continue;

      const result = await cloudinary.uploader.rename(document.publicId, document.publicId, {
        resource_type: document.resourceType,
        type: "upload",
        to_type: "authenticated",
        invalidate: true,
      });
      record[field] = result.secure_url;
      changed = true;
    }
    if (changed) await record.save();
  }
  log(`${found} dokumen publik ${apply ? "sudah ditutup" : "ditemukan"}`);
  return found;
}

module.exports = { secureDocuments };

if (require.main === module) {
  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => secureDocuments({ apply: process.argv.includes("--apply") }))
    .catch((err) => {
      console.error("Gagal:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
