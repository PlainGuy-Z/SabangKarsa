// Membaca parameter halaman dan menyusun jawaban daftar.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parsePaging, pageResult, searchPattern } = require("../utils/pagination");

test("tanpa parameter page, daftar tidak dipotong", () => {
  assert.equal(parsePaging({}), null);
  assert.equal(parsePaging({ limit: "10" }), null);
});

test("page dan limit dibatasi ke nilai yang masuk akal", () => {
  for (const [query, expected] of [
    [{ page: "3", limit: "20" }, { page: 3, limit: 20, skip: 40 }],
    [{ page: "1" }, { page: 1, limit: 10, skip: 0 }],
    [{ page: "0", limit: "0" }, { page: 1, limit: 10, skip: 0 }],
    [{ page: "-4", limit: "-1" }, { page: 1, limit: 1, skip: 0 }],
    [{ page: "abc", limit: "9999" }, { page: 1, limit: 50, skip: 0 }],
    [{ page: ["2", "3"], limit: { $gt: "" } }, { page: 1, limit: 10, skip: 0 }],
  ]) {
    assert.deepEqual(parsePaging(query), expected, JSON.stringify(query));
  }
});

test("halaman raksasa tidak membuat lompatan yang ditolak database", () => {
  const { skip } = parsePaging({ page: "1e30", limit: "50" });
  assert.ok(Number.isSafeInteger(skip));
});

test("jawaban menyertakan jumlah total dan jumlah halaman", () => {
  assert.deepEqual(pageResult(["a"], { page: 2, limit: 10 }, 21), {
    data: ["a"], page: 2, limit: 10, total: 21, totalPages: 3,
  });
  assert.equal(pageResult([], { page: 1, limit: 10 }, 0).totalPages, 1);
});

test("kata pencarian dipakai sebagai teks biasa, bukan pola", () => {
  const pattern = searchPattern("  (a+)+.* ");
  assert.ok(pattern.test("x (A+)+.* y"));
  assert.ok(!pattern.test("aaaaaaaa"));
});

test("pencarian kosong, bukan teks, atau terlalu panjang ditangani", () => {
  for (const value of [undefined, "", "   ", ["a"], { $ne: null }]) {
    assert.equal(searchPattern(value), null, JSON.stringify(value));
  }
  assert.equal(searchPattern("a".repeat(500)).source.length, 100);
});
