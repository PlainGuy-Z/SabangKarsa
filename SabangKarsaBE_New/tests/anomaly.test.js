// Pembayaran yang tidak wajar harus tercatat untuk diperiksa, bukan hilang diam-diam.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeAccount } = require("./helpers");
const { BOOKING_TYPES, applyStatus } = require("../utils/payment-status");
const { reconcilePayments } = require("../utils/reconcile");

const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const Penginapan = require("../models/Penginapan");

const ID = "65f0000000000000000000bb";
const ITEM = "65f0000000000000000000aa";

const rental = {
  _id: ID,
  rental: ITEM,
  totalHarga: 100000,
  tanggalMulai: new Date("2027-03-01"),
  tanggalSelesai: new Date("2027-03-04"),
};
const room = {
  _id: ID,
  penginapan: ITEM,
  total_harga: 100000,
  jumlah_kamar: 2,
  check_in_date: new Date("2027-03-01"),
  check_out_date: new Date("2027-03-04"),
};

const paid = { Status: 1, Amount: 100000, Fee: 3000 };

// Status pesanan tiruan: updateOne hanya berhasil bila filternya cocok.
function fakeStore(t, Model, { status = "pending", others = [] } = {}) {
  const doc = { status_pembayaran: status, perlu_tinjauan: undefined };
  t.mock.method(Model, "updateOne", async (filter, update) => {
    const wanted = filter.status_pembayaran;
    const matches = !wanted || (wanted.$in ? wanted.$in.includes(doc.status_pembayaran) : wanted === doc.status_pembayaran);
    const seen = filter.perlu_tinjauan && filter.perlu_tinjauan.$ne === doc.perlu_tinjauan;
    const trx = filter.trx_id;
    const sameTrx = trx && (doc.trx_id === undefined || doc.trx_id === trx.$ne);
    if (!matches || seen || sameTrx) return { matchedCount: 0, modifiedCount: 0 };
    Object.assign(doc, update);
    return { matchedCount: 1, modifiedCount: 1 };
  });
  const find = t.mock.method(Model, "find", async () => [{ jumlah_kamar: 2 }, ...others]);
  return { doc, find };
}

beforeEach((t) => {
  t.mock.method(console, "warn", () => {});
});

const asRental = { ...BOOKING_TYPES.RNT, booking: rental };
const asRoom = { ...BOOKING_TYPES.PNG, booking: room };

test("pembayaran wajar melunasi tanpa catatan", async (t) => {
  const { doc, find } = fakeStore(t, BookingRental);

  await applyStatus(asRental, paid);

  assert.equal(doc.status_pembayaran, "paid");
  assert.equal(doc.perlu_tinjauan, undefined);
  const [filter] = find.mock.calls[0].arguments;
  assert.equal(filter.rental, ITEM);
  assert.equal(filter.status_pembayaran, "paid");
  assert.deepEqual(filter.tanggalMulai, { $lt: rental.tanggalSelesai });
  assert.deepEqual(filter.tanggalSelesai, { $gt: rental.tanggalMulai });
});

test("nominal kurang tidak melunasi dan dicatat beserta angkanya", async (t) => {
  const { doc } = fakeStore(t, BookingRental);

  await applyStatus(asRental, { Status: 1, Amount: 97000, Fee: 3000 });

  assert.equal(doc.status_pembayaran, "pending");
  assert.match(doc.perlu_tinjauan, /97000/);
  assert.match(doc.perlu_tinjauan, /3000/);
  assert.match(doc.perlu_tinjauan, /100000/);
});

test("pembayaran untuk pesanan yang dibatalkan dicatat, pesanan tetap batal", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { status: "cancelled" });

  await applyStatus(asRental, paid);

  assert.equal(doc.status_pembayaran, "cancelled");
  assert.match(doc.perlu_tinjauan, /dibatalkan/);
});

test("notifikasi ganda untuk pesanan lunas tidak membuat catatan", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { status: "paid" });

  await applyStatus(asRental, paid);

  assert.equal(doc.perlu_tinjauan, undefined);
});

test("pembayaran terlambat untuk tanggal yang sudah lunas orang lain dicatat bentrok", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { others: [{}] });

  await applyStatus(asRental, paid);

  assert.equal(doc.status_pembayaran, "paid", "uangnya sudah diterima");
  assert.match(doc.perlu_tinjauan, /bentrok/i);
});

for (const [label, rooms, flagged] of [["masih cukup", 4, false], ["sudah penuh", 3, true]]) {
  test(`penginapan dengan kamar ${label}`, async (t) => {
    const { doc } = fakeStore(t, Booking, { others: [{ jumlah_kamar: 2 }] });
    t.mock.method(Penginapan, "findById", async () => ({ jumlahKamarTersedia: rooms }));

    await applyStatus(asRoom, paid);

    assert.equal(Boolean(doc.perlu_tinjauan), flagged);
  });
}

test("refund dari iPaymu dicatat tanpa mengubah status", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { status: "paid" });

  await applyStatus(asRental, { Status: 3, Amount: 100000 });

  assert.equal(doc.status_pembayaran, "paid");
  assert.match(doc.perlu_tinjauan, /refund/i);
});

test("pembayaran kedua dengan transaksi lain untuk pesanan yang sama dicatat", async (t) => {
  const { doc } = fakeStore(t, BookingRental);

  await applyStatus(asRental, { ...paid, TransactionId: 111 });
  assert.equal(doc.trx_id, "111");
  assert.equal(doc.perlu_tinjauan, undefined);

  await applyStatus(asRental, { ...paid, TransactionId: 222 });

  assert.equal(doc.status_pembayaran, "paid");
  assert.equal(doc.trx_id, "111", "transaksi yang melunasi tidak ditimpa");
  assert.match(doc.perlu_tinjauan, /lebih dari sekali.*222/);
});

test("notifikasi berulang untuk transaksi yang sama bukan pembayaran ganda", async (t) => {
  const { doc } = fakeStore(t, BookingRental);

  await applyStatus(asRental, { ...paid, TransactionId: 111 });
  await applyStatus(asRental, { ...paid, TransactionId: 111 });

  assert.equal(doc.perlu_tinjauan, undefined);
});

// Semua kode status iPaymu, dari pesanan yang masih menunggu.
for (const [code, name, expected, noted] of [
  [-2, "kedaluwarsa", "failed", false],
  [0, "menunggu", "pending", false],
  [1, "berhasil", "paid", false],
  [2, "batal", "failed", false],
  [3, "refund", "pending", true],
  [4, "error", "pending", false],
  [5, "gagal", "failed", false],
  [6, "berhasil belum cair", "paid", false],
  [7, "escrow", "paid", false],
]) {
  test(`status ${code} (${name}) menjadikan pesanan ${expected}`, async (t) => {
    const { doc } = fakeStore(t, BookingRental);

    await applyStatus(asRental, { ...paid, Status: code, TransactionId: 111 });

    assert.equal(doc.status_pembayaran, expected);
    assert.equal(Boolean(doc.perlu_tinjauan), noted);
  });
}

test("ketiga jenis pesanan menyimpan transaksi yang melunasinya", () => {
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    assert.equal(Model.schema.paths.trx_id?.instance, "String", Model.modelName);
  }
});

test("ketiga jenis pesanan menyimpan catatan tinjauan", () => {
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    assert.ok(Model.schema.paths.perlu_tinjauan, Model.modelName);
  }
});

test("cek ulang juga melihat pesanan batal, tetapi bukan yang sudah dicatat", async (t) => {
  const filters = [];
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    t.mock.method(Model, "find", async (filter) => {
      filters.push(filter);
      return [];
    });
  }

  await reconcilePayments();

  assert.deepEqual(filters[0].status_pembayaran, { $in: ["pending", "failed", "cancelled", "paid"] });
  assert.equal(filters[0].perlu_tinjauan, null);
});

function fakeOwnBooking(t, status) {
  const booking = {
    user: { toString: () => USER.id },
    status_pembayaran: status,
    saved: 0,
    deleted: 0,
    async save() {
      this.saved += 1;
    },
    async deleteOne() {
      this.deleted += 1;
    },
  };
  t.mock.method(Booking, "findById", async () => booking);
  return booking;
}

test("pembeli yang menghapus pesanan belum dibayar hanya membatalkannya", async (t) => {
  const booking = fakeOwnBooking(t, "pending");
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  const res = await call("DELETE", `/${ID}`, { token: tokenFor() });

  assert.equal(res.status, 200);
  assert.equal(booking.deleted, 0, "jejak pesanan harus tetap ada");
  assert.equal(booking.status_pembayaran, "cancelled");
  assert.equal(booking.saved, 1);
});

test("admin masih bisa menghapus pesanan", async (t) => {
  const booking = fakeOwnBooking(t, "pending");
  const call = await serve(t, "/booking", require("../routes/bookingPenginapanRoutes"));

  fakeAccount(t, "admin");
  await call("DELETE", `/${ID}`, { token: tokenFor({ role: "admin" }) });

  assert.equal(booking.deleted, 1);
});

test("hanya admin yang bisa melihat daftar pembayaran bermasalah", async (t) => {
  const filters = [];
  for (const [Model, list] of [[Booking, [{ _id: "a", perlu_tinjauan: "x" }]], [BookingRental, []], [BookingTourGuide, []]]) {
    t.mock.method(Model, "find", (filter) => {
      filters.push(filter);
      return { populate: async () => list };
    });
  }
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));

  const denied = await call("GET", "/pembayaran-bermasalah", { token: tokenFor({ role: "seller" }) });
  assert.equal(denied.status, 403);
  assert.equal(filters.length, 0);

  fakeAccount(t, "admin");
  const res = await call("GET", "/pembayaran-bermasalah", { token: tokenFor({ role: "admin" }) });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { penginapan: [{ _id: "a", perlu_tinjauan: "x" }], rental: [], tourGuide: [] });
  assert.deepEqual(filters[0], { perlu_tinjauan: { $ne: null }, tinjauan_selesai: null });
});

test("daftar memuat pembeli dan nama layanannya", async (t) => {
  const asked = [];
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    t.mock.method(Model, "find", () => ({
      populate: async (paths) => {
        asked.push(paths.map((p) => `${p.path}:${p.select}`));
        return [];
      },
    }));
  }
  fakeAccount(t, "admin");
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));

  await call("GET", "/pembayaran-bermasalah", { token: tokenFor({ role: "admin" }) });

  assert.deepEqual(asked, [
    ["user:name email no_hp", "penginapan:nama"],
    ["user:name email no_hp", "rental:name"],
    ["user:name email no_hp", "tourGuide:name"],
  ]);
});

test("catatan yang sudah ditutup tidak muncul lagi karena notifikasi berulang", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { status: "cancelled" });
  await applyStatus(asRental, paid);
  doc.tinjauan_selesai = new Date();

  await applyStatus(asRental, paid);

  assert.ok(doc.tinjauan_selesai, "tetap tertutup");
});

test("alasan baru membuka kembali pesanan yang sudah ditutup", async (t) => {
  const { doc } = fakeStore(t, BookingRental, { status: "cancelled" });
  await applyStatus(asRental, paid);
  doc.tinjauan_selesai = new Date();

  await applyStatus(asRental, { Status: 3, Amount: 100000 });

  assert.match(doc.perlu_tinjauan, /refund/i);
  assert.equal(doc.tinjauan_selesai, null);
});

async function resolveApi(t, matched = 1) {
  const writes = [];
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    t.mock.method(Model, "updateOne", async (filter, update) => {
      writes.push({ model: Model.modelName, filter, update });
      return { matchedCount: matched };
    });
  }
  fakeAccount(t, "admin");
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));
  const resolve = (kind, id, body = { alasan: "x" }, token = tokenFor({ role: "admin" })) =>
    call("PUT", `/pembayaran-bermasalah/${kind}/${id}/selesai`, { token, body });
  return { resolve, writes };
}

test("admin menutup catatan tanpa mengubah status pembayaran", async (t) => {
  const { resolve, writes } = await resolveApi(t);

  for (const kind of ["penginapan", "rental", "tourGuide"]) {
    assert.equal((await resolve(kind, ID)).status, 200, kind);
  }

  assert.deepEqual(writes.map((w) => w.model), ["Booking", "BookingRental", "BookingTourGuide"]);
  assert.deepEqual(writes[0].filter, { _id: ID, perlu_tinjauan: "x", tinjauan_selesai: null });
  assert.deepEqual(Object.keys(writes[0].update), ["tinjauan_selesai"]);
  assert.ok(writes[0].update.tinjauan_selesai instanceof Date);
});

test("catatan yang sudah berubah sejak dibaca tidak ikut ditutup", async (t) => {
  const { resolve } = await resolveApi(t, 0);

  assert.equal((await resolve("rental", ID)).status, 409);
});

test("menutup catatan menolak selain admin dan masukan yang tidak sah", async (t) => {
  const { resolve, writes } = await resolveApi(t);

  assert.equal((await resolve("rental", ID, { alasan: "x" }, tokenFor({ role: "seller" }))).status, 403);
  assert.equal((await resolve("paket", ID)).status, 400);
  assert.equal((await resolve("constructor", ID)).status, 400);
  assert.equal((await resolve("rental", "abc")).status, 400);
  assert.equal((await resolve("rental", ID, {})).status, 400);
  assert.equal((await resolve("rental", ID, { alasan: { $ne: null } })).status, 400);
  assert.equal(writes.length, 0);
});

test("ketiga jenis pesanan menyimpan kapan catatannya ditutup", () => {
  for (const Model of [Booking, BookingRental, BookingTourGuide]) {
    assert.equal(Model.schema.paths.tinjauan_selesai?.instance, "Date", Model.modelName);
  }
});
