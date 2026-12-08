const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fakeIpaymu } = require("./helpers");
const { reconcilePayments } = require("../utils/reconcile");

const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const ID = "65f0000000000000000000bb";

// Pesanan yang belum lunas, per model.
function fakeUnpaid(t, penginapan = [], rental = [], tourGuide = []) {
  const updates = [];
  for (const [Model, list] of [[Booking, penginapan], [BookingRental, rental], [BookingTourGuide, tourGuide]]) {
    t.mock.method(Model, "find", async () => list);
    t.mock.method(Model, "updateOne", async (filter, update) => updates.push({ filter, update }));
  }
  return updates;
}

const booking = { _id: ID, total_harga: 500000, payment_id: "SESSION-1", status_pembayaran: "pending" };

// iPaymu tiruan: riwayat transaksi dan cek satu transaksi.
function fakeHistory(t, results, transaction = {}) {
  return fakeIpaymu(t, (url) => ({
    payload: url.endsWith("/history")
      ? { Status: 200, Data: { Total_Page: 1, Results: results } }
      : {
          Status: 200,
          Data: { ReferenceId: `PNG-${ID}`, SessionId: "SESSION-1", Amount: 500000, Status: 1, ...transaction },
        },
  }));
}

test("pesanan yang notifikasinya hilang dilunasi dari riwayat iPaymu", async (t) => {
  const updates = fakeUnpaid(t, [booking]);
  const sent = fakeHistory(t, [{ TransactionId: 4719, ReferenceId: `PNG-${ID}`, Status: 1 }]);

  await reconcilePayments();

  assert.equal(sent[0].url, "https://sandbox.ipaymu.com/api/v2/history");
  assert.match(sent[0].body.startdate, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(sent[1].body, { transactionId: "4719" });
  assert.deepEqual(updates, [
    {
      filter: { _id: ID, status_pembayaran: { $in: ["pending", "failed"] } },
      update: { status_pembayaran: "paid" },
    },
  ]);
});

test("riwayat tanpa referensi dicocokkan lewat ID sesi", async (t) => {
  const updates = fakeUnpaid(t, [booking]);
  fakeHistory(t, [{ TransactionId: 4719, ReferenceId: null, Status: 6 }], { ReferenceId: null });

  await reconcilePayments();

  assert.equal(updates.length, 1);
});

test("nominal yang kurang tetap tidak melunasi", async (t) => {
  const updates = fakeUnpaid(t, [booking]);
  t.mock.method(console, "warn", () => {});
  fakeHistory(t, [{ TransactionId: 4719, ReferenceId: `PNG-${ID}`, Status: 1 }], { Amount: 1 });

  await reconcilePayments();

  assert.equal(updates.length, 0);
});

test("transaksi yang belum berhasil atau milik pesanan lain diabaikan", async (t) => {
  const updates = fakeUnpaid(t, [booking]);
  const sent = fakeHistory(t, [
    { TransactionId: 1, ReferenceId: `PNG-${ID}`, Status: 0 },
    { TransactionId: 2, ReferenceId: "PNG-65f0000000000000000000cc", Status: 1 },
  ]);

  await reconcilePayments();

  assert.equal(sent.length, 1, "hanya riwayat yang diminta");
  assert.equal(updates.length, 0);
});

test("tanpa pesanan menunggu, iPaymu tidak dipanggil", async (t) => {
  fakeUnpaid(t);
  const sent = fakeHistory(t, []);

  await reconcilePayments();

  assert.equal(sent.length, 0);
});
