const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  isObjectId,
  parseDateRange,
  parsePositiveInteger,
  activeBookingFilter,
  paymentExpiryHours,
} = require("../utils/booking");

test("isObjectId only accepts a 24 character hex string", () => {
  assert.equal(isObjectId("65f000000000000000000001"), true);
  for (const value of [undefined, "", "abc", 123456789012, { $ne: null }, ["65f000000000000000000001"]]) {
    assert.equal(isObjectId(value), false, JSON.stringify(value));
  }
});

test("parseDateRange counts nights between two calendar dates", () => {
  assert.equal(parseDateRange("2027-01-01", "2027-01-04").days, 3);
  assert.equal(parseDateRange("2028-02-28", "2028-03-01").days, 2);
});

test("jam tidak diterima: dua pesanan di hari yang sama tidak boleh lolos dari cek bentrok", () => {
  for (const [start, end] of [
    ["2027-03-01T23:59:59.999Z", "2027-03-02T00:00:00Z"],
    ["2027-03-01T00:00:00Z", "2027-03-01T23:59:00Z"],
    ["2027-03-01", "2027-03-02T05:00:00+07:00"],
    ["2027/03/01", "2027/03/02"],
    ["March 1, 2027", "March 2, 2027"],
  ]) {
    assert.equal(parseDateRange(start, end), null, start);
  }
});

test("tanggal yang tidak ada di kalender ditolak", () => {
  for (const [start, end] of [["2027-02-30", "2027-03-05"], ["2027-03-01", "2027-04-31"], ["2027-13-01", "2027-13-02"]]) {
    assert.equal(parseDateRange(start, end), null, start);
  }
});

test("parseDateRange rejects ranges that would give a free or negative price", () => {
  assert.equal(parseDateRange("2027-01-04", "2027-01-01"), null);
  assert.equal(parseDateRange("2027-01-01", "2027-01-01"), null);
  assert.equal(parseDateRange("besok", "2027-01-01"), null);
  assert.equal(parseDateRange(undefined, "2027-01-01"), null);
  assert.equal(parseDateRange({ $gt: "" }, "2027-01-01"), null);
});

test("parseDateRange rejects stays longer than a year", () => {
  assert.equal(parseDateRange("2027-01-01", "2029-01-01"), null);
});

test("parsePositiveInteger returns a number, never a string", () => {
  assert.equal(parsePositiveInteger(2), 2);
  assert.equal(parsePositiveInteger("3"), 3);
  for (const value of [0, -1, 1.5, "1e3x", "", null, undefined, [2], { $gt: 0 }, Infinity]) {
    assert.equal(parsePositiveInteger(value), null, String(value));
  }
});

test("tanpa pengaturan, pesanan yang belum dibayar menahan tanggal 2 jam (iPaymu)", () => {
  delete process.env.PAYMENT_EXPIRY_HOURS;
  const now = new Date("2027-01-02T12:00:00Z");
  assert.deepEqual(activeBookingFilter(now), {
    $or: [
      { status_pembayaran: "paid" },
      { status_pembayaran: "pending", metode_bayar: { $ne: "qris" }, createdAt: { $gte: new Date("2027-01-02T10:00:00Z") } },
      { status_pembayaran: "pending", metode_bayar: "qris", "qris.status": null, createdAt: { $gte: new Date("2027-01-01T12:00:00Z") } },
      { status_pembayaran: "pending", metode_bayar: "qris", "qris.status": "ditolak", "qris.batas_unggah_ulang": { $gte: now } },
      { status_pembayaran: "pending", metode_bayar: "qris", "qris.status": "menunggu" },
    ],
  });
});

test("PAYMENT_EXPIRY_HOURS mengatur lama penahanan; nilai tidak wajar diabaikan", (t) => {
  t.after(() => delete process.env.PAYMENT_EXPIRY_HOURS);
  for (const [value, hours] of [["1", 1], ["6", 6], ["24", 24], ["0", 2], ["25", 2], ["-3", 2], ["1.5", 2], ["abc", 2], ["", 2]]) {
    process.env.PAYMENT_EXPIRY_HOURS = value;
    assert.equal(paymentExpiryHours(), hours, value);
  }
});

test("tanggal yang sudah lewat di Sabang (WIB) ditolak", () => {
  // 02.00 WIB tanggal 9 Desember masih tanggal 8 menurut UTC.
  const now = new Date("2026-12-08T19:00:00Z");
  assert.equal(parseDateRange("2026-12-08", "2026-12-10", now), null);
  assert.equal(parseDateRange("2020-01-01", "2020-01-03", now), null);
  assert.equal(parseDateRange("2026-12-09", "2026-12-10", now).days, 1);
});
