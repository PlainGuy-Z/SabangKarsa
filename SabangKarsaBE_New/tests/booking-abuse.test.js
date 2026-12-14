// Menahan tanggal tanpa membayar: dibatasi per akun, dan per alamat IP bila dinyalakan.
const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { tokenFor, serve, fakeIpaymu, paymentPage, fakeLocks } = require("./helpers");

const Rental = require("../models/Rental");
const BookingRental = require("../models/BookingRental");

const ITEM = "65f0000000000000000000aa";
const BODY = { rental: ITEM, tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04" };
const MODELS = ["Booking", "BookingRental", "BookingTourGuide"].map((name) => require(`../models/${name}`));
const HOUR = 60 * 60 * 1000;

afterEach(() => delete process.env.MAX_PENDING_PER_IP);

// `count` menerima filter dan menjawab jumlah per jenis layanan.
async function setup(t, count) {
  const log = { created: [], filters: [] };
  log.locks = fakeLocks(t);
  for (const Model of MODELS) {
    t.mock.method(Model, "countDocuments", async (filter) => {
      log.filters.push(filter);
      return count(filter);
    });
  }
  t.mock.method(Rental, "findById", async () => ({ name: "Motor", harga: 100000 }));
  t.mock.method(BookingRental, "find", async () => []);
  t.mock.method(BookingRental, "create", async (doc) => {
    log.created.push(doc);
    return { ...doc, _id: ITEM, async save() {}, async deleteOne() {} };
  });
  log.sent = fakeIpaymu(t, paymentPage);

  const router = express.Router();
  router.use((req, res, next) => {
    Object.defineProperty(req, "ip", { value: req.headers["x-test-ip"] || "203.0.113.9", configurable: true });
    next();
  });
  router.use(require("../routes/bookingRentalRoutes"));
  const call = await serve(t, "/booking", router);
  log.book = ({ user = "65f000000000000000000001", ip } = {}) =>
    call("POST", "/", { token: tokenFor({ id: user }), body: BODY, headers: ip ? { "X-Test-Ip": ip } : {} });
  return log;
}

// Hitungan "masih ditahan" selalu menyebut status pending; hitungan terbengkalai tidak.
const abandonedOnly = (perType) => (filter) => (filter.status_pembayaran ? 0 : perType);

test("enam pesanan terbengkalai dalam sehari menutup pemesanan baru", async (t) => {
  const log = await setup(t, abandonedOnly(2)); // 2 di tiap jenis layanan = 6

  const res = await log.book();

  assert.equal(res.status, 429);
  assert.match(res.body.error, /tidak dibayar/);
  assert.equal(log.created.length, 0);
  assert.equal(log.sent.length, 0);
  assert.equal(log.locks.size, 0);
});

test("di bawah enam pesanan terbengkalai masih bisa memesan", async (t) => {
  const log = await setup(t, abandonedOnly(1));

  assert.equal((await log.book()).status, 201);
});

test("yang dihitung terbengkalai: 24 jam terakhir, batal, gagal, atau lewat batas bayar", async (t) => {
  const log = await setup(t, () => 0);
  const before = Date.now();

  await log.book();

  const filter = log.filters.find((f) => !f.status_pembayaran);
  assert.equal(filter.user, "65f000000000000000000001");
  const window = before - filter.$or[0].createdAt.$gte.getTime();
  assert.ok(window > 24 * HOUR - 5000 && window <= 24 * HOUR + 5000, String(window));
  assert.deepEqual(filter.$or[0].status_pembayaran, { $in: ["failed", "cancelled"] });
  assert.equal(filter.$or[1].status_pembayaran, "pending");
  const expiry = before - filter.$or[1].createdAt.$lt.getTime();
  assert.ok(expiry > 2 * HOUR - 5000 && expiry <= 2 * HOUR, String(expiry));
});

test("batas per IP mati bila tidak diatur: IP tidak dicatat maupun diperiksa", async (t) => {
  for (const value of [undefined, "", "0", "-1", "abc"]) {
    if (value !== undefined) process.env.MAX_PENDING_PER_IP = value;
    const log = await setup(t, (filter) => (filter.ip_tag ? 99 : 0));

    assert.equal((await log.book()).status, 201, String(value));
    assert.equal(log.created[0].ip_tag, undefined);
    assert.equal(log.filters.some((f) => "ip_tag" in f), false);
  }
});

test("batas per IP: pesanan dicatat dengan penanda, bukan alamat IP-nya", async (t) => {
  process.env.MAX_PENDING_PER_IP = "3";
  const log = await setup(t, () => 0);

  await log.book({ user: "65f000000000000000000001" });
  await log.book({ user: "65f000000000000000000002" });
  await log.book({ user: "65f000000000000000000003", ip: "198.51.100.4" });

  const tags = log.created.map((doc) => doc.ip_tag);
  assert.match(tags[0], /^[0-9a-f]{32}$/);
  assert.equal(tags[1], tags[0], "akun berbeda, IP sama");
  assert.notEqual(tags[2], tags[0], "IP berbeda");
  assert.doesNotMatch(JSON.stringify(log.created), /203\.0\.113\.9|198\.51\.100\.4/);
});

test("batas per IP: akun baru tidak melewati batas yang sudah penuh", async (t) => {
  process.env.MAX_PENDING_PER_IP = "3";
  const log = await setup(t, (filter) => (filter.ip_tag ? 1 : 0)); // 1 di tiap jenis = 3

  const res = await log.book({ user: "65f000000000000000000009" });

  assert.equal(res.status, 429);
  assert.equal(log.created.length, 0);
  assert.equal(log.sent.length, 0);
  assert.equal(log.locks.size, 0);
  const filter = log.filters.find((f) => f.ip_tag);
  assert.equal(filter.status_pembayaran, "pending");
  assert.ok(filter.$or[0].createdAt.$gte instanceof Date);
  assert.equal("user" in filter, false);
});

test("penanda IP tersimpan di database tetapi tidak ikut dibaca", () => {
  for (const Model of MODELS) {
    assert.equal(new Model({ ip_tag: "abc" }).ip_tag, "abc", Model.modelName);
    assert.equal(Model.schema.path("ip_tag").options.select, false, Model.modelName);
  }
});
