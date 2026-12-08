const { test } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeAccount } = require("./helpers");

const User = require("../models/User");
const VerifikasiSeller = require("../models/VerifikasiSeller");

const ID = "65f0000000000000000000dd";
const SELLER = "65f0000000000000000000ee";

test("pendaftaran langsung sebagai penjual atau admin tetap menjadi pembeli", async (t) => {
  t.mock.method(User, "findOne", async () => null);
  const create = t.mock.method(User, "create", async (doc) => ({ _id: USER.id, ...doc }));
  const call = await serve(t, "/auth", require("../routes/authRoutes"));

  for (const role of ["seller", "admin", undefined]) {
    const res = await call("POST", "/register", {
      body: { name: "x", email: `${role}@b.test`, password: "rahasia123", role },
    });
    assert.equal(res.status, 201, String(role));
    assert.equal(res.body.user.role, "buyer");
  }
  assert.deepEqual(create.mock.calls.map((c) => c.arguments[0].role), ["buyer", "buyer", "buyer"]);
});

function fakeReview(t, found = { _id: ID, user: SELLER }) {
  const update = t.mock.method(VerifikasiSeller, "findByIdAndUpdate", async (id, change) =>
    found ? { ...found, ...change } : null
  );
  const role = t.mock.method(User, "updateOne", async () => ({}));
  return { update, role };
}

const review = async (t, status, { role = "admin", id = ID } = {}) => {
  if (role === "admin") fakeAccount(t, role);
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));
  return call("PUT", `/verifikasi/${id}/status`, { token: tokenFor({ role }), body: { status } });
};

test("hanya admin yang bisa menyetujui penjual", async (t) => {
  const { update, role } = fakeReview(t);

  for (const who of ["buyer", "seller"]) {
    assert.equal((await review(t, "approved", { role: who })).status, 403, who);
  }
  assert.equal(update.mock.callCount(), 0);
  assert.equal(role.mock.callCount(), 0);
});

test("persetujuan menjadikan pemohon penjual", async (t) => {
  const { role } = fakeReview(t);

  const res = await review(t, "approved");

  assert.equal(res.status, 200);
  assert.deepEqual(role.mock.calls[0].arguments, [{ _id: SELLER, role: "buyer" }, { role: "seller" }]);
});

test("penolakan mencabut peran penjual, tidak menyentuh admin", async (t) => {
  const { role } = fakeReview(t);

  await review(t, "rejected");

  assert.deepEqual(role.mock.calls[0].arguments, [{ _id: SELLER, role: "seller" }, { role: "buyer" }]);
});

test("status atau id yang tidak sah ditolak", async (t) => {
  const { update } = fakeReview(t);

  assert.equal((await review(t, "pending")).status, 400);
  assert.equal((await review(t, "approved", { id: "abc" })).status, 400);
  assert.equal(update.mock.callCount(), 0);
});

test("pengajuan yang tidak ada dijawab 404", async (t) => {
  const { role } = fakeReview(t, null);

  assert.equal((await review(t, "approved")).status, 404);
  assert.equal(role.mock.callCount(), 0);
});

// ---- Pengajuan oleh pemohon ----

const files = { npwp: [{ path: "n" }], ktp: [{ path: "k" }], dokumenBisnis: [{ path: "d" }] };

async function submit(t, existing) {
  const { ajukanVerifikasi } = require("../controllers/verifikasiSellerController");
  const log = { saved: 0, created: 0 };
  const record = existing && { ...existing, async save() { log.saved += 1; } };
  t.mock.method(VerifikasiSeller, "findOne", async () => record);
  t.mock.method(VerifikasiSeller, "create", async (doc) => {
    log.created += 1;
    return doc;
  });
  const res = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };

  await ajukanVerifikasi({ user: USER, files, body: { no_rekening: "1", nama_rekening: "x" } }, res);
  return { res, log, record };
}

test("pengajuan yang ditolak boleh diajukan ulang", async (t) => {
  const { res, log, record } = await submit(t, { status: "rejected", catatan: "buram" });

  assert.equal(res.code, 201);
  assert.equal(log.saved, 1);
  assert.equal(record.status, "pending");
  assert.equal(record.ktp, "k");
});

test("pengajuan yang menunggu atau disetujui tidak bisa ditimpa", async (t) => {
  for (const status of ["pending", "approved"]) {
    const { res, log } = await submit(t, { status, ktp: "lama" });
    assert.equal(res.code, 400, status);
    assert.equal(log.saved + log.created, 0);
  }
});
