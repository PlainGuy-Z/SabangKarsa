// Token berlaku sehari, tetapi hak admin harus bisa dicabut saat itu juga.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeAccount } = require("./helpers");

const User = require("../models/User");
const Booking = require("../models/Booking");

const OTHER = { toString: () => "65f000000000000000000009" };

async function openAdmin(t, token = tokenFor({ role: "admin" })) {
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));
  return call("GET", "/ip", { token });
}

test("admin yang masih admin tetap bisa masuk", async (t) => {
  fakeAccount(t, "admin");
  assert.equal((await openAdmin(t)).status, 200);
});

for (const [label, role] of [["diturunkan jadi penjual", "seller"], ["dihapus akunnya", null]]) {
  test(`admin yang ${label} langsung ditolak walau tokennya masih berlaku`, async (t) => {
    fakeAccount(t, role);
    assert.equal((await openAdmin(t)).status, 403);
  });
}

test("bekas admin juga tidak bisa menghapus pesanan orang lain", async (t) => {
  fakeAccount(t, "buyer");
  const booking = { user: OTHER, status_pembayaran: "paid", deleted: 0, async deleteOne() { this.deleted += 1; } };
  t.mock.method(Booking, "findById", async () => booking);
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  const res = await call("DELETE", "/65f0000000000000000000bb", { token: tokenFor({ role: "admin" }) });

  assert.equal(res.status, 403);
  assert.equal(booking.deleted, 0);
});

test("bila database gagal, hak admin tidak diberikan", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(User, "findById", () => ({
    select: async () => {
      throw new Error("database mati");
    },
  }));
  assert.equal((await openAdmin(t)).status, 500);
});

test("pengguna biasa tidak menambah beban pembacaan database", async (t) => {
  const find = fakeAccount(t, "admin");

  const res = await openAdmin(t, tokenFor({ role: "buyer" }));

  assert.equal(res.status, 403, "role di database tidak menaikkan token pembeli");
  assert.equal(find.mock.callCount(), 0);
});
