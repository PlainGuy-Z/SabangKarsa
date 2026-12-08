  const User = require("../models/User");
  const bcrypt = require("bcryptjs");
  const jwt = require("jsonwebtoken");
  const { isMailConfigured } = require("../utils/mailer");
  const { sendVerification } = require("../utils/email-verification");
  const { sendError } = require("../utils/errors");

  // Mencegah operator database (mis. {"$ne": null}) masuk sebagai nilai pencarian.
  const isText = (value) => typeof value === "string" && value.length > 0;
  const isOptionalText = (value) => value === undefined || value === null || typeof value === "string";

  exports.register = async (req, res) => {
    const { name, email, password, no_hp, alamat } = req.body;
    // Selalu pembeli. Menjadi penjual harus lewat verifikasi yang disetujui admin.
    const role = "buyer";
    try {
      if (!isText(name) || !isText(email) || !isText(password) ||
          !isOptionalText(no_hp) || !isOptionalText(alamat)) {
        return res.status(400).json({ error: "Semua field wajib harus diisi (name, email, password)" });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: "Password minimal 8 karakter" });
      }
      const existing = await User.findOne({ email });
      if (existing) return res.status(400).json({ error: "Email sudah terdaftar" });

      const hashed = await bcrypt.hash(password, 10);
      const user = await User.create({ 
        name, 
        email, 
        password: hashed, 
        role, 
        no_hp, 
        alamat,
        emailVerified: isMailConfigured() ? false : undefined,
      });
      // Tidak ditunggu: server email yang lambat tidak boleh menahan pendaftaran.
      if (isMailConfigured()) sendVerification(user);

      const token = jwt.sign(
        { id: user._id, role: user.role, email: user.email, name: user.name },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
      );

      res.cookie('token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
      });

      res.status(201).json({ 
        user: { 
          id: user._id, 
          name: user.name, 
          role: user.role,
          email: user.email,
          no_hp: user.no_hp,
          alamat: user.alamat
        } 
      });
    } catch (err) {
      // Dua pendaftaran serentak lolos pemeriksaan di atas; indeks unik menahannya.
      if (err.code === 11000) return res.status(400).json({ error: "Email sudah terdaftar" });
      sendError(res, err);
    }
  };


  exports.login = async (req, res) => {
    const { email, password } = req.body;
    try {
      if (!isText(email) || !isText(password)) {
        return res.status(400).json({ error: "Email dan password wajib diisi" });
      }
      const user = await User.findOne({ email });
      // Pesan yang sama untuk email tak dikenal dan password salah.
      const match = user && (await bcrypt.compare(password, user.password));
      if (!match) return res.status(400).json({ error: "Email atau password salah" });

      const token = jwt.sign(
        { id: user._id, role: user.role, email: user.email, name: user.name },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
      );

      res.cookie('token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
      });

      res.status(200).json({ user: { id: user._id, name: user.name, role: user.role } });
    } catch (err) {
      sendError(res, err);
    }
  };

  exports.logout = (req, res) => {
    res.clearCookie('token', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax'
    });
    res.status(200).json({ message: "Logout berhasil" });
  };
  exports.getAllUsers = async (req, res) => {
    try {
      // Cek role
      if (req.user.role !== 'admin') {
        return res.status(403).json({ error: "Hanya admin yang boleh mengakses" });
      }
      const users = await User.find().select('-password'); // jangan tampilkan password
      res.status(200).json({ users });
    } catch (err) {
      sendError(res, err);
    }
  };

  // ✅ Update data diri
  exports.updateProfile = async (req, res) => {
    const { name, no_hp, alamat } = req.body;
    try {
      const user = await User.findByIdAndUpdate(
        req.user.id,
        { name, no_hp, alamat },
        { new: true, runValidators: true }
      ).select('-password');
      res.status(200).json({ message: "Berhasil diupdate", user });
    } catch (err) {
      sendError(res, err);
    }
  };

  // ✅ Cek no_hp sudah pernah dipakai atau belum
  exports.checkPhoneNumber = async (req, res) => {
    const { no_hp } = req.body;
    try {
      if (!isText(no_hp)) {
        return res.status(400).json({ error: "Nomor HP wajib diisi" });
      }
      const existing = await User.findOne({ no_hp });
      if (existing) {
        return res.status(200).json({ used: true });
      } else {
        return res.status(200).json({ used: false });
      }
    } catch (err) {
      sendError(res, err);
    }
  };
        