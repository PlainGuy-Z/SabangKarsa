// Aturan tahan tanggal: iPaymu tetap seperti semula, QRIS 24 jam atau sampai admin memutuskan.
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./helpers");

const { activeBookingFilter, pendingHoldClauses, uploadClauses, abandonedClauses } = require("../utils/booking");

const NOW = new Date("2027-01-02T12:00:00Z");
const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(NOW.getTime() - hours * HOUR);

// Pencocok kecil untuk bentuk filter yang dipakai di sini.
const read = (doc, path) => path.split(".").reduce((value, key) => value?.[key], doc);
function matches(doc, filter) {
  return Object.entries(filter).every(([key, rule]) => {
    if (key === "$or") return rule.some((clause) => matches(doc, clause));
    const value = read(doc, key) ?? null;
    if (rule === null || typeof rule !== "object" || rule instanceof Date) return value === rule;
    return Object.entries(rule).every(([op, expected]) => {
      if (op === "$ne") return value !== expected;
      if (op === "$in") return expected.includes(value);
      if (value === null) return false;
      if (op === "$gte") return value >= expected;
      if (op === "$lt") return value < expected;
      throw new Error(`operator ${op} belum didukung`);
    });
  });
}

const ipaymu = (hours, extra = {}) => ({ status_pembayaran: "pending", createdAt: ago(hours), ...extra });
const qris = (hours, extra = {}) => ({ status_pembayaran: "pending", metode_bayar: "qris", createdAt: ago(hours), ...extra });

const CASES = [
  ["iPaymu lama tanpa kolom metode, 1 jam", ipaymu(1), true],
  ["iPaymu 3 jam sudah dilepas", ipaymu(3), false],
  ["iPaymu eksplisit 3 jam sudah dilepas", ipaymu(3, { metode_bayar: "ipaymu" }), false],
  ["QRIS belum unggah, 3 jam", qris(3), true],
  ["QRIS belum unggah, 23 jam", qris(23), true],
  ["QRIS belum unggah, 25 jam sudah dilepas", qris(25), false],
  ["QRIS menunggu verifikasi berhari-hari", qris(240, { qris: { status: "menunggu" } }), true],
  ["QRIS ditolak, masih dalam 24 jam", qris(240, { qris: { status: "ditolak", batas_unggah_ulang: ago(-1) } }), true],
  ["QRIS ditolak, lewat 24 jam", qris(2, { qris: { status: "ditolak", batas_unggah_ulang: ago(1) } }), false],
  ["QRIS dibatalkan admin", qris(1, { status_pembayaran: "cancelled" }), false],
  ["lunas", qris(240, { status_pembayaran: "paid" }), true],
  ["gagal", ipaymu(1, { status_pembayaran: "failed" }), false],
];

test("tanggal ditahan sesuai metode bayar", () => {
  delete process.env.PAYMENT_EXPIRY_HOURS;
  for (const [name, doc, held] of CASES) assert.equal(matches(doc, activeBookingFilter(NOW)), held, name);
});

test("PAYMENT_EXPIRY_HOURS hanya mengubah iPaymu, bukan QRIS", (t) => {
  t.after(() => delete process.env.PAYMENT_EXPIRY_HOURS);
  process.env.PAYMENT_EXPIRY_HOURS = "6";
  assert.equal(matches(ipaymu(5), activeBookingFilter(NOW)), true);
  assert.equal(matches(qris(23), activeBookingFilter(NOW)), true);
  assert.equal(matches(qris(25), activeBookingFilter(NOW)), false);
});

test("bukti hanya bisa diunggah saat belum unggah atau ditolak, sebelum batasnya", () => {
  const allowed = (doc) => matches(doc, { $or: uploadClauses(NOW) });
  assert.equal(allowed(qris(23)), true);
  assert.equal(allowed(qris(25)), false);
  assert.equal(allowed(qris(1, { qris: { status: "menunggu" } })), false);
  assert.equal(allowed(qris(100, { qris: { status: "ditolak", batas_unggah_ulang: ago(-1) } })), true);
  assert.equal(allowed(qris(100, { qris: { status: "ditolak", batas_unggah_ulang: ago(1) } })), false);
  assert.equal(allowed(ipaymu(1)), false);
});

test("pesanan terbengkalai dihitung untuk kedua metode, yang menunggu verifikasi tidak", () => {
  delete process.env.PAYMENT_EXPIRY_HOURS;
  const abandoned = (doc) => matches(doc, { $or: abandonedClauses(NOW) });
  assert.equal(abandoned(ipaymu(1)), false);
  assert.equal(abandoned(ipaymu(3)), true);
  assert.equal(abandoned(ipaymu(25)), false, "di luar jendela 24 jam");
  assert.equal(abandoned(ipaymu(1, { status_pembayaran: "cancelled" })), true);
  assert.equal(abandoned(qris(3)), false, "masih dalam batas 24 jam");
  assert.equal(abandoned(qris(25)), true);
  assert.equal(abandoned(qris(47)), true);
  assert.equal(abandoned(qris(49)), false);
  assert.equal(abandoned(qris(100, { qris: { status: "menunggu" } })), false);
  assert.equal(abandoned(qris(100, { qris: { status: "ditolak", batas_unggah_ulang: ago(1) } })), true);
  assert.equal(abandoned(qris(100, { qris: { status: "ditolak", batas_unggah_ulang: ago(25) } })), false);
  assert.equal(abandoned(qris(3, { qris: { status: "menunggu" }, status_pembayaran: "paid" })), false);
});

test("setiap klausa tahan adalah pesanan pending", () => {
  for (const clause of pendingHoldClauses(NOW)) assert.equal(clause.status_pembayaran, "pending");
});
