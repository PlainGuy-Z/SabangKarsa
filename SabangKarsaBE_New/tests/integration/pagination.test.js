// Pembagian halaman, pencarian, filter, dan hak akses terhadap MongoDB sungguhan.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const { tokenFor, serve } = require("../helpers");

const User = require("../../models/User");
const VerifikasiSeller = require("../../models/VerifikasiSeller");
const Penginapan = require("../../models/Penginapan");
const Rental = require("../../models/Rental");
const TourGuide = require("../../models/TourGuide");
const Booking = require("../../models/Booking");
const BookingRental = require("../../models/BookingRental");
const BookingTourGuide = require("../../models/BookingTourGuide");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const MODELS = [User, VerifikasiSeller, Penginapan, Rental, TourGuide, Booking, BookingRental, BookingTourGuide];

before(async () => {
  if (!URI) return;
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

const newId = () => new mongoose.Types.ObjectId();
const at = (minutes) => new Date(Date.UTC(2027, 0, 1, 0, minutes));

// Menyimpan apa adanya supaya createdAt/updatedAt bisa ditentukan oleh tes.
async function insert(Model, docs) {
  const made = docs.map((doc) => ({ _id: newId(), createdAt: at(0), updatedAt: at(0), ...doc }));
  await Model.collection.insertMany(made);
  return made;
}

const account = (n, extra = {}) => ({
  name: `Akun ${String(n).padStart(2, "0")}`,
  email: `akun${n}@example.test`,
  password: "hash-rahasia",
  role: "buyer",
  createdAt: at(n),
  ...extra,
});

const stay = (penyedia, n, extra = {}) => ({
  nama: `Pondok ${String(n).padStart(2, "0")}`,
  lokasi: "Iboih",
  namaPenyedia: "P",
  tipePeningapan: "homestay",
  hargaPerMalam: 100000 + n,
  jumlahKamarTersedia: 3,
  penyedia,
  no_telepon: "0811",
  email: "pondok@example.test",
  rating: 0,
  createdAt: at(n),
  ...extra,
});

async function admin(t) {
  const [doc] = await insert(User, [account(99, { role: "admin", name: "Atasan", email: "atasan@example.test" })]);
  const call = await serve(t, "/admin", require("../../routes/adminUserRoutes"));
  const token = tokenFor({ role: "admin", id: doc._id.toString() });
  return (path) => call("GET", path, { token });
}

test("admin: user dibagi per halaman, terbaru dulu, tanpa hash kata sandi", { skip }, async (t) => {
  const get = await admin(t);
  await insert(User, Array.from({ length: 24 }, (_, i) => account(i + 1)));

  const first = await get("/users?page=1&limit=10");
  const last = await get("/users?page=3&limit=10");

  assert.equal(first.status, 200);
  assert.equal(first.body.total, 25);
  assert.equal(first.body.totalPages, 3);
  assert.equal(first.body.data.length, 10);
  assert.equal(first.body.data[1].name, "Akun 24");
  assert.equal(last.body.data.length, 5);
  assert.ok(!JSON.stringify(first.body).includes("hash-rahasia"));
  const ids = [first, await get("/users?page=2&limit=10"), last].flatMap((r) => r.body.data.map((u) => u._id));
  assert.equal(new Set(ids).size, 25, "tidak ada yang terulang atau hilang antar halaman");
});

test("admin: pencarian nama atau email dan filter role", { skip }, async (t) => {
  const get = await admin(t);
  await insert(User, [account(1), account(2, { role: "seller" }), account(3, { role: "seller", name: "Budi (Sabang)" })]);

  assert.equal((await get("/users?page=1&role=seller")).body.total, 2);
  assert.deepEqual((await get("/users?page=1&q=(sabang)")).body.data.map((u) => u.name), ["Budi (Sabang)"]);
  assert.equal((await get("/users?page=1&q=AKUN2@")).body.total, 1);
  assert.equal((await get("/users?page=1&role=raja")).body.total, 4, "role tak dikenal diabaikan");
});

test("admin: tanpa page, daftar user tetap berbentuk lama", { skip }, async (t) => {
  const get = await admin(t);
  await insert(User, [account(1)]);

  const res = await get("/users");

  assert.equal(res.body.users.length, 2);
});

const request = (user, status, extra = {}) => ({
  user,
  status,
  ktp: "rahasia/ktp",
  npwp: "rahasia/npwp",
  dokumenBisnis: "rahasia/bisnis",
  no_rekening: "1",
  nama_rekening: "N",
  ...extra,
});

test("admin: daftar verifikasi per status, yang paling lama menunggu dulu", { skip }, async (t) => {
  const get = await admin(t);
  const [a, b, c] = await insert(User, [account(1), account(2), account(3)]);
  await insert(VerifikasiSeller, [
    request(a._id, "pending", { updatedAt: at(30) }),
    request(b._id, "pending", { updatedAt: at(10) }),
    request(c._id, "approved"),
  ]);

  const res = await get("/verifikasi?status=pending&page=1&limit=10");

  assert.equal(res.body.total, 2);
  assert.deepEqual(res.body.data.map((v) => v.user.name), ["Akun 02", "Akun 01"]);
  assert.ok(!JSON.stringify(res.body).includes("rahasia/"), "lokasi dokumen tidak dikirim");
  assert.ok(!JSON.stringify(res.body).includes("hash-rahasia"));
  assert.equal((await get("/verifikasi?status=approved")).body.total, 1);
  assert.equal((await get("/verifikasi?status=apa-saja")).body.total, 2, "status tak dikenal = menunggu");
});

test("admin: pembayaran bermasalah digabung dari tiga jenis pesanan lalu dibagi", { skip }, async (t) => {
  const get = await admin(t);
  const flag = (n, extra) => ({ user: newId(), status_pembayaran: "cancelled", createdAt: at(n), perlu_tinjauan: `alasan ${n}`, ...extra });
  await insert(Booking, [flag(1), flag(4), flag(9, { tinjauan_selesai: at(10) })]);
  await insert(BookingRental, [flag(3), { user: newId(), createdAt: at(8) }]);
  await insert(BookingTourGuide, [flag(2), flag(5)]);

  const first = await get("/pembayaran-bermasalah?page=1&limit=2");
  const third = await get("/pembayaran-bermasalah?page=3&limit=2");

  assert.equal(first.body.total, 5);
  assert.equal(first.body.totalPages, 3);
  assert.deepEqual(first.body.data.map((r) => [r.kind, r.booking.perlu_tinjauan]), [["tourGuide", "alasan 5"], ["penginapan", "alasan 4"]]);
  assert.deepEqual(third.body.data.map((r) => r.booking.perlu_tinjauan), ["alasan 1"]);

  const rentalOnly = await get("/pembayaran-bermasalah?page=1&kind=rental");
  assert.equal(rentalOnly.body.total, 1);
  assert.deepEqual(rentalOnly.body.data.map((r) => r.kind), ["rental"]);
  assert.equal((await get("/pembayaran-bermasalah?page=1&kind=kapal")).body.total, 5, "jenis tak dikenal diabaikan");
  assert.equal((await get("/pembayaran-bermasalah?page=1&kind=toString")).body.total, 5);
});

test("admin: ringkasan menghitung tanpa mengirim isi daftar", { skip }, async (t) => {
  const get = await admin(t);
  const [a, b] = await insert(User, [account(1, { role: "seller" }), account(2)]);
  await insert(VerifikasiSeller, [request(a._id, "approved"), request(b._id, "pending")]);
  await insert(Booking, [{ user: a._id, perlu_tinjauan: "x" }]);

  const res = await get("/summary");

  assert.deepEqual(res.body, { users: 3, sellers: 1, admins: 1, pendingVerifications: 1, flaggedPayments: 1, pendingQris: 0 });
});

test("admin: rute baru tertutup untuk selain admin", { skip }, async (t) => {
  const call = await serve(t, "/admin", require("../../routes/adminUserRoutes"));
  for (const path of ["/users?page=1", "/summary", "/verifikasi", "/pembayaran-bermasalah?page=1"]) {
    assert.equal((await call("GET", path, { token: tokenFor({ role: "seller" }) })).status, 403, path);
    assert.equal((await call("GET", path)).status, 401, path);
  }
});

test("katalog penginapan: 9 per halaman, cari, filter, urut", { skip }, async (t) => {
  const call = await serve(t, "/penginapan", require("../../routes/penginapanRoutes"));
  const owner = newId();
  await insert(Penginapan, [
    ...Array.from({ length: 10 }, (_, i) => stay(owner, i + 1)),
    stay(owner, 11, { nama: "anggrek", tipePeningapan: "guest house", rating: 5 }),
  ]);
  const names = async (query) => (await call("GET", `/?${query}`)).body.data.map((p) => p.nama);

  const first = (await call("GET", "/?page=1&limit=9&sort=name")).body;
  assert.equal(first.total, 11);
  assert.equal(first.totalPages, 2);
  assert.equal(first.data.length, 9);
  assert.equal(first.data[0].nama, "anggrek", "huruf kecil tidak terlempar ke akhir");
  assert.deepEqual(await names("page=1&type=guest%20house"), ["anggrek"]);
  assert.deepEqual(await names("page=1&q=DOK%2003"), ["Pondok 03"]);
  assert.equal((await names("page=1&sort=price-high"))[0], "anggrek");
  assert.equal((await names("page=1&sort=price-low"))[0], "Pondok 01");
  assert.equal((await names("page=1&sort=rating"))[0], "anggrek");
  assert.equal((await names("page=1"))[0], "anggrek", "tanpa sort: terbaru dulu");
});

test("katalog: kontak penjual tetap disembunyikan dari pengunjung", { skip }, async (t) => {
  const call = await serve(t, "/penginapan", require("../../routes/penginapanRoutes"));
  await insert(Penginapan, [stay(newId(), 1)]);

  const guest = await call("GET", "/?page=1");
  const member = await call("GET", "/?page=1", { token: tokenFor() });

  assert.equal(guest.body.data[0].no_telepon, undefined);
  assert.equal(guest.body.data[0].email, undefined);
  assert.equal(guest.body.data[0].kontakDisembunyikan, true);
  assert.equal(member.body.data[0].no_telepon, "0811");
  assert.equal(guest.cacheControl, "private, no-store");
});

test("seller hanya menerima layanan miliknya dengan mine=1", { skip }, async (t) => {
  const call = await serve(t, "/penginapan", require("../../routes/penginapanRoutes"));
  const [me, other] = [newId(), newId()];
  await insert(Penginapan, [stay(me, 1), stay(other, 2), stay(me, 3)]);

  const mine = await call("GET", "/?page=1&mine=1", { token: tokenFor({ role: "seller", id: me.toString() }) });
  const guest = await call("GET", "/?page=1&mine=1");

  assert.equal(mine.body.total, 2);
  assert.ok(mine.body.data.every((p) => p.penyedia === me.toString() || p.penyedia === null || p.penyedia?._id === me.toString()));
  assert.equal(guest.status, 401);
});

test("katalog rental dan tour guide mencari di kolom yang sama seperti sebelumnya", { skip }, async (t) => {
  const rentals = await serve(t, "/rental", require("../../routes/rentalRoutes"));
  const guides = await serve(t, "/tourguides", require("../../routes/tourGuideRoutes"));
  const owner = newId();
  await insert(Rental, [
    { name: "Vario", type: "motor", harga: 80000, namaPenyedia: "Toko Ombak", no_telepon: "0812", penyedia: owner },
    { name: "Avanza", type: "mobil", harga: 300000, namaPenyedia: "Lain", no_telepon: "0813", penyedia: owner },
  ]);
  await insert(TourGuide, [
    { name: "Rina", kataKata: "suka menyelam", wilayah: "Iboih", harga: 200000, no_hp: "0814", penyedia: owner },
    { name: "Dodi", kataKata: "sejarah", wilayah: "Kota", harga: 150000, no_hp: "0815", penyedia: owner },
  ]);

  assert.deepEqual((await rentals("GET", "/?page=1&q=ombak")).body.data.map((r) => r.name), ["Vario"]);
  assert.deepEqual((await rentals("GET", "/?page=1&type=mobil")).body.data.map((r) => r.name), ["Avanza"]);
  assert.equal((await rentals("GET", "/?page=1&type=kapal")).body.total, 2, "jenis tak dikenal diabaikan");
  assert.equal((await rentals("GET", "/?page=1&q=ombak")).body.data[0].no_telepon, undefined);
  assert.deepEqual((await guides("GET", "/?page=1&q=nyelam")).body.data.map((g) => g.name), ["Rina"]);
  assert.deepEqual((await guides("GET", "/?page=1&q=kota")).body.data.map((g) => g.name), ["Dodi"]);
  assert.equal((await guides("GET", "/?page=1&q=nyelam")).body.data[0].no_hp, undefined);
  assert.equal((await rentals("GET", "/")).body.length, 2, "tanpa page tetap berupa larik");
});

const ORDERS = [
  { label: "penginapan", Booking, Item: Penginapan, field: "penginapan", route: "bookingPenginapanRoutes", mine: "/" },
  { label: "rental", Booking: BookingRental, Item: Rental, field: "rental", route: "bookingRentalRoutes", mine: "/me" },
  { label: "tour guide", Booking: BookingTourGuide, Item: TourGuide, field: "tourGuide", route: "bookingTourGuideRoutes", mine: "/me" },
];

for (const kind of ORDERS) {
  test(`pesanan ${kind.label}: pembeli dan seller hanya melihat miliknya, per halaman`, { skip }, async (t) => {
    const call = await serve(t, "/booking", require(`../../routes/${kind.route}`));
    const [buyer, otherBuyer, seller, otherSeller] = [newId(), newId(), newId(), newId()];
    const [mineItem, otherItem] = await insert(kind.Item, [{ penyedia: seller }, { penyedia: otherSeller }]);
    const order = (user, item, n) => ({ user, [kind.field]: item._id, createdAt: at(n), status_pembayaran: "paid" });
    await insert(kind.Booking, [
      ...Array.from({ length: 12 }, (_, i) => order(buyer, mineItem, i)),
      order(otherBuyer, otherItem, 50),
    ]);
    const asBuyer = { token: tokenFor({ id: buyer.toString() }) };
    const asSeller = { token: tokenFor({ role: "seller", id: seller.toString() }) };

    const bought = await call("GET", `${kind.mine}?page=2&limit=10`, asBuyer);
    const sold = await call("GET", "/seller?page=1&limit=10", asSeller);

    assert.equal(bought.body.total, 12);
    assert.equal(bought.body.data.length, 2);
    assert.equal(sold.body.total, 12, "pesanan milik seller lain tidak ikut");
    assert.equal(sold.body.data.length, 10);
    assert.ok(sold.body.data.every((b) => b[kind.field]._id === mineItem._id.toString()));
    assert.ok(new Date(sold.body.data[0].createdAt) > new Date(sold.body.data[9].createdAt));
    assert.equal((await call("GET", kind.mine, asBuyer)).body.length, 12, "tanpa page tetap berupa larik");

    await kind.Booking.collection.updateMany({ createdAt: at(3) }, { $set: { status_pembayaran: "pending" } });
    assert.equal((await call("GET", `${kind.mine}?page=1&status=pending`, asBuyer)).body.total, 1);
    assert.equal((await call("GET", `/seller?page=1&status=paid`, asSeller)).body.total, 11);
    assert.equal((await call("GET", `${kind.mine}?page=1&status=lunas`, asBuyer)).body.total, 12, "status tak dikenal diabaikan");
    const legacy = (await call("GET", "/seller", asSeller)).body;
    assert.equal(legacy.count, 12);
    assert.equal(legacy.data.length, 12);
  });
}
