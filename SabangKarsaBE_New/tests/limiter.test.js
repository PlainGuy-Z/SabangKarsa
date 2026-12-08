const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { tokenFor, serve, fakeAccount: fakeRole } = require("./helpers");
const bcrypt = require("bcryptjs");

const User = require("../models/User");

// Aplikasi kecil yang alamat IP pemanggilnya bisa diatur dari tes.
async function authServer(t) {
  const router = express.Router();
  router.use((req, res, next) => {
    Object.defineProperty(req, "ip", { value: req.headers["x-test-ip"] || "10.0.0.1", configurable: true });
    next();
  });
  router.use(require("../routes/authRoutes"));
  const call = await serve(t, "/auth", router);
  return (email, ip, password = "salah-sekali") =>
    call("POST", "/login", { body: { email, password }, headers: ip ? { "X-Test-Ip": ip } : {} });
}

async function fakeAccount(t) {
  const password = await bcrypt.hash("benar-sekali", 4);
  t.mock.method(User, "findOne", async () => ({ _id: "65f000000000000000000001", role: "buyer", name: "x", password }));
}

test("tebakan kata sandi dibatasi tanpa mengunci akun lain di IP yang sama", async (t) => {
  await fakeAccount(t);
  const login = await authServer(t);

  for (let i = 0; i < 10; i += 1) assert.equal((await login("korban@a.test")).status, 400);

  assert.equal((await login("korban@a.test")).status, 429);
  assert.equal((await login("KORBAN@a.test ")).status, 429, "huruf besar tidak menghindari batas");
  assert.equal((await login("orang-lain@a.test")).status, 400);
});

test("berganti-ganti IP tidak membuka tebakan tanpa batas pada satu akun", async (t) => {
  await fakeAccount(t);
  const login = await authServer(t);

  for (let i = 0; i < 30; i += 1) {
    assert.equal((await login("sasaran@a.test", `10.1.0.${i}`)).status, 400, String(i));
  }
  assert.equal((await login("sasaran@a.test", "10.9.9.9")).status, 429);
});

test("login yang berhasil tidak dihitung", async (t) => {
  await fakeAccount(t);
  const login = await authServer(t);

  for (let i = 0; i < 15; i += 1) {
    assert.equal((await login("rajin@a.test", "10.2.0.1", "benar-sekali")).status, 200);
  }
});

test("admin bisa memeriksa alamat IP yang dilihat server", async (t) => {
  fakeRole(t, "admin");
  const call = await serve(t, "/admin", require("../routes/adminUserRoutes"));

  const denied = await call("GET", "/ip", { token: tokenFor() });
  const res = await call("GET", "/ip", {
    token: tokenFor({ role: "admin" }),
    headers: { "X-Forwarded-For": "203.0.113.5, 198.51.100.7" },
  });

  assert.equal(denied.status, 403);
  assert.equal(res.status, 200);
  assert.equal(res.body.forwardedFor, "203.0.113.5, 198.51.100.7");
  assert.ok(res.body.ip);
});
