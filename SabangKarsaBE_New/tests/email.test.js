const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeSettings } = require("./helpers");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");

const User = require("../models/User");
const BookingRental = require("../models/BookingRental");

const SMTP = { SMTP_HOST: "smtp.example.test", SMTP_USER: "halo@example.test", SMTP_PASS: "rahasia" };
beforeEach(() => Object.assign(process.env, SMTP));
after(() => Object.keys(SMTP).forEach((key) => delete process.env[key]));

function fakeMail(t, send) {
  const sent = [];
  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: send || (async (mail) => sent.push(mail)),
  }));
  return sent;
}

const tokenFrom = (mail) => new URL(mail.text.match(/https:\/\/\S+/)[0]).searchParams.get("token");

// Id berbeda tiap akun, karena kirim ulang dibatasi per akun.
let accounts = 0;
const nextId = () => `65f0000000000000000001${String((accounts += 1)).padStart(2, "0")}`;

async function register(t, email = "baru@a.test") {
  const id = nextId();
  t.mock.method(User, "findOne", async () => null);
  const create = t.mock.method(User, "create", async (doc) => ({ _id: id, ...doc }));
  const call = await serve(t, "/auth", require("../routes/authRoutes"));
  const res = await call("POST", "/register", { body: { name: "Baru", email, password: "rahasia123" } });
  return { res, call, id, doc: create.mock.calls[0].arguments[0] };
}

test("pendaftaran mengirim tautan verifikasi ke email yang dipakai", async (t) => {
  const sent = fakeMail(t);

  const { res, doc } = await register(t);

  assert.equal(res.status, 201);
  assert.equal(doc.emailVerified, false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "baru@a.test");
  assert.match(sent[0].text, /https:\/\/example\.test\/api\/auth\/verify-email\?token=/);
});

test("server email yang macet tidak menahan pendaftaran", async (t) => {
  fakeMail(t, () => new Promise(() => {}));

  const { res } = await register(t, "macet@a.test");

  assert.equal(res.status, 201);
});

test("pendaftaran tetap berhasil walau email gagal terkirim", async (t) => {
  t.mock.method(console, "error", () => {});
  fakeMail(t, async () => {
    throw new Error("SMTP mati");
  });

  const { res } = await register(t, "gagal@a.test");

  assert.equal(res.status, 201);
});

test("membuka tautan saja belum memverifikasi; harus menekan tombol", async (t) => {
  const sent = fakeMail(t);
  const update = t.mock.method(User, "updateOne", async () => ({ matchedCount: 1 }));
  const { call, id } = await register(t, "klik@a.test");
  const token = tokenFrom(sent[0]);

  const opened = await call("GET", `/verify-email?token=${token}`);
  assert.equal(opened.status, 200);
  assert.match(opened.body, /<form method="post"/);
  assert.equal(update.mock.callCount(), 0);

  const confirmed = await call("POST", "/verify-email", {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    raw: new URLSearchParams({ token }).toString(),
  });
  assert.equal(confirmed.status, 200);
  assert.deepEqual(update.mock.calls[0].arguments, [
    { _id: id, email: "klik@a.test" },
    { emailVerified: true },
  ]);
});

test("tautan verifikasi dan token sesi tidak bisa saling menggantikan", async (t) => {
  const sent = fakeMail(t);
  const update = t.mock.method(User, "updateOne", async () => ({ matchedCount: 1 }));
  const { call } = await register(t, "tukar@a.test");
  const session = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const asSession = await session("GET", "/me", { token: tokenFrom(sent[0]) });
  const asVerification = await call("POST", "/verify-email", { body: { token: tokenFor() } });
  const forged = await call("GET", `/verify-email?token=${jwt.sign({ id: USER.id }, "palsu")}`);
  const injected = await call("GET", `/verify-email?token=%22%3E%3Cscript%3E`);

  assert.equal(asSession.status, 403);
  assert.equal(asVerification.status, 400);
  assert.equal(forged.status, 400);
  assert.doesNotMatch(String(injected.body), /<script>/);
  assert.equal(update.mock.callCount(), 0);
});

const account = (t, emailVerified) =>
  t.mock.method(User, "findById", () => ({
    select: async () => ({ _id: "65f000000000000000000077", email: "belum@a.test", name: "x", emailVerified }),
  }));

test("email belum diverifikasi tidak bisa memesan, tautan dikirim ulang tanpa membanjiri", async (t) => {
  fakeSettings(t); // gerbang pemesanan membaca pengaturan
  const sent = fakeMail(t);
  account(t, false);
  const create = t.mock.method(BookingRental, "create", async () => ({}));
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));
  const book = () => call("POST", "/", { token: tokenFor(), body: {} });

  assert.equal((await book()).status, 403);
  assert.equal((await book()).status, 403);
  assert.equal(sent.length, 1);
  assert.equal(create.mock.callCount(), 0);
});

test("akun lama dan akun terverifikasi tidak terhalang", async (t) => {
  fakeSettings(t); // gerbang pemesanan membaca pengaturan
  fakeMail(t);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  for (const state of [true, undefined]) {
    account(t, state);
    const res = await call("POST", "/", { token: tokenFor(), body: {} });
    assert.equal(res.status, 400, String(state)); // lolos ke validasi pesanan
  }
});

test("tanpa pengaturan email, tidak ada yang diblokir", async (t) => {
  fakeSettings(t); // gerbang pemesanan membaca pengaturan
  delete process.env.SMTP_PASS;
  const find = account(t, false);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const res = await call("POST", "/", { token: tokenFor(), body: {} });

  assert.equal(res.status, 400);
  assert.equal(find.mock.callCount(), 0);
});

// ---- Login Google ----

const profile = (verified = true) => ({ displayName: "Asli", emails: [{ value: "asli@a.test", verified }] });

test("masuk lewat Google mengusir kata sandi yang dipasang orang lain", async (t) => {
  const { findOrCreateGoogleUser } = require("../utils/google-user");
  const squatted = { emailVerified: false, password: "hash-penyerang", saved: 0, async save() { this.saved += 1; } };
  t.mock.method(User, "findOne", async () => squatted);

  const user = await findOrCreateGoogleUser(profile());

  assert.notEqual(user.password, "hash-penyerang");
  assert.equal(user.emailVerified, true);
  assert.equal(user.saved, 1);
});

test("akun lama tidak diubah saat masuk lewat Google", async (t) => {
  const { findOrCreateGoogleUser } = require("../utils/google-user");
  const old = { password: "hash-lama", async save() { throw new Error("tidak boleh"); } };
  t.mock.method(User, "findOne", async () => old);

  assert.equal((await findOrCreateGoogleUser(profile())).password, "hash-lama");
});

test("email Google yang belum terverifikasi ditolak", async (t) => {
  const { findOrCreateGoogleUser } = require("../utils/google-user");
  const find = t.mock.method(User, "findOne", async () => null);

  await assert.rejects(findOrCreateGoogleUser(profile(false)));
  assert.equal(find.mock.callCount(), 0);
});
