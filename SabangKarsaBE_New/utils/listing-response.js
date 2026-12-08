// Jawaban daftar dan detail layanan. Kontak penjual hanya dikirim ke yang sudah masuk.
function sendListing(req, res, data, contactFields = []) {
  // Isinya berbeda per orang, jadi tidak boleh disimpan cache bersama.
  res.set("Cache-Control", "private, no-store");
  if (req.user || contactFields.length === 0) return res.json(data);

  const hide = (doc) => {
    const entry = doc.toJSON();
    for (const field of contactFields) delete entry[field];
    return { ...entry, kontakDisembunyikan: true };
  };
  return res.json(Array.isArray(data) ? data.map(hide) : hide(data));
}

module.exports = { sendListing };
