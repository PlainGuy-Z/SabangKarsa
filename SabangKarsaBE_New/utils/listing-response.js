// Jawaban daftar dan detail layanan. Kontak penjual hanya dikirim ke yang sudah masuk.
function forViewer(req, res, data, contactFields) {
  // Isinya berbeda per orang, jadi tidak boleh disimpan cache bersama.
  res.set("Cache-Control", "private, no-store");
  if (req.user || contactFields.length === 0) return data;

  const hide = (doc) => {
    const entry = doc.toJSON();
    for (const field of contactFields) delete entry[field];
    return { ...entry, kontakDisembunyikan: true };
  };
  return Array.isArray(data) ? data.map(hide) : hide(data);
}

function sendListing(req, res, data, contactFields = []) {
  return res.json(forViewer(req, res, data, contactFields));
}

function sendListingPage(req, res, result, contactFields = []) {
  return res.json({ ...result, data: forViewer(req, res, result.data, contactFields) });
}

module.exports = { sendListing, sendListingPage };
