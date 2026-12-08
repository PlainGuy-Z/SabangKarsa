const mongoose = require("mongoose");

// Kunci singkat antar permintaan. _id unik, jadi hanya satu pemegang per kunci.
const lockSchema = new mongoose.Schema(
  {
    _id: String,
    owner: String,
    createdAt: { type: Date, default: Date.now, expires: 60 },
  },
  { versionKey: false }
);

module.exports = mongoose.model("Lock", lockSchema);
