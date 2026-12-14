const User = require("../models/User");
const VerifikasiSeller = require("../models/VerifikasiSeller");
const { isObjectId } = require("../utils/booking");
const { DOCUMENT_FIELDS, temporaryDocumentUrl } = require("../utils/documents");
const { sendError } = require("../utils/errors");
const { parsePaging, searchPattern, paginate } = require("../utils/pagination");
const { countFlagged } = require("./flaggedPaymentController");
const { countWaiting } = require("./qrisAdminController");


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
    sendError(res, err);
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

// Dokumen dibuka satu per satu lewat endpoint khusus, jadi lokasinya tidak ikut dikirim.
function attachVerifikasi(users, verifications) {
  const byUser = new Map();
  verifications.forEach((v) => {
    DOCUMENT_FIELDS.forEach((field) => delete v[field]);
    byUser.set(String(v.user), v);
  });
  return users.map((user) => ({ ...user.toObject(), verifikasi: byUser.get(String(user._id)) || null }));
}

exports.getAllUsersWithVerifikasi = async (req, res) => {
  try {
    const paging = parsePaging(req.query);
    if (!paging) {
      const users = await User.find().select("-password");
      const verifications = await VerifikasiSeller.find().lean();
      return res.status(200).json({ users: attachVerifikasi(users, verifications) });
    }

    const filter = {};
    if (User.schema.path("role").enumValues.includes(req.query.role)) filter.role = req.query.role;
    const pattern = searchPattern(req.query.q);
    if (pattern) filter.$or = [{ name: pattern }, { email: pattern }];

    const result = await paginate(User, filter, paging, { select: "-password" });
    const verifications = await VerifikasiSeller.find({ user: { $in: result.data.map((u) => u._id) } }).lean();
    res.status(200).json({ ...result, data: attachVerifikasi(result.data, verifications) });
  } catch (err) {
    sendError(res, err);
  }
};

// Pengajuan penjual per status; yang paling lama menunggu tampil lebih dulu.
exports.listVerifikasi = async (req, res) => {
  try {
    const paging = parsePaging({ ...req.query, page: req.query.page ?? "1" });
    const statuses = VerifikasiSeller.schema.path("status").enumValues;
    const status = statuses.includes(req.query.status) ? req.query.status : "pending";
    const result = await paginate(VerifikasiSeller, { status }, paging, {
      sort: status === "pending" ? { updatedAt: 1, _id: 1 } : { updatedAt: -1, _id: -1 },
      select: DOCUMENT_FIELDS.map((field) => `-${field}`).join(" "),
      populate: { path: "user", select: "name email no_hp alamat role" },
    });
    res.status(200).json(result);
  } catch (err) {
    sendError(res, err);
  }
};

// Angka untuk kartu statistik dan menu, tanpa mengirim isi daftarnya.
exports.getSummary = async (req, res) => {
  try {
    const [users, sellers, admins, pendingVerifications, flaggedPayments, pendingQris] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "seller" }),
      User.countDocuments({ role: "admin" }),
      VerifikasiSeller.countDocuments({ status: "pending" }),
      countFlagged(),
      countWaiting(),
    ]);
    res.status(200).json({ users, sellers, admins, pendingVerifications, flaggedPayments, pendingQris });
  } catch (err) {
    sendError(res, err);
  }
};
