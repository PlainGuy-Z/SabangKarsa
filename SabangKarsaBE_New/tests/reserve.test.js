const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeIpaymu, paymentPage, fakeLocks, fakePendingCount } = require("./helpers");

const Rental = require("../models/Rental");
const BookingRental = require("../models/BookingRental");

const ITEM = "65f0000000000000000000aa";
const BODY = { rental: ITEM, tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04" };
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

// Database tiruan yang lambat: tanpa kunci, dua permintaan sama-sama melihat tanggal kosong.
function slowStore(t) {
  const store = [];
  t.mock.method(Rental, "findById", async () => ({ name: "Motor", harga: 100000 }));
  t.mock.method(BookingRental, "find", async () => {
    const seen = [...store];
    await pause();
    return seen;
  });
  t.mock.method(BookingRental, "create", async (doc) => {
    await pause();
    const booking = { ...doc, _id: ITEM, async save() {}, async deleteOne() {} };
    store.push(booking);
    return booking;
  });
  return store;
}

test("dua pembeli tidak bisa mendapat tanggal yang sama", async (t) => {
  const store = slowStore(t);
  const locks = fakeLocks(t);
  fakePendingCount(t, 0);
  fakeIpaymu(t, paymentPage);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const results = await Promise.all(
    ["65f000000000000000000001", "65f000000000000000000002"].map((id) =>
      call("POST", "/", { token: tokenFor({ id }), body: BODY })
    )
  );

  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  assert.equal(store.length, 1);
  assert.equal(locks.size, 0, "kunci harus dilepas");
});

test("akun dengan 3 pesanan belum dibayar tidak bisa menahan tanggal lagi", async (t) => {
  const store = slowStore(t);
  const locks = fakeLocks(t);
  fakePendingCount(t, 1); // 1 di tiap jenis layanan = 3
  const sent = fakeIpaymu(t, paymentPage);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const res = await call("POST", "/", { token: tokenFor(), body: BODY });

  assert.equal(res.status, 429);
  assert.equal(store.length, 0);
  assert.equal(sent.length, 0);
  assert.equal(locks.size, 0);
});

test("kunci dilepas walau penyimpanan gagal", async (t) => {
  slowStore(t);
  t.mock.method(BookingRental, "create", async () => {
    throw new Error("database putus");
  });
  const locks = fakeLocks(t);
  fakePendingCount(t, 0);
  fakeIpaymu(t, paymentPage);
  t.mock.method(console, "error", () => {});
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const res = await call("POST", "/", { token: tokenFor(), body: BODY });

  assert.equal(res.status, 500);
  assert.equal(locks.size, 0);
});

test("kunci yang masih dipegang proses lain membuat permintaan diminta ulang", async (t) => {
  const store = slowStore(t);
  const locks = fakeLocks(t);
  locks.set(`item:${ITEM}`, "proses-lain");
  fakePendingCount(t, 0);
  fakeIpaymu(t, paymentPage);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));

  const res = await call("POST", "/", { token: tokenFor(), body: BODY });

  assert.equal(res.status, 409);
  assert.equal(store.length, 0);
  assert.equal(locks.get(`item:${ITEM}`), "proses-lain");
});

test("pesanan yang sudah lewat batas bayar tidak dihitung dalam batas 3", async (t) => {
  slowStore(t);
  fakeLocks(t);
  const filters = [];
  for (const name of ["Booking", "BookingRental", "BookingTourGuide"]) {
    t.mock.method(require(`../models/${name}`), "countDocuments", async (filter) => {
      filters.push(filter);
      return 0;
    });
  }
  fakeIpaymu(t, paymentPage);
  const call = await serve(t, "/booking", require("../routes/bookingRentalRoutes"));
  const before = Date.now();

  await call("POST", "/", { token: tokenFor(), body: BODY });

  const age = before - filters[0].$or[0].createdAt.$gte.getTime();
  assert.ok(age > 2 * 3600 * 1000 - 5000 && age <= 2 * 3600 * 1000, String(age));
});
