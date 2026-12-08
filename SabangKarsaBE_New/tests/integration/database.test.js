// Perilaku yang hanya bisa dibuktikan dengan MongoDB sungguhan: balapan, indeks, dan filter.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { tokenFor, serve, fakeIpaymu } = require("../helpers");

const User = require("../../models/User");
const Rental = require("../../models/Rental");
const Penginapan = require("../../models/Penginapan");
const Booking = require("../../models/Booking");
const BookingRental = require("../../models/BookingRental");
const BookingTourGuide = require("../../models/BookingTourGuide");
const Lock = require("../../models/Lock");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const MODELS = [User, Rental, Penginapan, Booking, BookingRental, BookingTourGuide, Lock];

before(async () => {
  if (!URI) return;
  // Nama database acak dan dibuang setelahnya, supaya data lain tidak tersentuh.
  await mongoose.connect(URI, { dbName: `sabang_uji_${crypto.randomUUID().slice(0, 8)}` });
  await Promise.all(MODELS.map((Model) => Model.init()));
});

after(async () => {
  if (!URI) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  if (URI) await Promise.all(MODELS.map((Model) => Model.deleteMany({})));
});

const newId = () => new mongoose.Types.ObjectId().toString();
const tally = (results) => results.reduce((all, r) => ({ ...all, [r.status]: (all[r.status] || 0) + 1 }), {});

const rental = () =>
  Rental.create({ name: "Motor", type: "motor", harga: 100000, penyedia: newId(), namaPenyedia: "P", no_telepon: "08" });

const penginapan = (rooms) =>
  Penginapan.create({
    nama: "Pondok",
    lokasi: "Iboih",
    namaPenyedia: "P",
    tipePeningapan: "homestay",
    hargaPerMalam: 250000,
    penyedia: newId(),
    jumlahKamarTersedia: rooms,
  });

const DATES = { tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04" };

// Setiap sesi pembayaran tiruan punya ID sendiri.
function fakePayments(t) {
  let count = 0;
  return fakeIpaymu(t, () => {
    count += 1;
    return { payload: { Status: 200, Data: { SessionID: `S-${count}`, Url: `https://sandbox.ipaymu.com/payment/S-${count}` } } };
  });
}

// Jeda setelah membaca memastikan permintaan benar-benar saling mendahului.
// Tanpa jeda, database lokal terlalu cepat dan tes lolos walau kuncinya dibuang.
function slowRead(t, Model) {
  const find = Model.find;
  t.mock.method(Model, "find", async function (...args) {
    const seen = await find.apply(Model, args);
    await new Promise((resolve) => setTimeout(resolve, 100));
    return seen;
  });
}

async function rentalApi(t) {
  const call = await serve(t, "/booking", require("../../routes/bookingRentalRoutes"));
  return (userId, item) =>
    call("POST", "/", { token: tokenFor({ id: userId }), body: { rental: String(item._id), ...DATES } });
}

test("10 pembeli berebut satu motor di tanggal sama: hanya satu yang dapat", { skip }, async (t) => {
  fakePayments(t);
  const item = await rental();
  const book = await rentalApi(t);
  slowRead(t, BookingRental);

  const results = await Promise.all(Array.from({ length: 10 }, () => book(newId(), item)));

  assert.equal(tally(results)[201], 1, JSON.stringify(tally(results)));
  assert.equal(await BookingRental.countDocuments(), 1);
  assert.equal(await Lock.countDocuments(), 0, "kunci tidak boleh tertinggal");
});

test("penginapan 3 kamar tidak terjual lebih walau diserbu 10 orang", { skip }, async (t) => {
  fakePayments(t);
  const place = await penginapan(3);
  const call = await serve(t, "/booking", require("../../routes/bookingPenginapanRoutes"));
  slowRead(t, Booking);

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      call("POST", "/", {
        token: tokenFor({ id: newId() }),
        body: { penginapan: String(place._id), check_in_date: "2027-03-01", check_out_date: "2027-03-03", jumlah_kamar: 1 },
      })
    )
  );

  assert.equal(tally(results)[201], 3, JSON.stringify(tally(results)));
  assert.equal(await Booking.countDocuments(), 3);
});

test("satu akun yang menembak 8 pesanan sekaligus tetap mentok di 3", { skip }, async (t) => {
  fakePayments(t);
  const items = await Promise.all(Array.from({ length: 8 }, rental));
  const book = await rentalApi(t);
  const user = newId();

  const results = await Promise.all(items.map((item) => book(user, item)));

  assert.equal(tally(results)[201], 3, JSON.stringify(tally(results)));
  assert.equal(await BookingRental.countDocuments({ user }), 3);
});

test("memesan ulang setiap kali kedaluwarsa mentok setelah enam kali", { skip }, async (t) => {
  fakePayments(t);
  const items = await Promise.all(Array.from({ length: 7 }, rental));
  const book = await rentalApi(t);
  const user = newId();
  const lewatBatas = () =>
    BookingRental.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });

  for (let i = 0; i < 6; i += 1) {
    assert.equal((await book(user, items[i])).status, 201, `pesanan ke-${i + 1}`);
    await lewatBatas();
  }
  const ketujuh = await book(user, items[6]);

  assert.equal(ketujuh.status, 429);
  assert.match(ketujuh.body.error, /tidak dibayar/);
  assert.equal((await book(newId(), items[6])).status, 201, "akun lain tidak ikut terhalang");
});

test("batas per IP: akun-akun baru dari satu jaringan mentok bersama", { skip }, async (t) => {
  process.env.MAX_PENDING_PER_IP = "2";
  t.after(() => delete process.env.MAX_PENDING_PER_IP);
  fakePayments(t);
  const items = await Promise.all(Array.from({ length: 5 }, rental));
  const book = await rentalApi(t);

  const results = await Promise.all(items.map((item) => book(newId(), item)));

  assert.equal(tally(results)[201], 2, JSON.stringify(tally(results)));
  assert.equal(await BookingRental.countDocuments({ ip_tag: { $exists: true } }), 2);
  assert.equal((await BookingRental.findOne()).ip_tag, undefined, "tidak ikut dibaca");
  assert.equal(await Lock.countDocuments(), 0);
});

test("pesanan yang lewat batas bayar melepas tanggalnya", { skip }, async (t) => {
  fakePayments(t);
  const item = await rental();
  const book = await rentalApi(t);
  assert.equal((await book(newId(), item)).status, 201);
  assert.equal((await book(newId(), item)).status, 400);

  // createdAt diundur 3 jam langsung di koleksi.
  await BookingRental.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 3 * 3600 * 1000) } });

  assert.equal((await book(newId(), item)).status, 201);
});

const paidStay = (user, place, overrides = {}) =>
  Booking.create({
    user,
    penginapan: place._id,
    check_in_date: new Date("2025-01-01"),
    check_out_date: new Date("2025-01-02"),
    jumlah_kamar: 1,
    total_harga: 250000,
    status_pembayaran: "paid",
    ...overrides,
  });

async function ratingApi(t, place) {
  const call = await serve(t, "/penginapan", require("../../routes/penginapanRoutes"));
  return (userId, rating) =>
    call("PUT", `/${place._id}`, { token: tokenFor({ id: userId }), body: { add_review: { rating } } });
}

test("rating: serbuan satu akun dihitung sekali, rata-rata tetap benar", { skip }, async (t) => {
  const place = await penginapan(3);
  // Data lama tidak punya kolom rating sama sekali.
  await Penginapan.collection.updateOne({ _id: place._id }, { $unset: { rating: 1, jumlah_review: 1, reviewers: 1 } });
  const [a, b, c] = [newId(), newId(), newId()];
  await Promise.all([a, b, c].map((user) => paidStay(user, place)));
  const rate = await ratingApi(t, place);

  const spam = await Promise.all(Array.from({ length: 10 }, () => rate(a, 5)));
  assert.deepEqual(tally(spam), { 200: 1, 409: 9 });
  await Promise.all([rate(b, 4), rate(c, 3)]);

  const saved = await Penginapan.findById(place._id).select("+reviewers");
  assert.equal(saved.jumlah_review, 3);
  assert.equal(saved.rating, 4);
  assert.equal(saved.reviewers.length, 3);
});

test("rating: tanpa pesanan lunas, belum check-in, atau di penginapan lain ditolak", { skip }, async (t) => {
  const place = await penginapan(3);
  const other = await penginapan(3);
  const [stranger, unpaid, future, elsewhere] = [newId(), newId(), newId(), newId()];
  await paidStay(unpaid, place, { status_pembayaran: "pending" });
  await paidStay(future, place, { check_in_date: new Date("2027-05-01"), check_out_date: new Date("2027-05-02") });
  await paidStay(elsewhere, other);
  const rate = await ratingApi(t, place);

  for (const user of [stranger, unpaid, future, elsewhere]) {
    assert.equal((await rate(user, 5)).status, 403);
  }
  assert.equal((await Penginapan.findById(place._id)).jumlah_review, 0);
});

// ---- Pembayaran ----

// Notifikasi bertanda tangan sah; status sebenarnya diatur lewat `transactions`.
async function paymentApi(t, transactions) {
  fakeIpaymu(t, (url) => {
    if (url.endsWith("/history")) {
      const Results = Object.entries(transactions).map(([id, tx]) => ({ TransactionId: Number(id), ...tx }));
      return { payload: { Status: 200, Data: { Transaction: Results, Pagination: { total_pages: 1 } } } };
    }
    return { payload: { Status: 200, Data: { Fee: 5000, ...transactions["1"], ...transactions["2"] } } };
  });
  const call = await serve(t, "/payments", require("../../routes/paymentRoutes"));
  return (booking, prefix = "RNT") => {
    const body = { reference_id: `${prefix}-${booking._id}`, status_code: 1, trx_id: 1 };
    const canonical = JSON.stringify({ additional_info: [], ...body });
    const signature = crypto.createHmac("sha256", process.env.IPAYMU_VA).update(canonical).digest("hex");
    return call("POST", "/ipaymu/notify", { headers: { "X-Signature": signature }, body });
  };
}

const rentalBooking = (item, overrides = {}) =>
  BookingRental.create({
    user: newId(),
    rental: item._id,
    tanggalMulai: new Date("2027-03-01"),
    tanggalSelesai: new Date("2027-03-04"),
    totalHarga: 300000,
    payment_id: "S-1",
    ...overrides,
  });

const paidTx = (booking, extra = {}) => ({ ReferenceId: `RNT-${booking._id}`, Status: 1, Amount: 300000, ...extra });

test("10 notifikasi ganda sekaligus: lunas sekali, tanpa catatan", { skip }, async (t) => {
  const booking = await rentalBooking(await rental());
  const notify = await paymentApi(t, { 1: paidTx(booking) });

  const results = await Promise.all(Array.from({ length: 10 }, () => notify(booking)));

  assert.deepEqual(tally(results), { 200: 10 });
  const saved = await BookingRental.findById(booking._id);
  assert.equal(saved.status_pembayaran, "paid");
  assert.equal(saved.perlu_tinjauan, undefined);
});

test("pembayaran telat untuk tanggal yang sudah lunas orang lain dicatat", { skip }, async (t) => {
  t.mock.method(console, "warn", () => {});
  const item = await rental();
  await rentalBooking(item, { status_pembayaran: "paid" });
  const late = await rentalBooking(item);
  const notify = await paymentApi(t, { 1: paidTx(late) });

  await notify(late);

  const saved = await BookingRental.findById(late._id);
  assert.equal(saved.status_pembayaran, "paid");
  assert.match(saved.perlu_tinjauan, /bentrok/);
});

test("tanggal yang tidak bersinggungan tidak dianggap bentrok", { skip }, async (t) => {
  const item = await rental();
  await rentalBooking(item, {
    status_pembayaran: "paid",
    tanggalMulai: new Date("2027-03-04"),
    tanggalSelesai: new Date("2027-03-06"),
  });
  const booking = await rentalBooking(item);
  const notify = await paymentApi(t, { 1: paidTx(booking) });

  await notify(booking);

  assert.equal((await BookingRental.findById(booking._id)).perlu_tinjauan, undefined);
});

test("dibatalkan pembeli lalu tetap dibayar: tetap batal dan masuk daftar admin", { skip }, async (t) => {
  t.mock.method(console, "warn", () => {});
  const place = await penginapan(3);
  const user = await User.create({ name: "Pembeli", email: "p@a.test", password: "hash", role: "buyer" });
  const booking = await paidStay(user._id, place, {
    status_pembayaran: "pending",
    check_in_date: new Date("2027-03-01"),
    check_out_date: new Date("2027-03-02"),
  });
  const orders = await serve(t, "/booking", require("../../routes/bookingPenginapanRoutes"));
  const cancelled = await orders("DELETE", `/${booking._id}`, { token: tokenFor({ id: String(user._id) }) });
  assert.equal(cancelled.status, 200);

  const notify = await paymentApi(t, { 1: { ReferenceId: `PNG-${booking._id}`, Status: 1, Amount: 250000 } });
  await notify(booking, "PNG");

  const saved = await Booking.findById(booking._id);
  assert.equal(saved.status_pembayaran, "cancelled");
  assert.match(saved.perlu_tinjauan, /dibatalkan/);

  const admin = await serve(t, "/admin", require("../../routes/adminUserRoutes"));
  const boss = await User.create({ name: "Admin", email: "a@a.test", password: "hash", role: "admin" });
  const token = tokenFor({ id: String(boss._id), role: "admin" });
  const list = await admin("GET", "/pembayaran-bermasalah", { token });
  assert.equal(list.body.penginapan.length, 1);
  assert.equal(list.body.penginapan[0].user.email, "p@a.test");
  assert.doesNotMatch(JSON.stringify(list.body), /hash|password/);

  assert.ok(list.body.penginapan[0].penginapan.nama, "nama layanan ikut");

  // Ditutup admin: hilang dari daftar, dan notifikasi yang berulang tidak memunculkannya lagi.
  const closed = await admin("PUT", `/pembayaran-bermasalah/penginapan/${booking._id}/selesai`, {
    token,
    body: { alasan: saved.perlu_tinjauan },
  });
  assert.equal(closed.status, 200);
  await notify(booking, "PNG");
  assert.equal((await admin("GET", "/pembayaran-bermasalah", { token })).body.penginapan.length, 0);
  assert.equal((await Booking.findById(booking._id)).status_pembayaran, "cancelled");

  // Dicabut: token lama yang sama langsung tidak berlaku.
  await User.updateOne({ _id: boss._id }, { role: "buyer" });
  assert.equal((await admin("GET", "/pembayaran-bermasalah", { token })).status, 403);
});

test("nominal kurang: tetap pending dan angkanya tersimpan", { skip }, async (t) => {
  t.mock.method(console, "warn", () => {});
  const booking = await rentalBooking(await rental());
  const notify = await paymentApi(t, { 1: paidTx(booking, { Amount: 1000 }) });

  await notify(booking);

  const saved = await BookingRental.findById(booking._id);
  assert.equal(saved.status_pembayaran, "pending");
  assert.match(saved.perlu_tinjauan, /1000.*5000.*300000/);
});

test("notifikasi hilang: cek ulang melunasi lewat riwayat", { skip }, async (t) => {
  const { reconcilePayments } = require("../../utils/reconcile");
  const booking = await rentalBooking(await rental());
  await paymentApi(t, { 1: paidTx(booking) });

  await reconcilePayments();

  assert.equal((await BookingRental.findById(booking._id)).status_pembayaran, "paid");
});

// ---- Akun dan injeksi ----

test("indeks yang diandalkan benar-benar ada di database", { skip }, async () => {
  const locks = await Lock.collection.indexes();
  assert.ok(locks.some((index) => index.expireAfterSeconds === 60), "kunci basi harus terhapus sendiri");
  const users = await User.collection.indexes();
  assert.ok(users.some((index) => index.key.email && index.unique), "email harus unik");
});

test("pendaftaran serentak dengan email sama hanya membuat satu akun", { skip }, async (t) => {
  const call = await serve(t, "/auth", require("../../routes/authRoutes"));

  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      call("POST", "/register", { body: { name: "A", email: "sama@a.test", password: "rahasia123", role: "admin" } })
    )
  );

  assert.deepEqual(tally(results), { 201: 1, 400: 7 });
  assert.equal(await User.countDocuments(), 1);
  assert.equal((await User.findOne()).role, "buyer");
});

test("operator database yang diselipkan tidak menembus apa pun", { skip }, async (t) => {
  t.mock.method(console, "error", () => {});
  await User.create({
    name: "Korban",
    email: "korban@a.test",
    password: await bcrypt.hash("rahasia123", 4),
    role: "admin",
    no_hp: "08999",
  });
  const auth = await serve(t, "/auth", require("../../routes/authRoutes"));
  const book = await serve(t, "/booking", require("../../routes/bookingRentalRoutes"));
  const item = await rental();

  const attempts = [
    await auth("POST", "/login", { body: { email: { $ne: null }, password: "rahasia123" } }),
    await auth("POST", "/login", { body: { email: "korban@a.test", password: { $ne: null } } }),
    await auth("POST", "/check-phone", { body: { no_hp: { $regex: "." } } }),
    await auth("POST", "/register", { body: { name: "x", email: { $gt: "" }, password: "rahasia123" } }),
    await book("POST", "/", { token: tokenFor(), body: { rental: { $ne: null }, ...DATES } }),
    await book("POST", "/", { token: tokenFor(), body: { rental: String(item._id), tanggalMulai: { $gt: "" }, tanggalSelesai: "2027-03-04" } }),
  ];

  assert.deepEqual(attempts.map((r) => r.status), [400, 400, 400, 400, 400, 400]);
  assert.equal(await BookingRental.countDocuments(), 0);
  assert.equal(await User.countDocuments(), 1);
});

test("penjual tidak bisa memindahkan kepemilikan atau menyimpan nilai aneh", { skip }, async (t) => {
  t.mock.method(console, "error", () => {});
  const seller = await User.create({ name: "S", email: "s@a.test", password: "hash", role: "seller" });
  const item = await Rental.create({
    name: "Motor",
    type: "motor",
    harga: 100000,
    penyedia: seller._id,
    namaPenyedia: "S",
    no_telepon: "08",
  });
  const call = await serve(t, "/rental", require("../../routes/rentalRoutes"));
  const update = (body) => call("PUT", `/${item._id}`, { token: tokenFor({ id: String(seller._id) }), body });

  assert.equal((await update({ penyedia: newId(), _id: newId(), createdAt: "2001-01-01", name: "Vespa" })).status, 200);
  assert.equal((await update({ harga: { $gt: 0 } })).status, 400);
  assert.equal((await update({ type: "pesawat" })).status, 400);

  const saved = await Rental.findById(item._id);
  assert.equal(saved.name, "Vespa");
  assert.equal(saved.harga, 100000);
  assert.equal(String(saved.penyedia), String(seller._id));
  assert.equal(saved.createdAt.getTime(), item.createdAt.getTime());
});
