// Daftar transaksi untuk admin (semua) dan seller (layanannya sendiri).
const { transactionPage } = require("../utils/transactions");
const { parsePaging } = require("../utils/pagination");

const one = (value) => (typeof value === "string" ? value : "");

const list = (scope) => async (req, res) => {
  try {
    const paging = parsePaging(req.query) || parsePaging({ ...req.query, page: "1" });
    const { kind, status, metode } = req.query;
    res.set("Cache-Control", "no-store");
    res.json(
      await transactionPage({
        paging,
        kind: one(kind),
        status: one(status),
        metode: one(metode),
        owner: scope === "seller" ? String(req.user.id) : null,
      })
    );
  } catch (err) {
    console.error("Gagal mengambil daftar transaksi:", err.message);
    res.status(500).json({ error: "Gagal mengambil data" });
  }
};

exports.listAll = list("admin");
exports.listMine = list("seller");
