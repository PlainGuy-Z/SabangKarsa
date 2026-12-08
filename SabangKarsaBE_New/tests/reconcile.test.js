const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fakeIpaymu, serve, tokenFor } = require("./helpers");
const { reconcilePayments, reconcileSoon } = require("../utils/reconcile");

const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const ID = "65f0000000000000000000bb";

// Pesanan yang belum lunas, per model.
function fakeUnpaid(t, penginapan = [], rental = [], tourGuide = []) {
  const updates = [];
  for (const [Model, list] of [[Booking, penginapan], [BookingRental, rental], [BookingTourGuide, tourGuide]]) {
    // Pencarian bentrok (status "paid") tidak menemukan pesanan lain.
    t.mock.method(Model, "find", async (filter) => (filter.status_pembayaran === "paid" ? [] : list));
    t.mock.method(Model, "updateOne", async (filter, update) => {
      updates.push({ filter, update });
      return { matchedCount: 1, modifiedCount: 1 };
    });
  }
  return updates;
}

const booking = { _id: ID, total_harga: 500000, payment_id: "SESSION-1", status_pembayaran: "pending" };

// Bentuk jawaban riwayat iPaymu yang asli (dilihat di sandbox).
const historyData = (transactions, totalPages = 1) => ({
  Transaction: transactions,
  Pagination: { total: transactions.length, per_page: 20, current_page: 1, total_pages: totalPages },
});

// iPaymu tiruan: riwayat transaksi dan cek satu transaksi.
function fakeHistory(t, results, transaction = {}) {
  return fakeIpaymu(t, (url) => ({
    payload: url.endsWith("/history")
      ? { Status: 200, Data: historyData(results) }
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

test("transaksi escrow yang sudah dibayar (status 7) melunasi pesanan", async (t) => {
  const updates = fakeUnpaid(t, [booking]);
  // Biaya escrow ditambahkan ke pembeli, jadi Amount lebih besar dari tagihan.
  const escrow = { Status: 7, SubTotal: 500000, Amount: 509000, Fee: 12500, PaidStatus: "paid" };
  fakeHistory(t, [{ TransactionId: 4719, ReferenceId: `PNG-${ID}`, ...escrow }], escrow);

  await reconcilePayments();

  assert.deepEqual(updates.map((u) => u.update), [{ status_pembayaran: "paid" }]);
});

test("pembayaran ganda yang notifikasinya hilang tetap ketahuan", async (t) => {
  const lunas = { ...booking, status_pembayaran: "paid", trx_id: "111" };
  const updates = fakeUnpaid(t, [lunas]);
  // Seperti database asli: filter "masih pending/gagal" tidak cocok dengan pesanan lunas.
  t.mock.method(Booking, "updateOne", async (filter, update) => {
    updates.push({ filter, update });
    const matched = filter.status_pembayaran?.$in ? 0 : 1;
    return { matchedCount: matched, modifiedCount: matched };
  });
  t.mock.method(console, "warn", () => {});
  const sent = fakeHistory(t, [{ TransactionId: 222, ReferenceId: `PNG-${ID}`, Status: 1 }], { TransactionId: 222 });

  await reconcilePayments();

  assert.deepEqual(sent[1].body, { transactionId: "222" });
  assert.ok(updates.some((u) => /lebih dari sekali/.test(u.update.perlu_tinjauan || "")));
});

test("pesanan lunas tidak dicek ulang untuk transaksinya sendiri, juga pesanan lama tanpa catatan transaksi", async (t) => {
  for (const trx_id of ["111", undefined]) {
    const updates = fakeUnpaid(t, [{ ...booking, status_pembayaran: "paid", trx_id }]);
    const sent = fakeHistory(t, [{ TransactionId: 111, ReferenceId: `PNG-${ID}`, Status: 1 }]);

    await reconcilePayments();

    assert.equal(sent.filter((c) => c.url.endsWith("/transaction")).length, 0, String(trx_id));
    assert.equal(updates.length, 0);
  }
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

  assert.deepEqual(updates.map((u) => Object.keys(u.update)), [["perlu_tinjauan", "tinjauan_selesai"]], "status tidak boleh berubah");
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

test("satu transaksi yang gagal dicek tidak menghentikan yang lain", async (t) => {
  const OTHER = "65f0000000000000000000cc";
  const updates = fakeUnpaid(t, [booking, { ...booking, _id: OTHER }]);
  t.mock.method(console, "error", () => {});
  let checks = 0;
  fakeIpaymu(t, (url) => {
    if (url.endsWith("/history")) {
      const results = [
        { TransactionId: 1, ReferenceId: `PNG-${ID}`, Status: 1 },
        { TransactionId: 2, ReferenceId: `PNG-${OTHER}`, Status: 1 },
      ];
      return { payload: { Status: 200, Data: historyData(results) } };
    }
    // Cek pertama gagal, cek kedua berhasil.
    checks += 1;
    return checks === 1
      ? { status: 500, payload: { Status: 500 } }
      : { payload: { Status: 200, Data: { Amount: 500000, Status: 1 } } };
  });

  await reconcilePayments();

  assert.deepEqual(updates.map((u) => u.filter._id), [OTHER]);
});

test("semua halaman riwayat dibaca, bukan hanya 10", async (t) => {
  fakeUnpaid(t, [booking]);
  const sent = fakeIpaymu(t, () => ({ payload: { Status: 200, Data: historyData([], 18) } }));

  await reconcilePayments();

  assert.equal(sent.length, 18);
});

// Jam tiruan, selalu maju melewati jeda dari tes sebelumnya.
let clock = Date.now();
function fakeClock(t) {
  clock += 3600 * 1000;
  t.mock.method(Date, "now", () => clock);
  return (ms) => (clock += ms);
}

test("pemicu berulang hanya menjalankan satu pengecekan per menit", async (t) => {
  fakeUnpaid(t, [booking]);
  const sent = fakeHistory(t, []);
  const advance = fakeClock(t);

  await Promise.all([reconcileSoon(), reconcileSoon(), reconcileSoon()]);
  advance(30 * 1000);
  await reconcileSoon();
  assert.equal(sent.length, 1);

  advance(31 * 1000);
  await reconcileSoon();
  assert.equal(sent.length, 2);
});

test("alamat cek ulang menjawab tanpa membocorkan apa pun dan tanpa menunggu iPaymu", async (t) => {
  fakeUnpaid(t, [booking]);
  let asked = 0;
  let release;
  t.mock.method(global, "fetch", () => {
    asked += 1;
    return new Promise((resolve) => (release = resolve));
  });
  fakeClock(t);
  const call = await serve(t, "/payments", require("../routes/paymentRoutes"));

  const res = await call("GET", "/ipaymu/reconcile");

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: "OK" });
  assert.equal(asked, 1);
  release({ ok: true, status: 200, json: async () => ({ Status: 200, Data: historyData([]) }) });
  await new Promise((resolve) => setImmediate(resolve));
});

for (const [label, routes, Model, path] of [
  ["penginapan", "../routes/bookingPenginapanRoutes", Booking, "/"],
  ["rental", "../routes/bookingRentalRoutes", BookingRental, "/me"],
  ["tour guide", "../routes/bookingTourGuideRoutes", BookingTourGuide, "/me"],
]) {
  test(`membuka pesanan ${label} memicu pengecekan pembayaran`, async (t) => {
    fakeUnpaid(t, [booking]);
    // Daftar pesanan pembeli memakai populate; cek ulang tidak.
    t.mock.method(Model, "find", (filter) => {
      if (filter.user) return { populate: async () => [] };
      return Promise.resolve([booking]);
    });
    const sent = fakeHistory(t, []);
    fakeClock(t);
    const call = await serve(t, "/booking", require(routes));

    const res = await call("GET", path, { token: tokenFor() });
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(res.status, 200);
    assert.equal(sent.length, 1);
  });
}
