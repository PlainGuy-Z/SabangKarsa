const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const User = require("../models/User");
const { findOrCreateGoogleUser } = require("../utils/google-user");

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: "/api/auth/google/callback",
}, 
async (accessToken, refreshToken, profile, done) => {
  try {
    return done(null, await findOrCreateGoogleUser(profile));
  } catch (err) {
    return done(err, null);
  }
}));

// Serialize & deserialize user (kalau pakai session, optional)
passport.serializeUser((user, done) => {
  done(null, user.id);
});
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});
