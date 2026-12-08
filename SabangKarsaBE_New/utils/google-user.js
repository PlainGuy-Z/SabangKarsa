const crypto = require("crypto");
const User = require("../models/User");

const randomPassword = () => crypto.randomBytes(32).toString("hex"); // bukan hash, tidak bisa dipakai login

async function findOrCreateGoogleUser(profile) {
  const { value: email, verified } = profile.emails[0];
  if (verified === false) throw new Error("Email Google belum terverifikasi");

  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: profile.displayName,
      email,
      password: randomPassword(),
      role: "buyer",
      no_hp: "-",
      alamat: "-",
      emailVerified: true,
    });
  } else if (user.emailVerified === false) {
    // Akun dibuat tanpa bukti kepemilikan email: pemilik asli mengambil alih,
    // kata sandi yang dipasang sebelumnya tidak berlaku lagi.
    user.password = randomPassword();
    user.emailVerified = true;
    await user.save();
  }
  return user;
}

module.exports = { findOrCreateGoogleUser };
