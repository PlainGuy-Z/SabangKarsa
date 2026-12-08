const crypto = require("crypto");
const passport = require("passport");

// Mencegah orang lain membuat korban masuk ke akun milik penyerang: balasan Google
// hanya diterima bila membawa kode acak yang tadi disimpan di peramban yang sama.
const COOKIE = "oauth_state";
const OPTIONS = { httpOnly: true, secure: true, sameSite: "lax" };

function startGoogle(req, res, next) {
  const state = crypto.randomBytes(24).toString("hex");
  res.cookie(COOKIE, state, { ...OPTIONS, maxAge: 10 * 60 * 1000 });
  passport.authenticate("google", { scope: ["profile", "email"], state })(req, res, next);
}

function requireState(req, res, next) {
  const expected = req.cookies?.[COOKIE];
  res.clearCookie(COOKIE, OPTIONS);
  if (!expected || req.query.state !== expected) return res.redirect("/");
  next();
}

module.exports = { startGoogle, requireState };
