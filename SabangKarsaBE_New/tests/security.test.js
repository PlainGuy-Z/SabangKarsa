// Setiap tes di sini mencoba satu serangan terhadap backend.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeAccount, fakeSettings } = require("./helpers");

const User = require("../models/User");
const Booking = require("../models/Booking");
const Penginapan = require("../models/Penginapan");
const PaketWisata = require("../models/PaketWisata");
const BookingPaket = require("../models/BookingPaket");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");

const ID = "65f0000000000000000000bb";
const OTHER = "65f0000000000000000000ff";
const quiet = (t) => t.mock.method(console, "error", () => {});

// ---- Akun ----

test("login menolak operator database sebagai email", async (t) => {
  const find = t.mock.method(User, "findOne", async () => null);
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  for (const body of [{ email: { $ne: null }, password: "rahasia123" }, { email: "a@b.test", password: ["x"] }]) {
    const res = await call("POST", "/login", { body });
    assert.equal(res.status, 400);
  }
  assert.equal(find.mock.callCount(), 0);
});

test("login tidak membocorkan apakah email terdaftar", async (t) => {
  const bcrypt = require("bcryptjs");
  const password = await bcrypt.hash("benar-sekali", 4);
  let registered = false;
  t.mock.method(User, "findOne", async () => (registered ? { password } : null));
  const call = await serve(t, "/auth", require("../routes/authRoutes"));
  const body = { email: "a@b.test", password: "salah-sekali" };

  const unknown = await call("POST", "/login", { body });
  registered = true;
  const wrong = await call("POST", "/login", { body });

  assert.deepEqual(unknown, wrong);
});

test("daftar dan cek nomor menolak masukan yang bukan teks", async (t) => {
  const find = t.mock.method(User, "findOne", async () => null);
  const create = t.mock.method(User, "create", async () => ({}));
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  const register = await call("POST", "/register", {
    body: { name: "x", email: { $gt: "" }, password: "rahasia123", role: "buyer" },
  });
  const phone = await call("POST", "/check-phone", { body: { no_hp: { $ne: null } } });

  assert.equal(register.status, 400);
  assert.equal(phone.status, 400);
  assert.equal(find.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});

test("data pengguna tidak pernah dikirim bersama hash kata sandi", () => {
  const user = new User({ name: "x", email: "x@example.test", password: "HASH", role: "buyer" });

  assert.doesNotMatch(JSON.stringify(user), /HASH|password/);
  assert.equal(user.password, "HASH"); // tetap tersedia untuk login di server
});

test("cek sesi tidak mengembalikan token ke JavaScript", async (t) => {
  const call = await serve(t, "/token", require("../routes/tokenRoutes"));

  const res = await call("GET", "/", { token: tokenFor() });

  assert.deepEqual(res.body, { active: true });
});

// ---- Pesanan ----

const bookingOf = (owner, seller, status = "pending") => {
  const booking = {
    user: { toString: () => owner },
    penginapan: { penyedia: { toString: () => seller } },
    status_pembayaran: status,
    deleted: 0,
    async deleteOne() {
      this.deleted += 1;
    },
    toJSON: () => ({ _id: ID }),
  };
  return booking;
};

const query = (value) => ({ populate: async () => value });

test("detail pesanan orang lain tidak bisa dibaca", async (t) => {
  t.mock.method(Booking, "findById", () => query(bookingOf(OTHER, OTHER)));
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  const res = await call("GET", `/${ID}`, { token: tokenFor() });

  assert.equal(res.status, 403);
});

test("detail pesanan bisa dibaca pemesan, pemilik penginapan, dan admin", async (t) => {
  let booking;
  fakeAccount(t, "admin");
  t.mock.method(Booking, "findById", () => query(booking));
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  for (const [owner, seller, role] of [[USER.id, OTHER, "buyer"], [OTHER, USER.id, "seller"], [OTHER, OTHER, "admin"]]) {
    booking = bookingOf(owner, seller);
    const res = await call("GET", `/${ID}`, { token: tokenFor({ role }) });
    assert.equal(res.status, 200, role);
  }
});

test("pembeli tidak bisa menghapus pesanan yang sudah lunas", async (t) => {
  const booking = bookingOf(USER.id, OTHER, "paid");
  t.mock.method(Booking, "findById", async () => booking);
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  const res = await call("DELETE", `/${ID}`, { token: tokenFor() });

  assert.equal(res.status, 403);
  assert.equal(booking.deleted, 0);
});

test("harga pesanan paket dihitung server, bukan dari pembeli", async (t) => {
  fakeSettings(t); // gerbang pemesanan membaca pengaturan
  t.mock.method(PaketWisata, "findById", async () => ({ nama: "Snorkeling", hargaPerOrang: 150000, penyedia: OTHER }));
  const create = t.mock.method(BookingPaket, "create", async (doc) => doc);
  const call = await serve(t, "/booking", require("../routes/bookingPaketRoutes"));

  const res = await call("POST", "/", {
    token: tokenFor(),
    body: { paket: ID, tanggal: "2027-03-01", jumlahOrang: 3, totalHarga: 1, penyedia: USER.id, status: "dibayar" },
  });

  assert.equal(res.status, 201);
  const [doc] = create.mock.calls[0].arguments;
  assert.equal(doc.totalHarga, 450000);
  assert.equal(doc.penyedia, OTHER);
  assert.equal(doc.paket, "Snorkeling");
  assert.equal(doc.status, undefined);
});

// ---- Layanan milik penjual ----

const penginapanDoc = () => ({
  penyedia: { toString: () => OTHER },
  rating: 4,
  jumlah_review: 1,
  gambar: "asli.jpg",
  saved: 0,
  async save() {
    this.saved += 1;
  },
});

test("rating di luar 1 sampai 5 ditolak", async (t) => {
  const doc = penginapanDoc();
  t.mock.method(Penginapan, "findById", async () => doc);
  const call = await serve(t, "/penginapan", require("../routes/penginapanRoutes"));

  for (const rating of [100, 0, -5, "5", 2.5, null]) {
    const res = await call("PUT", `/${ID}`, { token: tokenFor(), body: { add_review: { rating } } });
    assert.equal(res.status, 400, String(rating));
  }
  assert.equal(doc.saved, 0);
  assert.equal(doc.rating, 4);
});

// Pemberi rating dianggap punya pesanan lunas, kecuali tesnya mengatakan lain.
const fakeStay = (t, stayed = true) =>
  t.mock.method(require("../models/Booking"), "exists", async () => (stayed ? { _id: "1" } : null));

const fakeRatingUpdate = (t, matchedCount = 1) => {
  fakeStay(t);
  return t.mock.method(Penginapan, "updateOne", async () => ({ matchedCount }));
};

test("hanya tamu yang sudah membayar dan sudah check-in bisa memberi rating", async (t) => {
  t.mock.method(Penginapan, "findById", async () => ({ ...penginapanDoc(), _id: ID }));
  const update = t.mock.method(Penginapan, "updateOne", async () => ({ matchedCount: 1 }));
  const stay = fakeStay(t, false);
  const call = await serve(t, "/penginapan", require("../routes/penginapanRoutes"));
  const before = Date.now();

  const res = await call("PUT", `/${ID}`, { token: tokenFor(), body: { add_review: { rating: 5 } } });

  assert.equal(res.status, 403);
  assert.equal(update.mock.callCount(), 0);
  const [filter] = stay.mock.calls[0].arguments;
  assert.equal(filter.user, USER.id);
  assert.equal(String(filter.penginapan), ID);
  assert.equal(filter.status_pembayaran, "paid");
  assert.ok(filter.check_in_date.$lte.getTime() >= before && filter.check_in_date.$lte.getTime() <= Date.now());
});

test("rating sah dicatat sekali per akun lewat satu update", async (t) => {
  const doc = penginapanDoc();
  t.mock.method(Penginapan, "findById", async () => doc);
  const update = fakeRatingUpdate(t);
  const call = await serve(t, "/penginapan", require("../routes/penginapanRoutes"));

  const res = await call("PUT", `/${ID}`, { token: tokenFor(), body: { add_review: { rating: 2 }, nama: "Diretas" } });

  assert.equal(res.status, 200);
  const [filter, pipeline] = update.mock.calls[0].arguments;
  assert.equal(String(filter.reviewers.$ne), USER.id);
  assert.deepEqual(Object.keys(pipeline[0].$set).sort(), ["jumlah_review", "rating", "reviewers"]);
  assert.equal(doc.nama, undefined);
  assert.equal(doc.saved, 0);
});

test("rating kedua dari akun yang sama ditolak", async (t) => {
  t.mock.method(Penginapan, "findById", async () => penginapanDoc());
  fakeRatingUpdate(t, 0);
  const call = await serve(t, "/penginapan", require("../routes/penginapanRoutes"));

  const res = await call("PUT", `/${ID}`, { token: tokenFor(), body: { add_review: { rating: 5 } } });

  assert.equal(res.status, 409);
});

test("pemilik tidak bisa mengisi atau menghapus daftar penilai", async (t) => {
  const doc = { ...penginapanDoc(), penyedia: { toString: () => USER.id }, reviewers: ["asli"] };
  t.mock.method(Penginapan, "findById", async () => doc);
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: "seller" }) }));
  const call = await serve(t, "/penginapan", require("../routes/penginapanRoutes"));

  await call("PUT", `/${ID}`, { token: tokenFor(), body: { reviewers: [], rating: 5, jumlah_review: 999 } });

  assert.deepEqual(doc.reviewers, ["asli"]);
  assert.equal(doc.rating, 4);
  assert.equal(doc.jumlah_review, 1);
});

test("penilai tidak bisa mengganti foto penginapan milik orang lain", async (t) => {
  const { updatePenginapan } = require("../controllers/penginapanController");
  const doc = penginapanDoc();
  t.mock.method(Penginapan, "findById", async () => doc);
  fakeRatingUpdate(t);
  const res = { status() { return this; }, json() {} };

  await updatePenginapan(
    { params: { id: ID }, user: USER, body: { add_review: { rating: 5 } }, file: { path: "jahat.jpg" } },
    res
  );

  assert.equal(doc.gambar, "asli.jpg");
});

test("akun pembeli tidak bisa mengunggah file lewat ubah layanan", async (t) => {
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: "buyer" }) }));

  for (const routes of ["rentalRoutes", "penginapanRoutes", "tourGuideRoutes", "paketRoutes"]) {
    const call = await serve(t, "/item", require(`../routes/${routes}`));
    const res = await call("PUT", `/${ID}`, {
      token: tokenFor(),
      headers: { "Content-Type": "multipart/form-data; boundary=x" },
      raw: "--x--\r\n",
    });
    assert.equal(res.status, 403, routes);
  }
});

test("akun pembeli tidak bisa membuat layanan", async (t) => {
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: "buyer" }) }));
  const creates = [Rental, Penginapan, TourGuide, PaketWisata].map((Model) =>
    t.mock.method(Model, "create", async () => ({}))
  );

  for (const routes of ["rentalRoutes", "penginapanRoutes", "tourGuideRoutes", "paketRoutes"]) {
    const call = await serve(t, "/item", require(`../routes/${routes}`));
    // Token lama masih bertuliskan seller; yang dipakai adalah role di database.
    const res = await call("POST", "/", { token: tokenFor({ role: "seller" }), body: { name: "palsu" } });
    assert.equal(res.status, 403, routes);
  }
  assert.ok(creates.every((create) => create.mock.callCount() === 0));
});

test("penjual yang baru disetujui bisa membuat layanan walau tokennya masih pembeli", async (t) => {
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: "seller" }) }));
  const create = t.mock.method(PaketWisata, "create", async (doc) => doc);
  const call = await serve(t, "/item", require("../routes/paketRoutes"));

  const res = await call("POST", "/", { token: tokenFor({ role: "buyer" }), body: { nama: "Snorkeling" } });

  assert.equal(res.status, 201);
  assert.equal(create.mock.callCount(), 1);
});

// ---- Server ----

test("cookie sesi tidak ikut terkirim pada permintaan dari situs lain", async (t) => {
  const bcrypt = require("bcryptjs");
  const password = await bcrypt.hash("benar-sekali", 4);
  t.mock.method(User, "findOne", async () => ({ _id: USER.id, role: "buyer", name: "x", password }));
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  const res = await call("POST", "/login", { body: { email: "a@b.test", password: "benar-sekali" } });

  assert.equal(res.status, 200);
  assert.match(res.cookie, /HttpOnly/);
  assert.match(res.cookie, /Secure/);
  assert.match(res.cookie, /SameSite=Lax/);
});

test("chatbot dibatasi per akun agar biaya tidak bisa dikuras", async (t) => {
  const call = await serve(t, "/chat", require("../routes/chatbotRoutes"));
  const send = (id) => call("POST", "/", { token: tokenFor({ id }), body: { message: "halo" } });
  const key = process.env.GROK_API_KEY;
  delete process.env.GROK_API_KEY;
  t.after(() => key && (process.env.GROK_API_KEY = key));

  for (let i = 0; i < 20; i += 1) assert.equal((await send(USER.id)).status, 503);
  assert.equal((await send(USER.id)).status, 429);
  assert.equal((await send(OTHER)).status, 503);
});

test("origin asing tidak diizinkan CORS walau NODE_ENV belum diisi", () => {
  const { isAllowedOrigin } = require("../middleware/security");

  assert.equal(isAllowedOrigin("https://jahat.example"), false);
  assert.equal(isAllowedOrigin("https://www.sabangkarsa.com"), true);
  assert.equal(isAllowedOrigin("http://localhost:5173"), true);
});

test("unggahan foto paket dibatasi ukuran dan jenisnya", () => {
  const upload = require("../middleware/uploadPaket");

  assert.equal(upload.limits?.fileSize, 5 * 1024 * 1024);
  let accepted;
  upload.fileFilter({}, { mimetype: "text/html" }, (err, ok) => (accepted = ok));
  assert.equal(accepted, false);
});

test("ping tidak membocorkan detail kesalahan", async (t) => {
  quiet(t);
  const cloudinary = require("cloudinary").v2;
  t.mock.method(cloudinary.api, "ping", async () => {
    throw new Error("detail-rahasia");
  });
  const call = await serve(t, "/api", require("../routes/utilsRoutes"));

  const res = await call("GET", "/ping-cloudinary");

  assert.equal(res.status, 500);
  assert.doesNotMatch(JSON.stringify(res.body), /detail-rahasia/);
});
