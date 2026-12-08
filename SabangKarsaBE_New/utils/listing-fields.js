// Hanya kolom milik skema yang boleh diisi dari permintaan. Pemilik, foto (dari unggahan),
// penilai, dan penanda waktu ditentukan server.
const SERVER_FIELDS = ["_id", "__v", "createdAt", "updatedAt", "penyedia", "pemilik_id", "reviewers", "gambar", "foto"];
const ADMIN_FIELDS = ["rating", "jumlah_review"];

function pickListingFields(Model, body, { isAdmin = false } = {}) {
  const allowed = Object.keys(Model.schema.paths).filter(
    (key) => !SERVER_FIELDS.includes(key) && (isAdmin || !ADMIN_FIELDS.includes(key))
  );
  return Object.fromEntries(Object.entries(body || {}).filter(([key]) => allowed.includes(key)));
}

module.exports = { pickListingFields };
