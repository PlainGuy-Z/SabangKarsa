const { reconcileSoon } = require("../utils/reconcile");

// Saat pembeli membuka pesanannya, pembayaran yang belum tercatat ikut dicek.
module.exports = (req, res, next) => {
  reconcileSoon();
  next();
};
