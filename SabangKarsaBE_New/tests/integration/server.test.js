// Menyalakan server asli (index.js) dengan MongoDB sungguhan, lalu menyerangnya dari luar.
// iPaymu, email, dan Cloudinary diganti server tiruan di komputer ini.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const ROOT = path.resolve(__dirname, "../..");
const VA = "0000001234567890";
const API_KEY = "SANDBOX-TEST-KEY";
const JWT_SECRET = "rahasia-uji-server";
const DB = `sabang_server_${crypto.randomUUID().slice(0, 8)}`;

const hmac = (data, key) => crypto.createHmac("sha256", key).update(data).digest("hex");
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });

async function until(check, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error(`Menunggu terlalu lama: ${what}`);
}

// ---- iPaymu tiruan: menolak permintaan yang tanda tangannya salah ----
const ipaymu = { payments: [], badSignatures: 0 };
const ipaymuServer = http.createServer(async (req, res) => {
  const body = (await readBody(req)).toString();
  const expected = hmac(`POST:${VA}:${sha256(body)}:${API_KEY}`, API_KEY);
  if (req.headers.va !== VA || req.headers.signature !== expected) {
    ipaymu.badSignatures += 1;
    res.writeHead(401).end(JSON.stringify({ Status: 401, Message: "unauthorized signature" }));
    return;
  }
  const input = JSON.parse(body);
  const reply = (Data) => res.writeHead(200).end(JSON.stringify({ Status: 200, Success: true, Data }));
  const view = (payment) => ({
    TransactionId: payment.trxId,
    ReferenceId: payment.input.referenceId,
    SessionId: payment.sessionId,
    Amount: Number(payment.input.price[0]),
    Fee: 4000,
    Status: payment.status,
  });

  if (req.url.endsWith("/payment")) {
    const trxId = 1000 + ipaymu.payments.length;
    const payment = { input, trxId, sessionId: `SES-${trxId}`, status: 0 };
    ipaymu.payments.push(payment);
    return reply({ SessionID: payment.sessionId, Url: `https://sandbox.ipaymu.com/payment/${payment.sessionId}` });
  }
  if (req.url.endsWith("/transaction")) {
    const payment = ipaymu.payments.find((p) => String(p.trxId) === input.transactionId);
    return payment ? reply(view(payment)) : res.writeHead(404).end(JSON.stringify({ Status: 404 }));
  }
  if (req.url.endsWith("/history")) {
    return reply({ Transaction: ipaymu.payments.map(view), Pagination: { total_pages: 1 } });
  }
  res.writeHead(404).end("{}");
});

// ---- SMTP tiruan ----
const mails = [];
const smtpServer = net.createServer((socket) => {
  let buffer = "";
  let data = null;
  socket.write("220 uji\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (data !== null) {
        if (line === ".") {
          mails.push(data.replace(/=\n/g, "").replace(/=3D/g, "="));
          data = null;
          socket.write("250 ok\r\n");
        } else data += `${line.replace(/^\./, "")}\n`; // titik awal baris digandakan SMTP
      } else if (/^EHLO/i.test(line)) socket.write("250-uji\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH/i.test(line)) socket.write("235 ok\r\n");
      else if (/^DATA/i.test(line)) {
        data = "";
        socket.write("354 lanjut\r\n");
      } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    }
  });
  socket.on("error", () => {});
});

// ---- Cloudinary tiruan ----
const uploads = [];
const cloudinaryServer = http.createServer(async (req, res) => {
  const body = (await readBody(req)).toString("latin1");
  res.setHeader("Content-Type", "application/json");
  if (!req.url.includes("/upload")) return res.end(JSON.stringify({ status: "ok" }));
  const type = /name="type"\r\n\r\nauthenticated/.test(body) ? "authenticated" : "upload";
  const id = `sabangkarsa/uji/berkas${uploads.length}`;
  uploads.push({ type });
  res.end(
    JSON.stringify({
      public_id: id,
      bytes: 10,
      secure_url: `https://res.cloudinary.com/test-cloud/image/${type}/v1700000000/${id}.jpg`,
    })
  );
});

// ---- Server asli ----
let app;
let base;
let logs = "";
let env;
let workdir;

async function startServer() {
  app = spawn(process.execPath, [path.join(ROOT, "index.js")], { cwd: workdir, env });
  app.stdout.on("data", (chunk) => (logs += chunk));
  app.stderr.on("data", (chunk) => (logs += chunk));
  await until(async () => {
    const health = await fetch(`${base}/health`).then((r) => r.json()).catch(() => null);
    return health?.database === "connected";
  }, `server menyala\n${logs}`);
}

async function stopServer() {
  if (!app || app.exitCode !== null) return;
  const closed = new Promise((resolve) => app.once("close", resolve));
  app.kill();
  await closed;
}

before(async () => {
  if (!URI) return;
  const [ipaymuPort, smtpPort, cloudPort] = await Promise.all([ipaymuServer, smtpServer, cloudinaryServer].map(listen));
  const probe = http.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  // Folder kosong: .env asli milik pengembang tidak ikut terbaca.
  workdir = fs.mkdtempSync(path.join(os.tmpdir(), "sabang-uji-"));
  env = {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    PORT: String(port),
    MONGO_URI: `${URI.replace(/\/$/, "")}/${DB}`,
    JWT_SECRET,
    GOOGLE_CLIENT_ID: "uji",
    GOOGLE_CLIENT_SECRET: "uji",
    FRONTEND_URL: "https://www.sabangkarsa.com",
    IPAYMU_VA: VA,
    IPAYMU_API_KEY: API_KEY,
    IPAYMU_BASE_URL: `http://127.0.0.1:${ipaymuPort}/api/v2`,
    IPAYMU_NOTIFY_URL: `${base}/api/payments/ipaymu/notify`,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtpPort),
    SMTP_USER: "halo@sabang.test",
    SMTP_PASS: "uji",
    CLOUDINARY_URL: `cloudinary://kunci:rahasia@test-cloud?upload_prefix=http://127.0.0.1:${cloudPort}`,
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    CLOUDINARY_API_KEY: "kunci",
    CLOUDINARY_API_SECRET: "rahasia",
  };
  await startServer();
  await mongoose.connect(env.MONGO_URI);
});

after(async () => {
  if (!URI) return;
  await stopServer();
  if (process.env.SERVER_LOG) fs.writeFileSync(process.env.SERVER_LOG, logs);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  [ipaymuServer, smtpServer, cloudinaryServer].forEach((server) => server.close());
  fs.rmSync(workdir, { recursive: true, force: true });
});

async function call(method, url, { cookie, token, body, headers = {}, raw } = {}) {
  const response = await fetch(base + url, {
    method,
    redirect: "manual",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await response.text();
  let json = text;
  try {
    json = JSON.parse(text);
  } catch {
    // bukan JSON
  }
  return { status: response.status, body: json, headers: response.headers };
}

const sessionOf = (res) => res.headers.get("set-cookie").split(";")[0];

async function account(name, { role, verify = true } = {}) {
  const email = `${name}@sabang.test`;
  const res = await call("POST", "/api/auth/register", {
    body: { name, email, password: "rahasia123", role: "admin", emailVerified: true },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const user = { id: res.body.user.id, email, cookie: sessionOf(res), setCookie: res.headers.get("set-cookie") };
  if (verify) await confirmEmail(email);
  if (role) {
    await mongoose.connection.collection("users").updateOne({ email }, { $set: { role } });
    const login = await call("POST", "/api/auth/login", { body: { email, password: "rahasia123" } });
    user.cookie = sessionOf(login);
  }
  return user;
}

async function verificationToken(email) {
  const mail = await until(() => mails.find((m) => m.includes(email)), `email untuk ${email}`);
  return new URL(mail.match(/https:\/\/\S+verify-email\?token=\S+/)[0]).searchParams.get("token");
}

async function confirmEmail(email) {
  const token = await verificationToken(email);
  const res = await call("POST", "/api/auth/verify-email", {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    raw: new URLSearchParams({ token }).toString(),
  });
  assert.equal(res.status, 200);
}

// Notifikasi persis seperti yang dikirim iPaymu: formulir bertanda tangan di header.
function notify(payment, { signWith = VA, claim = {} } = {}) {
  const fields = {
    trx_id: String(payment.trxId),
    status: "berhasil",
    status_code: "1",
    reference_id: payment.input.referenceId,
    sid: payment.sessionId,
    ...claim,
  };
  const canonical = { ...fields, trx_id: Number(fields.trx_id), status_code: Number(fields.status_code), additional_info: [] };
  const sorted = Object.fromEntries(Object.keys(canonical).sort((a, b) => a.localeCompare(b)).map((k) => [k, canonical[k]]));
  return call("POST", "/api/payments/ipaymu/notify", {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Signature": hmac(JSON.stringify(sorted).replace(/\//g, "\\/"), signWith),
    },
    raw: new URLSearchParams(fields).toString(),
  });
}

function multipart(fields, files) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const [key, name, type] of files) form.append(key, new Blob([Buffer.from("isi")], { type }), name);
  return form;
}

const state = {};
const DATES = { tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04" };
const statusOf = async (id) =>
  (await mongoose.connection.collection("bookingrentals").findOne({ _id: new mongoose.Types.ObjectId(id) }))
    .status_pembayaran;

// Tes berurutan: tiap langkah memakai data dari langkah sebelumnya.

test("daftar: role admin yang diselipkan diabaikan, cookie terlindung", { skip }, async () => {
  state.buyer = await account("pembeli", { verify: false });

  assert.match(state.buyer.setCookie, /HttpOnly/);
  assert.match(state.buyer.setCookie, /Secure/);
  assert.match(state.buyer.setCookie, /SameSite=Lax/);
  const saved = await mongoose.connection.collection("users").findOne({ email: state.buyer.email });
  assert.equal(saved.role, "buyer");
  assert.equal(saved.emailVerified, false);
});

test("email harus diverifikasi sebelum memesan", { skip }, async () => {
  const blocked = await call("POST", "/api/booking/rental", { cookie: state.buyer.cookie, body: {} });
  assert.equal(blocked.status, 403);

  const token = await verificationToken(state.buyer.email);
  await call("GET", `/api/auth/verify-email?token=${token}`);
  const stillBlocked = await call("POST", "/api/booking/rental", { cookie: state.buyer.cookie, body: {} });
  assert.equal(stillBlocked.status, 403, "membuka tautan saja belum cukup");

  await confirmEmail(state.buyer.email);
  const allowed = await call("POST", "/api/booking/rental", { cookie: state.buyer.cookie, body: {} });
  assert.equal(allowed.status, 400);
});

test("tanpa sesi atau dengan token palsu, tidak ada yang terbuka", { skip }, async () => {
  const claims = { id: state.buyer.id, role: "admin" };
  const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.`;
  const forged = jwt.sign(claims, "tebakan");
  const expired = jwt.sign({ ...claims, exp: 1 }, JWT_SECRET);

  assert.equal((await call("GET", "/api/admin/users")).status, 401);
  for (const token of [unsigned, forged, expired]) {
    assert.equal((await call("GET", "/api/admin/users", { token })).status, 403);
  }
});

test("pembeli tidak bisa memakai satu pun fungsi admin atau penjual", { skip }, async () => {
  const { cookie, id } = state.buyer;
  const someId = "65f0000000000000000000aa";
  for (const [method, url, body] of [
    ["GET", "/api/admin/users"],
    ["GET", "/admin/users"],
    ["GET", "/api/admin/pembayaran-bermasalah"],
    ["GET", "/api/admin/ip"],
    ["GET", "/api/auth/users"],
    ["PUT", `/api/admin/users/${id}/role`, { role: "admin" }],
    ["PUT", `/api/admin/verifikasi/${someId}/status`, { status: "approved" }],
    ["GET", `/api/admin/verifikasi/${someId}/dokumen/ktp`],
    ["GET", "/api/booking/rental"],
    ["GET", "/api/booking/tour-guide"],
    ["PUT", `/api/booking/penginapan/${someId}/payment-status`, { status_pembayaran: "paid" }],
    ["PUT", `/api/booking/rental/${someId}/payment-status`, { status_pembayaran: "paid" }],
    ["PATCH", `/api/booking/tour-guide/${someId}/status`, { status_pembayaran: "paid" }],
    ["POST", "/api/rental", { name: "x" }],
    ["POST", "/api/penginapan", { nama: "x" }],
    ["POST", "/api/tourguides", { name: "x" }],
    ["POST", "/api/paket", { nama: "x" }],
  ]) {
    const res = await call(method, url, { cookie, body });
    assert.equal(res.status, 403, `${method} ${url} -> ${res.status}`);
  }
});

test("pengajuan penjual: dokumen tertutup, disetujui admin, baru bisa menjual", { skip }, async () => {
  state.seller = await account("penjual");
  state.admin = await account("pengelola", { role: "admin" });

  const files = [["npwp", "n.jpg", "image/jpeg"], ["ktp", "k.jpg", "image/jpeg"], ["dokumenBisnis", "d.jpg", "image/jpeg"]];
  const applied = await call("POST", "/api/verifikasi", {
    cookie: state.seller.cookie,
    raw: multipart({ no_rekening: "123", nama_rekening: "Penjual" }, files),
  });
  assert.ok(applied.status < 300, `${applied.status} ${JSON.stringify(applied.body)}`);
  assert.deepEqual(uploads.map((u) => u.type), ["authenticated", "authenticated", "authenticated"]);
  assert.doesNotMatch(JSON.stringify(applied.body), /cloudinary/);

  const list = await call("GET", "/api/admin/users", { cookie: state.admin.cookie });
  assert.doesNotMatch(JSON.stringify(list.body), /res\.cloudinary|\$2[aby]\$/);
  const application = await mongoose.connection.collection("verifikasisellers").findOne({});
  const reviewed = await call("PUT", `/api/admin/verifikasi/${application._id}/status`, {
    cookie: state.admin.cookie,
    body: { status: "approved" },
  });
  assert.equal(reviewed.status, 200);

  // Token lama masih berbunyi "buyer", tetapi role dibaca dari database.
  const created = await call("POST", "/api/rental", {
    cookie: state.seller.cookie,
    raw: multipart(
      { name: "Motor", type: "motor", harga: "100000", namaPenyedia: "Penjual", no_telepon: "08", penyedia: state.buyer.id },
      [["gambar", "m.jpg", "image/jpeg"]]
    ),
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  state.rental = created.body._id;
  assert.equal(created.body.penyedia._id, state.seller.id);
});

test("orang yang bukan penjual tidak bisa membuat server mengunggah apa pun", { skip }, async () => {
  const before = uploads.length;
  const res = await call("POST", "/api/rental", {
    cookie: state.buyer.cookie,
    raw: multipart({ name: "x" }, [["gambar", "m.jpg", "image/jpeg"]]),
  });

  assert.equal(res.status, 403);
  assert.equal(uploads.length, before);
});

test("harga ditentukan server dan permintaan ke iPaymu bertanda tangan benar", { skip }, async () => {
  const res = await call("POST", "/api/booking/rental", {
    cookie: state.buyer.cookie,
    body: { rental: state.rental, ...DATES, totalHarga: 1, status_pembayaran: "paid", payment_id: "x", user: state.admin.id },
  });

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(ipaymu.badSignatures, 0);
  const [payment] = ipaymu.payments;
  assert.deepEqual(payment.input.price, ["300000"]);
  assert.equal(payment.input.feeDirection, "MERCHANT");
  assert.equal(payment.input.expired, 2);
  state.booking = res.body.booking._id;
  assert.equal(res.body.booking.status_pembayaran, "pending");
  assert.equal(res.body.booking.user, state.buyer.id);
});

test("notifikasi palsu tidak melunasi pesanan", { skip }, async () => {
  const [payment] = ipaymu.payments;

  // 1. tanda tangan salah  2. tanpa tanda tangan  3. tanda tangan sah tapi iPaymu bilang belum dibayar
  assert.equal((await notify(payment, { signWith: "bukan-va" })).status, 401);
  assert.equal((await call("POST", "/api/payments/ipaymu/notify", { body: { trx_id: "1000", status_code: 1 } })).status, 401);
  assert.equal((await notify(payment)).status, 200);

  assert.equal(await statusOf(state.booking), "pending");
});

test("alamat kembali dari halaman bayar tidak mengubah status", { skip }, async () => {
  const res = await call("GET", "/api/booking/rental/me?payment=success", { cookie: state.buyer.cookie });

  assert.equal(res.status, 200);
  assert.equal(await statusOf(state.booking), "pending");
});

test("setelah iPaymu membenarkan, pesanan lunas dan tidak bisa dibalik notifikasi lama", { skip }, async () => {
  const [payment] = ipaymu.payments;
  payment.status = 1;

  assert.equal((await notify(payment)).status, 200);
  assert.equal(await statusOf(state.booking), "paid");

  payment.status = -2; // notifikasi kedaluwarsa yang datang belakangan
  await notify(payment);
  payment.status = 1;
  assert.equal(await statusOf(state.booking), "paid");
});

test("transaksi lunas milik sendiri tidak bisa dipakai melunasi pesanan lain", { skip }, async () => {
  const second = await call("POST", "/api/booking/rental", {
    cookie: state.buyer.cookie,
    body: { rental: state.rental, tanggalMulai: "2027-04-01", tanggalSelesai: "2027-04-02" },
  });
  state.second = second.body.booking._id;

  await notify(ipaymu.payments[0], { claim: { reference_id: `RNT-${state.second}`, sid: ipaymu.payments[1].sessionId } });

  assert.equal(await statusOf(state.second), "pending");
});

test("orang lain tidak bisa melihat atau membatalkan pesanan penginapan", { skip }, async () => {
  const place = await mongoose.connection.collection("penginapans").insertOne({
    nama: "Pondok",
    hargaPerMalam: 200000,
    jumlahKamarTersedia: 1,
    penyedia: new mongoose.Types.ObjectId(state.seller.id),
  });
  const made = await call("POST", "/api/booking/penginapan", {
    cookie: state.buyer.cookie,
    body: { penginapan: String(place.insertedId), check_in_date: "2027-05-01", check_out_date: "2027-05-02", jumlah_kamar: 1 },
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const other = await account("pengintip");
  const url = `/api/booking/penginapan/${made.body.booking._id}`;

  assert.equal((await call("GET", url, { cookie: other.cookie })).status, 403);
  assert.equal((await call("DELETE", url, { cookie: other.cookie })).status, 403);
  assert.deepEqual((await call("GET", "/api/booking/penginapan", { cookie: other.cookie })).body, []);
  assert.equal((await call("PUT", `/api/rental/${state.rental}`, { cookie: other.cookie, body: { harga: 1 } })).status, 403);
});

test("server yang baru bangun menemukan pembayaran yang notifikasinya hilang", { skip }, async () => {
  ipaymu.payments[1].status = 1; // dibayar saat server mati
  await stopServer();

  await startServer();

  await until(async () => (await statusOf(state.second)) === "paid", "cek ulang setelah menyala");
});

test("tebak kata sandi dihentikan", { skip }, async () => {
  const guess = () => call("POST", "/api/auth/login", { body: { email: state.admin.email, password: "salah-terus" } });
  for (let i = 0; i < 10; i += 1) assert.equal((await guess()).status, 400);

  assert.equal((await guess()).status, 429);
});

test("situs lain tidak diberi izin membaca jawaban", { skip }, async () => {
  const evil = await call("GET", "/api/token", { headers: { Origin: "https://jahat.example" } });
  const lookalike = await call("GET", "/api/token", { headers: { Origin: "https://sabangkarsa.com.jahat.example" } });
  const own = await call("GET", "/api/token", { headers: { Origin: "https://www.sabangkarsa.com" } });

  assert.equal(evil.headers.get("access-control-allow-origin"), null);
  assert.equal(lookalike.headers.get("access-control-allow-origin"), null);
  assert.equal(own.headers.get("access-control-allow-origin"), "https://www.sabangkarsa.com");
  assert.ok(own.headers.get("strict-transport-security"));
  assert.equal(own.headers.get("x-content-type-options"), "nosniff");
});

test("input rusak dijawab wajar tanpa membocorkan isi server", { skip }, async () => {
  const json = { "Content-Type": "application/json" };
  const attempts = [
    [400, await call("POST", "/api/auth/login", { headers: json, raw: "{rusak" })],
    [413, await call("POST", "/api/auth/login", { headers: json, raw: JSON.stringify({ email: "a".repeat(200000) }) })],
    [400, await call("GET", "/api/rental/bukan-id")],
    [400, await call("GET", "/api/penginapan/bukan-id")],
    [400, await call("POST", "/api/rental", { cookie: state.seller.cookie, raw: multipart({}, [["salah_kolom", "a.jpg", "image/jpeg"]]) })],
  ];
  for (const [status, res] of attempts) {
    assert.equal(res.status, status, JSON.stringify(res.body));
    assert.doesNotMatch(JSON.stringify(res.body), /at |node_modules|CastError|SyntaxError|MulterError|mongodb/);
  }
});

test("endpoint lama dan dokumentasi API tidak terbuka", { skip }, async () => {
  for (const [method, url] of [
    ["POST", "/api/payments/create-invoice"],
    ["POST", "/api/payments/webhook"],
    ["POST", "/api/booking/rental/midtrans/callback"],
    ["POST", "/api/booking/penginapan/midtrans/callback"],
    ["GET", "/api-docs/"],
  ]) {
    assert.equal((await call(method, url, { body: method === "POST" ? {} : undefined })).status, 404, url);
  }
});

// Paling akhir, karena menghabiskan jatah permintaan.
test("batas permintaan tidak bisa dihindari dengan membuang awalan /api", { skip }, async () => {
  const statuses = [];
  for (let i = 0; i < 520; i += 1) statuses.push((await call("GET", "/rental")).status);

  assert.ok(statuses.includes(429), "alamat tanpa /api tidak dibatasi");
  assert.equal((await call("GET", "/health")).status, 200, "pemeriksaan kesehatan tetap boleh");
});
