// Nominal di dalam QR: harus persis total pesanan, dan tidak ada hal lain yang berubah.
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./helpers");

const { parseFields, readQris, withAmount, QrisError, MAX_AMOUNT } = require("../utils/qris");
const { decodeQr, qrDataUrl } = require("../utils/qris-image");
const { gopayLike } = require("./qris-fixtures");

// CRC dihitung dengan cara lain (tabel), agar tidak sekadar memeriksa dirinya sendiri.
const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n << 8;
  for (let i = 0; i < 8; i += 1) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
  return c & 0xffff;
});
const crc = (text) =>
  [...Buffer.from(text)].reduce((c, byte) => ((c << 8) ^ TABLE[((c >> 8) ^ byte) & 0xff]) & 0xffff, 0xffff)
    .toString(16).toUpperCase().padStart(4, "0");

const map = (text) => Object.fromEntries(parseFields(text).map((f) => [f.tag, f.value]));

function expectOnlyAmount(source, amount) {
  const result = withAmount(source, amount);
  const before = map(source);
  const after = map(result);
  assert.equal(after["54"], String(amount), `nominal ${amount}`);
  assert.equal(after["01"], "12");
  assert.equal(result.slice(-4), crc(result.slice(0, -4)), `CRC ${amount}`);
  for (const tag of Object.keys(after)) {
    if (!["01", "54", "63"].includes(tag)) assert.equal(after[tag], before[tag], `tag ${tag} pada ${amount}`);
  }
  assert.deepEqual(Object.keys(after).filter((t) => t !== "54"), Object.keys(before));
  assert.deepEqual(parseFields(result).map((f) => f.tag), [...parseFields(result).map((f) => f.tag)].sort());
  return result;
}

test("batas QRIS per transaksi Rp10.000.000", () => {
  assert.equal(MAX_AMOUNT, 10_000_000);
});

test("setiap nominal tertulis persis, penerima tidak berubah", () => {
  const source = gopayLike();
  const edges = [1, 9, 10, 99, 100, 999, 1000, 9999, 10_000, 99_999, 100_000, 200_000, 999_999, 1_000_000,
    1_200_000, 9_999_999, MAX_AMOUNT];
  // Deret acak yang bisa diulang: ribuan nominal lain di seluruh rentang.
  let seed = 7;
  const random = Array.from({ length: 3000 }, () => 1 + ((seed = (seed * 48271) % 2147483647) % MAX_AMOUNT));
  for (const amount of [...edges, ...random]) expectOnlyAmount(source, amount);
});

test("nominal di luar rentang atau bukan bilangan bulat ditolak", () => {
  for (const amount of [0, -1, -200000, 0.5, 200000.5, MAX_AMOUNT + 1, 21_000_000, 1e13, Number.NaN,
    Number.POSITIVE_INFINITY, "200000", null, undefined, [200000]]) {
    assert.throws(() => withAmount(gopayLike(), amount), QrisError, String(amount));
  }
});

test("gambar QR yang dibuat terbaca kembali dengan nominal yang sama", async () => {
  for (const amount of [1, 1000, 200_000, 1_234_567, MAX_AMOUNT]) {
    const url = await qrDataUrl(withAmount(gopayLike(), amount));
    const text = decodeQr(Buffer.from(url.split(",")[1], "base64"));
    assert.equal(map(text)["54"], String(amount));
    readQris(text);
  }
});

test("menanam dua kali tidak menumpuk nominal", () => {
  const twice = withAmount(withAmount(gopayLike(), 5000), 7000);
  assert.equal(parseFields(twice).filter((f) => f.tag === "54").length, 1);
  assert.equal(map(twice)["54"], "7000");
});
