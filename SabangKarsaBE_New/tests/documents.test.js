const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeAccount } = require("./helpers");
const cloudinary = require("cloudinary").v2;

const User = require("../models/User");
const VerifikasiSeller = require("../models/VerifikasiSeller");

const ID = "65f0000000000000000000dd";
const stored = (field, type = "authenticated") =>
  `https://res.cloudinary.com/test-cloud/image/${type}/s--AbC_1-x--/v1700000000/sabangkarsa/verifikasi/${field}123.jpg`;
const record = () => ({
  _id: ID,
  user: "65f0000000000000000000ee",
  status: "pending",
  npwp: stored("npwp"),
  ktp: stored("ktp"),
  dokumenBisnis: stored("bisnis"),
});

const open = async (t, { role = "admin", jenis = "ktp", id = ID } = {}) => {
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));
  return call("GET", `/verifikasi/${id}/dokumen/${jenis}`, { token: tokenFor({ role }) });
};

test("dokumen KTP/NPWP diunggah sebagai berkas tertutup", () => {
  const upload = require("../middleware/uploadVerifikasi");

  assert.equal(upload.storage.params.type, "authenticated");
});

test("admin mendapat tautan dokumen yang berlaku sebentar", async (t) => {
  fakeAccount(t, "admin");
  t.mock.method(VerifikasiSeller, "findById", async () => record());
  const before = Math.floor(Date.now() / 1000);

  const res = await open(t);

  assert.equal(res.status, 302);
  const link = new URL(res.location);
  assert.equal(link.hostname, "api.cloudinary.com");
  assert.equal(link.searchParams.get("public_id"), "sabangkarsa/verifikasi/ktp123");
  assert.equal(link.searchParams.get("type"), "authenticated");
  const expires = Number(link.searchParams.get("expires_at"));
  assert.ok(expires > before && expires <= before + 301);
});

test("selain admin tidak bisa membuka dokumen", async (t) => {
  const find = t.mock.method(VerifikasiSeller, "findById", async () => record());

  for (const role of ["buyer", "seller"]) {
    assert.equal((await open(t, { role })).status, 403, role);
  }
  assert.equal(find.mock.callCount(), 0);
});

test("hanya tiga jenis dokumen yang bisa diminta", async (t) => {
  fakeAccount(t, "admin");
  t.mock.method(VerifikasiSeller, "findById", async () => ({ ...record(), no_rekening: "123" }));

  assert.equal((await open(t, { jenis: "no_rekening" })).status, 400);
  assert.equal((await open(t, { id: "abc" })).status, 400);
});

test("daftar pengguna untuk admin tidak memuat tautan dokumen", async (t) => {
  fakeAccount(t, "admin");
  t.mock.method(User, "find", () => ({
    select: async () => [{ _id: { toString: () => record().user }, toObject: () => ({ name: "x" }) }],
  }));
  t.mock.method(VerifikasiSeller, "find", () => ({ lean: async () => [record()] }));
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));

  const res = await call("GET", "/users", { token: tokenFor({ role: "admin" }) });

  assert.equal(res.status, 200);
  assert.equal(res.body.users[0].verifikasi.status, "pending");
  assert.doesNotMatch(JSON.stringify(res.body), /cloudinary/);
});

test("pemohon tidak menerima balik tautan dokumennya", async (t) => {
  const { ajukanVerifikasi } = require("../controllers/verifikasiSellerController");
  t.mock.method(VerifikasiSeller, "findOne", async () => null);
  t.mock.method(VerifikasiSeller, "create", async (doc) => doc);
  const res = { status() { return this; }, json(body) { this.body = body; } };
  const files = { npwp: [{ path: stored("n") }], ktp: [{ path: stored("k") }], dokumenBisnis: [{ path: stored("d") }] };

  await ajukanVerifikasi({ user: { id: record().user }, files, body: {} }, res);

  assert.doesNotMatch(JSON.stringify(res.body), /cloudinary/);
});

test("dokumen lama yang publik dipindah ke tertutup hanya bila diminta", async (t) => {
  const { secureDocuments } = require("../scripts/secure-verification-docs");
  const doc = { ...record(), ktp: stored("ktp", "upload"), saved: 0, async save() { this.saved += 1; } };
  t.mock.method(VerifikasiSeller, "find", async () => [doc]);
  const rename = t.mock.method(cloudinary.uploader, "rename", async () => ({ secure_url: stored("ktp") }));

  assert.equal(await secureDocuments({ apply: false, log: () => {} }), 1);
  assert.equal(rename.mock.callCount(), 0);

  await secureDocuments({ apply: true, log: () => {} });

  const [from, to, options] = rename.mock.calls[0].arguments;
  assert.equal(from, "sabangkarsa/verifikasi/ktp123");
  assert.equal(to, from);
  assert.deepEqual(options, { resource_type: "image", type: "upload", to_type: "authenticated", invalidate: true });
  assert.equal(doc.ktp, stored("ktp"));
  assert.equal(doc.saved, 1);
});
