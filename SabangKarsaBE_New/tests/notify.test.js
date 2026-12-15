const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { serve, fakeIpaymu } = require("./helpers");

const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");

const ID = "65f0000000000000000000bb";
const OTHER_ID = "65f0000000000000000000cc";

// Callback sah: tipe dinormalkan, kunci terurut, ditandatangani dengan nomor VA.
function callback({ reference = `PNG-${ID}`, trxId = "4719" } = {}) {
  const body = { trx_id: trxId, reference_id: reference, sid: "SESSION-1", status: "berhasil", status_code: "1" };
  const canonical = JSON.stringify({
    additional_info: [],
    reference_id: reference,
    sid: "SESSION-1",
    status: "berhasil",
    status_code: 1,
    trx_id: Number(trxId),
  });
  const signature = crypto.createHmac("sha256", process.env.IPAYMU_VA).update(canonical).digest("hex");
  return { body, signature };
}

const answer = (data) => () => ({
  payload: {
    Status: 200,
    Success: true,
    Data: { ReferenceId: `PNG-${ID}`, SessionId: "SESSION-1", Amount: 500000, Status: 1, ...data },
  },
});

function fakeBooking(t, Model, booking = {}) {
  const updates = [];
  t.mock.method(Model, "findById", async (id) => ({
    _id: id,
    total_harga: 500000,
    totalHarga: 500000,
    payment_id: "SESSION-1",
    status_pembayaran: "pending",
    ...booking,
  }));
  t.mock.method(Model, "updateOne", async (filter, update) => {
    updates.push({ filter, update });
    return { matchedCount: 1, modifiedCount: 1 };
  });
  t.mock.method(Model, "find", async () => []); // tidak ada pesanan lain yang bentrok
  return updates;
}

async function notify(t, { body, signature }, { form = false, headers = {} } = {}) {
  const call = await serve(t, "/payments", require("../routes/paymentRoutes"));
  return call("POST", "/ipaymu/notify", {
    headers: {
      ...(signature ? { "X-Signature": signature } : {}),
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...headers,
    },
    raw: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
  });
}

const quiet = (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
};

const PAID_UPDATE = {
  filter: { _id: ID, status_pembayaran: { $in: ["pending", "failed"] } },
  update: { status_pembayaran: "paid" },
};

test("notifikasi tanpa tanda tangan atau palsu ditolak sebelum apa pun dilakukan", async (t) => {
  quiet(t);
  const updates = fakeBooking(t, Booking);
  const sent = fakeIpaymu(t, answer());
  const { body } = callback();

  for (const signature of [undefined, "0".repeat(64)]) {
    const res = await notify(t, { body, signature });
    assert.equal(res.status, 401);
  }
  assert.equal(sent.length, 0);
  assert.equal(updates.length, 0);
});

test("pesanan lunas setelah iPaymu sendiri membenarkan pembayaran (form-urlencoded)", async (t) => {
  const updates = fakeBooking(t, Booking);
  const sent = fakeIpaymu(t, answer());

  const res = await notify(t, callback(), { form: true });

  assert.equal(res.status, 200);
  assert.equal(sent[0].url, "https://sandbox.ipaymu.com/api/v2/transaction");
  assert.deepEqual(sent[0].body, { transactionId: "4719" });
  assert.deepEqual(updates, [PAID_UPDATE]);
});

test("rental dan pemandu wisata ikut dilunasi lewat referensinya", async (t) => {
  for (const [prefix, Model] of [["RNT", BookingRental], ["TG", BookingTourGuide]]) {
    const updates = fakeBooking(t, Model);
    fakeIpaymu(t, answer({ ReferenceId: `${prefix}-${ID}`, Status: 6 }));

    const res = await notify(t, callback({ reference: `${prefix}-${ID}` }));

    assert.equal(res.status, 200, prefix);
    assert.deepEqual(updates, [PAID_UPDATE], prefix);
  }
});

test("klaim 'berhasil' di notifikasi diabaikan bila iPaymu bilang masih pending", async (t) => {
  const updates = fakeBooking(t, Booking);
  fakeIpaymu(t, answer({ Status: 0 }));

  const res = await notify(t, callback());

  assert.equal(res.status, 200);
  assert.equal(updates.length, 0);
});

test("pembayaran kurang dari total pesanan tidak melunasi", async (t) => {
  quiet(t);
  const updates = fakeBooking(t, Booking);
  fakeIpaymu(t, answer({ Amount: 1000 }));

  const res = await notify(t, callback());

  assert.equal(res.status, 200);
  assert.deepEqual(updates.map((u) => Object.keys(u.update)), [["perlu_tinjauan", "tinjauan_selesai"]], "status tidak boleh berubah");
});

test("referensi dari iPaymu yang dipakai, bukan dari isi notifikasi", async (t) => {
  const updates = fakeBooking(t, Booking);
  fakeIpaymu(t, answer());

  await notify(t, callback({ reference: `PNG-${OTHER_ID}` }));

  assert.deepEqual(updates, [PAID_UPDATE]);
});

test("tanpa referensi dari iPaymu, ID sesi harus cocok dengan pesanan", async (t) => {
  quiet(t);
  const updates = fakeBooking(t, Booking, { payment_id: "SESSION-LAIN" });
  fakeIpaymu(t, answer({ ReferenceId: null }));

  const res = await notify(t, callback());

  assert.equal(res.status, 200);
  assert.equal(updates.length, 0);
});

test("tanpa referensi dari iPaymu, ID sesi yang cocok melunasi (beda huruf besar kecil)", async (t) => {
  const updates = fakeBooking(t, Booking, { payment_id: "session-1" });
  fakeIpaymu(t, answer({ ReferenceId: null }));

  await notify(t, callback());

  assert.deepEqual(updates, [PAID_UPDATE]);
});

test("transaksi kedaluwarsa hanya menggagalkan pesanan yang masih pending", async (t) => {
  const updates = fakeBooking(t, Booking);
  fakeIpaymu(t, answer({ Status: -2 }));

  await notify(t, callback());

  assert.deepEqual(updates, [
    { filter: { _id: ID, status_pembayaran: "pending" }, update: { status_pembayaran: "failed", status_ipaymu: -2 } },
  ]);
});

test("iPaymu tidak bisa ditanya: minta kirim ulang, tidak mengubah apa pun", async (t) => {
  quiet(t);
  const updates = fakeBooking(t, Booking);
  fakeIpaymu(t, () => ({ status: 500, payload: { Status: 500 } }));

  const res = await notify(t, callback());

  assert.equal(res.status, 502);
  assert.equal(updates.length, 0);
});

test("endpoint lama untuk membuat invoice dan webhook sudah tidak ada", async (t) => {
  const call = await serve(t, "/payments", require("../routes/paymentRoutes"));

  for (const path of ["/create-invoice", "/webhook"]) {
    const res = await call("POST", path, { body: { amount: 1, externalId: ID, status: "PAID" } });
    assert.equal(res.status, 404, path);
  }
});

test("uang masuk tanpa pesanan dicatat di log beserta nominalnya", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  t.mock.method(Booking, "findById", async () => null);
  fakeIpaymu(t, answer({ Amount: 512345 }));

  await notify(t, callback());

  const logged = warn.mock.calls.map((c) => c.arguments.join(" ")).join("\n");
  assert.match(logged, /4719/);
  assert.match(logged, /512345/);
  assert.match(logged, new RegExp(`PNG-${ID}`));
});
