// Dokumen verifikasi (KTP, NPWP) disimpan tertutup di Cloudinary dan hanya
// dibuka lewat tautan yang cepat kedaluwarsa.
const cloudinary = require("./cloudinary");

const DOCUMENT_FIELDS = ["ktp", "npwp", "dokumenBisnis"];
const LINK_SECONDS = 5 * 60;

// https://res.cloudinary.com/<cloud>/<jenis>/<tipe>/[s--tanda--/]v123/<public_id>.<format>
function parseDocumentUrl(url) {
  const match =
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|raw|video)\/(upload|authenticated|private)\/(?:s--[\w-]+--\/)?(?:v\d+\/)?(.+)\.([a-z0-9]+)$/i.exec(
      url || ""
    );
  if (!match) return null;
  const [, resourceType, type, publicId, format] = match;
  return { resourceType, type, publicId: decodeURIComponent(publicId), format };
}

function temporaryDocumentUrl(url) {
  const document = parseDocumentUrl(url);
  if (!document) return null;
  return cloudinary.utils.private_download_url(document.publicId, document.format, {
    resource_type: document.resourceType,
    type: document.type,
    attachment: false,
    expires_at: Math.floor(Date.now() / 1000) + LINK_SECONDS,
  });
}

module.exports = { DOCUMENT_FIELDS, parseDocumentUrl, temporaryDocumentUrl };
