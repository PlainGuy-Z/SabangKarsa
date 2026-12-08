const User = require("../models/User");
const VerifikasiSeller = require("../models/VerifikasiSeller");
const { isObjectId } = require("../utils/booking");
const { DOCUMENT_FIELDS, temporaryDocumentUrl } = require("../utils/documents");


exports.updateRoleUserByAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    if (!['buyer', 'seller', 'admin'].includes(role)) {
      return res.status(400).json({ error: "Role tidak valid" });
    }

    const updated = await User.findByIdAndUpdate(
      userId,
      { role },
      { new: true }
    ).select("-password");

    if (!updated) return res.status(404).json({ error: "User tidak ditemukan" });

    res.status(200).json({ message: "Role user berhasil diupdate", user: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Setujui atau tolak pengajuan penjual.
exports.reviewVerifikasi = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!isObjectId(id) || !["approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Data tidak valid" });
    }

    const verifikasi = await VerifikasiSeller.findByIdAndUpdate(id, { status }, { new: true });
    if (!verifikasi) return res.status(404).json({ error: "Pengajuan tidak ditemukan" });

    const [from, to] = status === "approved" ? ["buyer", "seller"] : ["seller", "buyer"];
    await User.updateOne({ _id: verifikasi.user, role: from }, { role: to });

    res.status(200).json({ message: "Status verifikasi diperbarui" });
  } catch (err) {
    console.error("Error di reviewVerifikasi:", err.message);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
};

// Arahkan admin ke tautan dokumen yang berlaku beberapa menit saja.
exports.openDocument = async (req, res) => {
  try {
    const { id, jenis } = req.params;
    if (!isObjectId(id) || !DOCUMENT_FIELDS.includes(jenis)) {
      return res.status(400).json({ error: "Data tidak valid" });
    }
    const verifikasi = await VerifikasiSeller.findById(id);
    const url = verifikasi && temporaryDocumentUrl(verifikasi[jenis]);
    if (!url) return res.status(404).json({ error: "Dokumen tidak ditemukan" });
    res.set("Cache-Control", "no-store");
    res.redirect(url);
  } catch (err) {
    console.error("Error di openDocument:", err.message);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
};

exports.getAllUsersWithVerifikasi = async (req, res) => {
  try {
    const users = await User.find().select("-password");

    const verifikasiMap = await VerifikasiSeller.find().lean();
    const verifikasiByUserId = {};
    verifikasiMap.forEach(v => {
      // Dokumen dibuka satu per satu lewat endpoint khusus.
      DOCUMENT_FIELDS.forEach(field => delete v[field]);
      verifikasiByUserId[v.user.toString()] = v;
    });

    const combined = users.map(user => ({
      ...user.toObject(),
      verifikasi: verifikasiByUserId[user._id.toString()] || null
    }));

    res.status(200).json({ users: combined });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
