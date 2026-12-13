const mongoose = require("mongoose");

function hidePassword(doc, ret) {
  delete ret.password;
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      unique: true,
      required: true,
    },
    password: {
      type: String,
      required: true,
    },
    no_hp: {
      type: String,
    },
    alamat: {
      type: String,
    },
    // false = menunggu verifikasi. Tidak diisi = akun lama.
    emailVerified: {
      type: Boolean,
    },
    role: {
      type: String,
      enum: ["buyer", "seller", "admin"],
      required: true,
    },
  },
  {
    timestamps: true,
    // Hash kata sandi tidak pernah ikut dikirim sebagai JSON.
    toJSON: { transform: hidePassword },
    toObject: { transform: hidePassword },
  }
);

userSchema.index({ createdAt: -1 });

module.exports = mongoose.model("User", userSchema);
