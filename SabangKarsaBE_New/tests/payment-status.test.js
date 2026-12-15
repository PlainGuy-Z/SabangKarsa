const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeAccount } = require("./helpers");

const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const ID = "65f0000000000000000000bb";

const ENDPOINTS = [
  ["penginapan", "../routes/bookingPenginapanRoutes", Booking, "PUT", `/${ID}/payment-status`],
  ["rental", "../routes/bookingRentalRoutes", BookingRental, "PUT", `/${ID}/payment-status`],
  ["pemandu wisata", "../routes/bookingTourGuideRoutes", BookingTourGuide, "PATCH", `/${ID}/status`],
];

for (const [name, routes, Model, method, path] of ENDPOINTS) {
  const setup = async (t) => {
    const booking = {
      status_pembayaran: "pending",
      saved: 0,
      async save() {
        this.saved += 1;
      },
    };
    t.mock.method(Model, "findById", async () => booking);
    return { booking, call: await serve(t, "/booking", require(routes)) };
  };

  test(`${name}: pembeli dan penjual tidak bisa menandai lunas`, async (t) => {
    const { booking, call } = await setup(t);

    for (const role of ["buyer", "seller"]) {
      const res = await call(method, path, { token: tokenFor({ role }), body: { status_pembayaran: "paid" } });
      assert.equal(res.status, 403, role);
    }
    assert.equal(booking.status_pembayaran, "pending");
    assert.equal(booking.saved, 0);
  });

  test(`${name}: admin masih bisa mengubah status`, async (t) => {
    const { booking, call } = await setup(t);
    fakeAccount(t, "admin");

    const res = await call(method, path, { token: tokenFor({ role: "admin" }), body: { status_pembayaran: "cancelled" } });

    assert.equal(res.status, 200);
    assert.equal(booking.status_pembayaran, "cancelled");
  });

  test(`${name}: callback Midtrans lama sudah tidak ada`, async (t) => {
    const call = await serve(t, "/booking", require(routes));

    const res = await call("POST", "/midtrans/callback", {
      body: { order_id: "ORDER-1", transaction_status: "settlement" },
    });

    assert.equal(res.status, 404);
  });
}

test("ketiga model pesanan menyimpan kode status iPaymu, supaya tidak dibuang Mongoose", () => {
  for (const name of ["Booking", "BookingRental", "BookingTourGuide"]) {
    assert.equal(require(`../models/${name}`).schema.path("status_ipaymu")?.instance, "Number", name);
  }
});
