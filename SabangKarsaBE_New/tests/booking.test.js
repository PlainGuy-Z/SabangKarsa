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

test("parseDateRange counts started days", () => {
  assert.equal(parseDateRange("2027-01-01", "2027-01-04").days, 3);
  assert.equal(parseDateRange("2027-01-01T10:00:00Z", "2027-01-02T11:00:00Z").days, 2);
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

test("tanpa pengaturan, pesanan yang belum dibayar menahan tanggal 2 jam", () => {
  delete process.env.PAYMENT_EXPIRY_HOURS;
  const now = new Date("2027-01-02T12:00:00Z");
  assert.deepEqual(activeBookingFilter(now), {
    $or: [
      { status_pembayaran: "paid" },
      { status_pembayaran: "pending", createdAt: { $gte: new Date("2027-01-02T10:00:00Z") } },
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
