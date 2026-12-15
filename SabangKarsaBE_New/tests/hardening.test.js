// Input liar dan pesan error: hanya kolom yang dikenal yang tersimpan, detail server tidak bocor.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable, PassThrough } = require("node:stream");
const express = require("express");
const mongoose = require("mongoose");
const { USER, tokenFor, serve, fakeSettings } = require("./helpers");
const cloudinary = require("cloudinary").v2;

const User = require("../models/User");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");
const Penginapan = require("../models/Penginapan");

const ID = "65f0000000000000000000aa";
const OWNER = { toString: () => USER.id };
const asSeller = (t) => t.mock.method(User, "findById", () => ({ select: async () => ({ role: "seller" }) }));

const ATTACK = {
  _id: "65f0000000000000000000ff",
  __v: 99,
  createdAt: "2001-01-01",
  penyedia: "65f0000000000000000000ee",
  rating: 5,
  jumlah_review: 999,
  isAdmin: true,
  gambar: "https://jahat.example/x.png",
  foto: "https://jahat.example/x.png",
  "penyedia.$": "x",
};

for (const [label, routes, Model, path, field] of [
  ["rental", "../routes/rentalRoutes", Rental, "/rental", "name"],
  ["tour guide", "../routes/tourGuideRoutes", TourGuide, "/tourguides", "name"],
  ["penginapan", "../routes/penginapanRoutes", Penginapan, "/penginapan", "nama"],
]) {
  test(`pemilik ${label} hanya bisa mengubah kolom yang memang boleh diubah`, async (t) => {
    const doc = { penyedia: OWNER, async save() {} };
    asSeller(t);
    t.mock.method(Model, "findById", async () => doc);
    const call = await serve(t, path, require(routes));

    const res = await call("PUT", `/${ID}`, { token: tokenFor(), body: { ...ATTACK, [field]: "Nama Baru" } });

    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(doc).sort(), [field, "penyedia", "save"].sort());
    assert.equal(doc.penyedia, OWNER);
  });
}

for (const [label, routes, Model, path] of [
  ["tour guide", "../routes/tourGuideRoutes", TourGuide, "/tourguides"],
  ["penginapan", "../routes/penginapanRoutes", Penginapan, "/penginapan"],
]) {
  test(`${label} baru tidak bisa dibuat dengan kolom titipan`, async (t) => {
    asSeller(t);
    const create = t.mock.method(Model, "create", async (doc) => doc);
    const call = await serve(t, path, require(routes));

    await call("POST", "/", { token: tokenFor(), body: { ...ATTACK, wilayah: "Iboih", lokasi: "Iboih" } });

    const [saved] = create.mock.calls[0].arguments;
    assert.equal(saved.penyedia, USER.id);
    for (const key of ["_id", "__v", "createdAt", "rating", "jumlah_review", "isAdmin"]) {
      assert.equal(saved[key], undefined, key);
    }
    assert.notEqual(saved.gambar, ATTACK.gambar);
    assert.notEqual(saved.foto, ATTACK.foto);
  });
}

test("mengganti foto tour guide menyimpan ke kolom foto", async (t) => {
  const doc = { penyedia: OWNER, foto: "lama.jpg", async save() {} };
  asSeller(t);
  t.mock.method(TourGuide, "findById", async () => doc);
  t.mock.method(cloudinary.uploader, "upload_stream", (options, done) => {
    const stream = new PassThrough();
    stream.resume();
    stream.on("end", () => done(undefined, { secure_url: "https://x/baru.jpg", public_id: "baru", bytes: 3 }));
    return stream;
  });
  const call = await serve(t, "/tourguides", require("../routes/tourGuideRoutes"));
  const raw =
    '--b\r\nContent-Disposition: form-data; name="foto"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\nabc\r\n--b--\r\n';

  const res = await call("PUT", `/${ID}`, {
    token: tokenFor(),
    headers: { "Content-Type": "multipart/form-data; boundary=b" },
    raw,
  });

  assert.equal(res.status, 200);
  assert.equal(doc.foto, "https://x/baru.jpg");
});

const SECRET_ERROR = "E11000 mongodb+srv://admin:rahasia@cluster0.internal";

test("kegagalan database tidak mengirim detailnya ke pengunjung", async (t) => {
  t.mock.method(console, "error", () => {});
  const broken = () => {
    throw new Error(SECRET_ERROR);
  };
  for (const [routes, Model, path] of [
    ["../routes/rentalRoutes", Rental, "/rental"],
    ["../routes/tourGuideRoutes", TourGuide, "/tourguides"],
    ["../routes/penginapanRoutes", Penginapan, "/penginapan"],
    ["../routes/paketRoutes", require("../models/PaketWisata"), "/paket"],
  ]) {
    t.mock.method(Model, "find", () => ({ populate: async () => broken() }));
    const call = await serve(t, path, require(routes));

    const res = await call("GET", "/");

    assert.equal(res.status, 500, path);
    assert.doesNotMatch(JSON.stringify(res.body), /rahasia|mongodb/, path);
  }
});

test("tidak ada controller yang mengirim isi error mentah", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  for (const folder of ["controllers", "routes"]) {
    for (const file of fs.readdirSync(path.join(__dirname, "..", folder))) {
      const lines = fs.readFileSync(path.join(__dirname, "..", folder, file), "utf8").split("\n");
      const leaks = lines.filter((line) => /\.json\(.*\b(err|error)(\.message)?\s*[,}]/.test(line) && !/err\.status/.test(line));
      assert.deepEqual(leaks, [], file);
    }
  }
});

test("id yang tidak berbentuk benar dijawab 400, bukan 500", async (t) => {
  t.mock.method(Rental, "findById", () => ({
    populate: async () => {
      throw new mongoose.Error.CastError("ObjectId", "abc", "_id");
    },
  }));
  const call = await serve(t, "/rental", require("../routes/rentalRoutes"));

  const res = await call("GET", "/abc");

  assert.equal(res.status, 400);
});

test("dua pendaftaran serentak dengan email sama dijawab dengan jelas", async (t) => {
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async () => {
    throw Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
  });
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  const res = await call("POST", "/register", { body: { name: "A", email: "a@a.test", password: "rahasia123" } });

  assert.equal(res.status, 400);
  assert.equal(res.body.error, "Email sudah terdaftar");
});

test("penangan error umum tidak membocorkan pesan, apa pun mode servernya", async (t) => {
  t.mock.method(console, "error", () => {});
  const { handleError } = require("../utils/errors");
  const router = express.Router();
  router.get("/boom", () => {
    throw new Error(SECRET_ERROR);
  });
  router.post("/echo", (req, res) => res.json({}));
  router.use(handleError);
  const call = await serve(t, "/x", router);

  const res = await call("GET", "/boom");

  assert.equal(res.status, 500);
  assert.doesNotMatch(JSON.stringify(res.body), /rahasia|mongodb/);
});

test("pesanan baru dibatasi per akun", async (t) => {
  fakeSettings(t); // gerbang pemesanan membaca pengaturan
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));
  const book = (id) => call("POST", "/", { token: tokenFor({ id }), body: {} });
  const spammer = "65f000000000000000000099";

  for (let i = 0; i < 20; i += 1) assert.equal((await book(spammer)).status, 400, String(i));

  assert.equal((await book(spammer)).status, 429);
  assert.equal((await book("65f000000000000000000098")).status, 400);
});

test("cek nomor HP tidak bisa dipakai menyisir nomor tanpa batas", async (t) => {
  t.mock.method(User, "findOne", async () => null);
  const call = await serve(t, "/auth", require("../routes/authRoutes"));
  const check = () => call("POST", "/check-phone", { body: { no_hp: "08123" } });

  for (let i = 0; i < 30; i += 1) assert.equal((await check()).status, 200, String(i));

  assert.equal((await check()).status, 429);
});

test("permintaan rusak tidak membuat isinya (bisa berisi kata sandi) masuk log", async (t) => {
  const logged = [];
  for (const level of ["log", "warn", "error"]) {
    t.mock.method(console, level, (...args) => logged.push(require("node:util").inspect(args, { depth: 5 })));
  }
  const { handleError } = require("../utils/errors");
  const router = express.Router();
  router.use(express.text({ type: "*/*" }), (req) => {
    JSON.parse(req.body);
  });
  router.use((err, req, res, next) =>
    handleError(Object.assign(err, { status: 400, type: "entity.parse.failed", body: req.body }), req, res, next)
  );
  const call = await serve(t, "/x", router);

  // text/plain supaya JSON rusaknya sampai ke router uji, bukan berhenti di express.json().
  const res = await call("POST", "/login", {
    headers: { "Content-Type": "text/plain" },
    raw: '{"password":"KataSandiSaya" rusak',
  });

  assert.equal(res.status, 400);
  assert.doesNotMatch(logged.join("\n"), /KataSandiSaya/);
  assert.match(logged.join("\n"), /entity\.parse\.failed/, "tetap ada jejak untuk dilacak");
});

test("pengajuan penjual yang tidak lengkap dijawab 400, bukan 500", async (t) => {
  t.mock.method(console, "error", () => {});
  const VerifikasiSeller = require("../models/VerifikasiSeller");
  const { ajukanVerifikasi } = require("../controllers/verifikasiSellerController");
  t.mock.method(VerifikasiSeller, "findOne", async () => null);
  const reply = () => ({
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
    },
  });

  const withoutFiles = reply();
  await ajukanVerifikasi({ user: { id: USER.id }, body: {} }, withoutFiles);
  assert.equal(withoutFiles.code, 400);

  const withoutName = reply();
  const file = [{ path: "https://x/a.jpg" }];
  await ajukanVerifikasi(
    { user: { id: USER.id }, body: { no_rekening: "1" }, files: { npwp: file, ktp: file, dokumenBisnis: file } },
    withoutName
  );
  assert.equal(withoutName.code, 400);
  assert.match(withoutName.body.error, /nama_rekening/);
});

test("login Google menolak balasan yang tidak dimulai dari peramban ini", async (t) => {
  const passport = require("passport");
  const GoogleStrategy = require("passport-google-oauth20").Strategy;
  passport.use(new GoogleStrategy({ clientID: "uji", clientSecret: "uji", callbackURL: "/cb" }, () => {}));
  const exchanged = t.mock.method(GoogleStrategy.prototype, "authenticate", function (req, options) {
    if (req.query.code) return this.error(new Error("tidak boleh sampai menukar kode"));
    this.redirect(`https://accounts.google.test/auth?state=${options.state}`);
  });
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  const start = await call("GET", "/google");
  assert.equal(start.status, 302);
  const state = new URL(start.location).searchParams.get("state");
  assert.match(state, /^[0-9a-f]{48}$/);
  assert.match(start.cookie, new RegExp(`oauth_state=${state}`));
  assert.match(start.cookie, /HttpOnly/);

  const calls = exchanged.mock.callCount();
  for (const [query, cookie] of [
    ["code=x", `oauth_state=${state}`],
    [`code=x&state=${state}`, ""],
    ["code=x&state=lain", `oauth_state=${state}`],
  ]) {
    const res = await call("GET", `/google/callback?${query}`, { headers: { Cookie: cookie } });
    assert.equal(res.status, 302, query);
    assert.equal(res.location, "/", query);
  }
  assert.equal(exchanged.mock.callCount(), calls);
});

test("kode yang cocok diteruskan ke Google", async () => {
  const { requireState } = require("../utils/oauth-state");
  let passed = false;
  const res = { clearCookie() {}, redirect() {} };

  requireState({ cookies: { oauth_state: "abc" }, query: { state: "abc" } }, res, () => (passed = true));

  assert.equal(passed, true);
});
