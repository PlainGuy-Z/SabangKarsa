// Alat bantu tes: server kecil di port acak, token uji, dan iPaymu tiruan.
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");

// Tes tidak boleh membaca .env asli atau menghubungi layanan luar.
require("dotenv").config = () => ({ parsed: {} });
require("cloudinary").v2.api.ping = async () => ({ status: "ok" });

process.env.JWT_SECRET = "test-secret";
Object.assign(process.env, {
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: "test-secret",
  IPAYMU_VA: "0000001234567890",
  IPAYMU_API_KEY: "SANDBOX-TEST-KEY",
  IPAYMU_NOTIFY_URL: "https://example.test/api/payments/ipaymu/notify",
  FRONTEND_URL: "https://example.test",
  IPAYMU_BASE_URL: "https://sandbox.ipaymu.com/api/v2",
});

const realFetch = global.fetch;
global.fetch = async () => {
  throw new Error("tes tidak boleh memanggil jaringan luar");
};

const USER = { id: "65f000000000000000000001", role: "buyer", email: "pembeli@example.test", name: "Pembeli" };

const tokenFor = (overrides = {}) => jwt.sign({ ...USER, ...overrides }, process.env.JWT_SECRET);

async function serve(t, mountPath, router) {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use(mountPath, router);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}${mountPath}`;

  return async (method, path, { token, body, headers = {}, raw } = {}) => {
    const response = await realFetch(base + path, {
      method,
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    const cookie = response.headers.get("set-cookie");
    const location = response.headers.get("location");
    const cacheControl = response.headers.get("cache-control");
    return {
      status: response.status,
      body: json,
      ...(cookie ? { cookie } : {}),
      ...(location ? { location } : {}),
      ...(cacheControl ? { cacheControl } : {}),
    };
  };
}

// Mengganti panggilan keluar ke iPaymu; mengembalikan daftar isi permintaan.
function fakeIpaymu(t, answer) {
  const sent = [];
  t.mock.method(global, "fetch", async (url, options) => {
    sent.push({ url, body: JSON.parse(options.body) });
    const { status = 200, payload } = answer(url);
    return { ok: status < 400, status, json: async () => payload };
  });
  return sent;
}

const paymentPage = () => ({
  payload: { Status: 200, Data: { SessionID: "SESSION-1", Url: "https://sandbox.ipaymu.com/payment/SESSION-1" } },
});

// Pengaturan pembayaran tiruan; null berarti belum pernah diatur (iPaymu).
function fakeSettings(t, settings = null) {
  t.mock.method(require("../models/PengaturanPembayaran"), "findById", async () => settings);
}

// Kunci pemesanan di memori, meniru _id unik MongoDB.
function fakeLocks(t) {
  fakeSettings(t); // setiap pemesanan membaca pengaturan; tanpa ini tes menunggu database
  const Lock = require("../models/Lock");
  const locks = new Map();
  t.mock.method(Lock, "create", async ({ _id, owner }) => {
    if (locks.has(_id)) throw Object.assign(new Error("duplikat"), { code: 11000 });
    locks.set(_id, owner);
  });
  t.mock.method(Lock, "deleteOne", async ({ _id, owner }) => {
    // Tanpa owner berarti pembersihan kunci basi; kunci tiruan tidak pernah basi.
    if (owner && locks.get(_id) === owner) locks.delete(_id);
  });
  return locks;
}

function fakePendingCount(t, perType) {
  for (const name of ["Booking", "BookingRental", "BookingTourGuide"]) {
    t.mock.method(require(`../models/${name}`), "countDocuments", async () => perType);
  }
}

// Role akun menurut database; null berarti akunnya sudah tidak ada.
function fakeAccount(t, role) {
  return t.mock.method(require("../models/User"), "findById", () => ({
    select: async () => (role ? { role } : null),
  }));
}

module.exports = { USER, tokenFor, serve, fakeIpaymu, paymentPage, fakeLocks, fakeSettings, fakePendingCount, fakeAccount };
