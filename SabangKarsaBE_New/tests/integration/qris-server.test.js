// Server asli (index.js) + MongoDB sungguhan: QRIS dari awal sampai lunas, dan ganti mode di tengah jalan.
// iPaymu dan Cloudinary diganti server tiruan di komputer ini.
// Jalankan: MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run test:db
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const mongoose = require("mongoose");
const { payload, qrPng } = require("../qris-fixtures");
const { decodeQr } = require("../../utils/qris-image");
const { parseFields } = require("../../utils/qris");

const URI = process.env.MONGO_TEST_URI;
const skip = !URI && "MONGO_TEST_URI belum diisi";
const ROOT = path.resolve(__dirname, "../..");
const VA = "0000001234567890";
const API_KEY = "SANDBOX-TEST-KEY";
const DB = `sabang_qris_${crypto.randomUUID().slice(0, 8)}`;
const HOUR = 60 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });

async function until(check, what, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error(`Menunggu terlalu lama: ${what}`);
}

const ipaymu = [];
const ipaymuServer = http.createServer(async (req, res) => {
  const input = JSON.parse((await readBody(req)).toString());
  const reply = (Data) => res.writeHead(200).end(JSON.stringify({ Status: 200, Success: true, Data }));
  const view = (p) => ({ TransactionId: p.trxId, ReferenceId: p.input.referenceId, SessionId: p.sessionId, Amount: Number(p.input.price[0]), Status: p.status });
  if (req.url.endsWith("/payment")) {
    const trxId = 1000 + ipaymu.length;
    ipaymu.push({ input, trxId, sessionId: `SES-${trxId}`, status: 0 });
    return reply({ SessionID: `SES-${trxId}`, Url: `https://sandbox.ipaymu.com/payment/SES-${trxId}` });
  }
  if (req.url.endsWith("/history")) return reply({ Transaction: ipaymu.map(view), Pagination: { total_pages: 1 } });
  const found = ipaymu.find((p) => String(p.trxId) === input.transactionId);
  return found ? reply(view(found)) : res.writeHead(404).end(JSON.stringify({ Status: 404 }));
});

const cloud = { uploads: [], destroyed: 0 };
const cloudServer = http.createServer(async (req, res) => {
  const body = (await readBody(req)).toString("latin1");
  res.setHeader("Content-Type", "application/json");
  if (req.url.includes("/destroy")) {
    cloud.destroyed += 1;
    return res.end(JSON.stringify({ result: "ok" }));
  }
  if (!req.url.includes("/upload")) return res.end(JSON.stringify({ status: "ok" }));
  const type = /name="type"\r\n\r\nauthenticated/.test(body) ? "authenticated" : "upload";
  cloud.uploads.push({ type });
  const id = `sabangkarsa/bukti-bayar/uji${cloud.uploads.length}`;
  res.end(JSON.stringify({ public_id: id, secure_url: `https://res.cloudinary.com/test-cloud/image/${type}/v1/${id}.png` }));
});

let app;
let base;
let env;
let workdir;
let logs = "";

async function startServer() {
  app = spawn(process.execPath, [path.join(ROOT, "index.js")], { cwd: workdir, env });
  app.stdout.on("data", (chunk) => (logs += chunk));
  app.stderr.on("data", (chunk) => (logs += chunk));
  await until(async () => {
    const health = await fetch(`${base}/health`).then((r) => r.json()).catch(() => null);
    return health?.database === "connected";
  }, "server menyala");
}

async function stopServer() {
  if (!app || app.exitCode !== null) return;
  const closed = new Promise((resolve) => app.once("close", resolve));
  app.kill();
  await closed;
}

before(async () => {
  if (!URI) return;
  const [ipaymuPort, cloudPort] = await Promise.all([ipaymuServer, cloudServer].map(listen));
  const probe = http.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  workdir = fs.mkdtempSync(path.join(os.tmpdir(), "sabang-qris-")); // .env asli tidak ikut terbaca
  env = {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    PORT: String(port),
    MONGO_URI: `${URI.replace(/\/$/, "")}/${DB}`,
    JWT_SECRET: "rahasia-uji-qris",
    GOOGLE_CLIENT_ID: "uji",
    GOOGLE_CLIENT_SECRET: "uji",
    FRONTEND_URL: "https://www.sabangkarsa.com",
    IPAYMU_VA: VA,
    IPAYMU_API_KEY: API_KEY,
    IPAYMU_BASE_URL: `http://127.0.0.1:${ipaymuPort}/api/v2`,
    IPAYMU_NOTIFY_URL: `${base}/api/payments/ipaymu/notify`,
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
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  ipaymuServer.close();
  cloudServer.close();
  fs.rmSync(workdir, { recursive: true, force: true });
});

async function call(method, url, { cookie, body, form } = {}) {
  const response = await fetch(base + url, {
    method,
    redirect: "manual",
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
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

const db = (name) => mongoose.connection.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);
let people = 0;

async function account(role) {
  people += 1;
  const email = `orang${people}@sabang.test`;
  const secret = { email, password: "rahasia123" };
  const made = await call("POST", "/api/auth/register", { body: { name: `Orang ${people}`, ...secret } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  if (role) await db("users").updateOne({ email }, { $set: { role } });
  const login = await call("POST", "/api/auth/login", { body: secret });
  return { id: made.body.user.id, cookie: login.headers.get("set-cookie").split(";")[0] };
}

async function rental() {
  const made = await db("rentals").insertOne({
    name: "Motor", type: "motor", harga: 100000, penyedia: oid(state.seller.id), namaPenyedia: "P", no_telepon: "08",
  });
  return String(made.insertedId);
}

const dates = (month) => ({ tanggalMulai: `2027-${month}-01`, tanggalSelesai: `2027-${month}-04` });
const book = (who, item, month = "03") =>
  call("POST", "/api/booking/rental", { cookie: who.cookie, body: { rental: item, ...dates(month) } });
const saved = (id) => db("bookingrentals").findOne({ _id: oid(id) });
const age = (id, hours) =>
  db("bookingrentals").updateOne({ _id: oid(id) }, { $set: { createdAt: new Date(Date.now() - hours * HOUR) } });

async function newOrder(month, who) {
  const buyer = who || (await account());
  const item = await rental();
  const made = await book(buyer, item, month);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  return { buyer, item, month, id: String(made.body.booking._id), url: made.body.payment.redirect_url };
}

const view = (order, who = order.buyer) => call("GET", `/api/payments/qris/rental/${order.id}`, { cookie: who.cookie });

// Setiap gambar berbeda isinya, kecuali diminta memakai gambar yang sama.
let shots = 0;
async function upload(order, { image, name = "Budi", who = order.buyer } = {}) {
  const form = new FormData();
  form.set("nama_pengirim", name);
  shots += 1;
  form.set("bukti", new Blob([image ?? (await qrPng(`bukti-${shots}`))]), "bukti.png");
  return call("POST", `/api/payments/qris/rental/${order.id}/bukti`, { cookie: who.cookie, form });
}

const queue = async () => (await call("GET", "/api/admin/pembayaran/qris?page=1&limit=50", { cookie: state.admin.cookie })).body;
const decide = async (order, aksi, alasan) => {
  const at = (await saved(order.id)).qris?.diunggah_at;
  return call("PUT", `/api/admin/pembayaran/qris/rental/${order.id}`, {
    cookie: state.admin.cookie,
    body: { aksi, alasan, diunggah_at: at?.toISOString() },
  });
};
const toggle = (aktif) => call("PUT", "/api/admin/pembayaran/pengaturan", { cookie: state.admin.cookie, body: { aktif } });

const state = {};

// Tes berurutan: tiap langkah memakai data dari langkah sebelumnya.

test("sebelum diatur: mode iPaymu, dua pesanan iPaymu dibuat", { skip }, async () => {
  state.admin = await account("admin");
  state.seller = await account("seller");
  state.notified = await newOrder("03");
  state.lost = await newOrder("03");
  assert.match(state.notified.url, /^https:\/\/sandbox\.ipaymu\.com\//);
  assert.equal((await saved(state.notified.id)).metode_bayar, "ipaymu");
});

test("admin mengunggah QRIS lalu menyalakannya", { skip }, async () => {
  assert.equal((await toggle(true)).status, 409, "belum ada gambar");

  const image = await qrPng(payload({ merchant: "PLACEHOLDER" }), 900);
  const send = async (simpan) => {
    const form = new FormData();
    if (simpan) form.set("simpan", "ya");
    form.set("gambar", new Blob([image]), "qris.png");
    return call("POST", "/api/admin/pembayaran/qris-gambar", { cookie: state.admin.cookie, form });
  };
  assert.equal((await send(false)).body.merchant, "PLACEHOLDER");
  assert.equal((await db("pengaturanpembayarans").countDocuments()), 0);
  assert.equal((await send(true)).status, 200);
  assert.equal((await toggle(true)).status, 200);
  assert.equal((await db("pengaturanpembayarans").countDocuments()), 1);
});

test("ganti mode: pesanan iPaymu lama tetap menahan tanggal dan tetap bisa lunas lewat notifikasi", { skip }, async () => {
  const other = await account();
  assert.equal((await book(other, state.notified.item)).status, 400, "tanggal masih ditahan");
  assert.equal((await view(state.notified)).status, 404, "tidak punya halaman QRIS");
  assert.equal((await upload(state.notified)).status, 404);

  const payment = ipaymu.find((p) => p.input.referenceId === `RNT-${state.notified.id}`);
  payment.status = 1;
  const fields = { trx_id: String(payment.trxId), status: "berhasil", status_code: "1", reference_id: payment.input.referenceId, sid: payment.sessionId };
  const canonical = { ...fields, trx_id: payment.trxId, status_code: 1, additional_info: [] };
  const sorted = Object.fromEntries(Object.keys(canonical).sort((a, b) => a.localeCompare(b)).map((k) => [k, canonical[k]]));
  const signature = crypto.createHmac("sha256", VA).update(JSON.stringify(sorted).replace(/\//g, "\\/")).digest("hex");
  const response = await fetch(`${base}/api/payments/ipaymu/notify`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Signature": signature },
    body: new URLSearchParams(fields).toString(),
  });
  assert.equal(response.status, 200);
  assert.equal((await saved(state.notified.id)).status_pembayaran, "paid");
});

test("ganti mode: notifikasi iPaymu yang hilang tetap ditemukan cek ulang setelah server menyala lagi", { skip }, async () => {
  ipaymu.find((p) => p.input.referenceId === `RNT-${state.lost.id}`).status = 1;
  await stopServer();
  await startServer();
  await until(async () => (await saved(state.lost.id)).status_pembayaran === "paid", "cek ulang");
  const settings = await call("GET", "/api/admin/pembayaran/pengaturan", { cookie: state.admin.cookie });
  assert.equal(settings.body.aktif, true, "mode tersimpan walau server dimulai ulang");
});

test("pesanan QRIS: tanpa iPaymu, QR berisi nominal pesanan", { skip }, async () => {
  assert.equal((await call("GET", "/api/payments/metode")).body.metode, "qris");
  const before = ipaymu.length;
  state.order = await newOrder("04");
  assert.equal(ipaymu.length, before);
  assert.equal(state.order.url, `/pesanan?tab=rental&bayar=${state.order.id}`);

  const page = await view(state.order);
  assert.equal(page.body.keadaan, "bisa_unggah");
  assert.equal(page.body.total, 300000);
  const fields = parseFields(decodeQr(Buffer.from(page.body.qr.split(",")[1], "base64")));
  assert.equal(fields.find((f) => f.tag === "54").value, "300000");
  assert.equal(fields.find((f) => f.tag === "01").value, "12");
  assert.equal((await view(state.order, await account())).status, 404);
  assert.equal((await call("GET", `/api/payments/qris/rental/${state.order.id}`)).status, 401);
});

test("unggah, antrean, buka bukti, setujui", { skip }, async () => {
  assert.equal((await upload(state.order, { who: await account() })).status, 404);
  assert.equal((await upload(state.order)).status, 200);
  assert.deepEqual(cloud.uploads, [{ type: "authenticated" }]);
  assert.equal((await upload(state.order)).status, 409, "tidak bisa ditimpa saat menunggu");

  const list = await queue();
  assert.equal(list.total, 1);
  assert.equal(list.data[0].nama_pengirim, "Budi");
  assert.equal(list.data[0].bentrok, false);
  const summary = await call("GET", "/api/admin/summary", { cookie: state.admin.cookie });
  assert.equal(summary.body.pendingQris, 1);

  const proof = await call("GET", `/api/admin/pembayaran/qris/rental/${state.order.id}/bukti`, { cookie: state.admin.cookie });
  assert.equal(proof.status, 302);
  assert.match(proof.headers.get("location"), /expires_at=/);
  assert.equal((await call("GET", `/api/admin/pembayaran/qris/rental/${state.order.id}/bukti`, { cookie: state.order.buyer.cookie })).status, 403);

  assert.equal((await decide(state.order, "setujui")).status, 200);
  const doc = await saved(state.order.id);
  assert.equal(doc.status_pembayaran, "paid");
  assert.equal(String(doc.qris.diputuskan_oleh), state.admin.id);
  assert.equal(doc.perlu_tinjauan, undefined);
  assert.equal((await view(state.order)).body.keadaan, "lunas");
});

test("rincian bukti tidak bocor ke daftar pesanan pembeli maupun penjual", { skip }, async () => {
  for (const [url, who] of [["/api/booking/rental/me", state.order.buyer], ["/api/booking/rental/seller", state.seller]]) {
    for (const suffix of ["", "?page=1&limit=20"]) {
      const res = await call("GET", url + suffix, { cookie: who.cookie });
      assert.equal(res.status, 200, url);
      assert.doesNotMatch(JSON.stringify(res.body), /bukti_url|bukti_hash|nama_pengirim|diputuskan_oleh|cloudinary/, url + suffix);
    }
  }
});

test("tolak lalu unggah ulang lalu setujui; 'batalkan' melepas tanggal", { skip }, async () => {
  const order = await newOrder("04");
  const image = await qrPng("bukti-salah-kirim");
  assert.equal((await upload(order, { image })).status, 200);
  assert.equal((await decide(order, "tolak", "Gambar buram")).status, 200);
  const page = (await view(order)).body;
  assert.equal(page.keadaan, "ditolak");
  assert.equal(page.alasan_tolak, "Gambar buram");
  assert.ok(page.qr);
  assert.equal((await book(await account(), order.item, "04")).status, 400, "masih ditahan");

  const destroyed = cloud.destroyed;
  assert.equal((await upload(order, { image })).status, 200);
  assert.equal(cloud.destroyed, destroyed + 1, "bukti lama dihapus");
  assert.equal((await decide(order, "setujui")).status, 200);

  const fake = await newOrder("04");
  assert.equal((await upload(fake)).status, 200);
  assert.equal((await decide(fake, "batalkan", "Bukti palsu")).status, 200);
  assert.equal((await view(fake)).body.keadaan, "dibatalkan");
  assert.equal((await book(await account(), fake.item, "04")).status, 201, "tanggal dilepas");
});

test("batas 24 jam di database sungguhan", { skip }, async () => {
  const order = await newOrder("05");
  await age(order.id, 23);
  assert.equal((await book(await account(), order.item, "05")).status, 400, "23 jam masih ditahan");
  await age(order.id, 25);
  assert.equal((await view(order)).body.keadaan, "kedaluwarsa");
  assert.equal((await upload(order)).status, 409);
  assert.equal((await book(await account(), order.item, "05")).status, 201, "25 jam dilepas");

  const rejected = await newOrder("05");
  await upload(rejected);
  await age(rejected.id, 200);
  assert.equal((await book(await account(), rejected.item, "05")).status, 400, "menunggu: tidak kedaluwarsa");
  await decide(rejected, "tolak", "salah");
  assert.equal((await book(await account(), rejected.item, "05")).status, 400);
  await db("bookingrentals").updateOne({ _id: oid(rejected.id) }, { $set: { "qris.batas_unggah_ulang": new Date(Date.now() - 1000) } });
  assert.equal((await upload(rejected)).status, 409);
  assert.equal((await book(await account(), rejected.item, "05")).status, 201);
});

test("batas 3 pesanan per akun menghitung yang menunggu verifikasi", { skip }, async () => {
  const buyer = await account();
  for (let i = 0; i < 3; i += 1) assert.equal((await upload(await newOrder("06", buyer))).status, 200);
  assert.equal((await book(buyer, await rental(), "06")).status, 429);
});

test("rebutan: 8 pembeli pada tanggal yang sama hanya satu yang dapat", { skip }, async () => {
  const item = await rental();
  const buyers = [];
  for (let i = 0; i < 8; i += 1) buyers.push(await account());
  const results = await Promise.all(buyers.map((who) => book(who, item, "07")));
  assert.equal(results.filter((r) => r.status === 201).length, 1, results.map((r) => r.status).join());
});

test("rebutan: satu gambar ke dua pesanan sekaligus, hanya satu yang diterima", { skip }, async () => {
  const orders = [await newOrder("08"), await newOrder("08")];
  const image = await qrPng("satu-gambar-untuk-dua");
  const results = await Promise.all(orders.map((order) => upload(order, { image })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const docs = await Promise.all(orders.map((order) => saved(order.id)));
  assert.equal(docs.filter((doc) => doc.qris?.status === "menunggu").length, 1);
});

test("rebutan: tombol kirim ditekan berkali-kali menghasilkan satu bukti", { skip }, async () => {
  const order = await newOrder("08");
  const before = cloud.uploads.length - cloud.destroyed;
  const results = await Promise.all([1, 2, 3, 4].map(() => upload(order)));
  assert.equal(results.filter((r) => r.status === 200).length, 1, results.map((r) => r.status).join());
  assert.equal(cloud.uploads.length - cloud.destroyed, before + 1, "berkas yang ditolak dibuang");
});

test("rebutan: setujui dan tolak bersamaan hanya satu yang berlaku", { skip }, async () => {
  const order = await newOrder("09");
  await upload(order);
  const results = await Promise.all([decide(order, "setujui"), decide(order, "tolak", "x")]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const doc = await saved(order.id);
  assert.equal(doc.status_pembayaran === "paid", doc.qris.status === undefined);
});

test("QRIS dimatikan: pesanan baru ke iPaymu, pesanan QRIS lama tetap diselesaikan", { skip }, async () => {
  const pending = await newOrder("10");
  assert.equal((await toggle(false)).status, 200);

  const fresh = await newOrder("10");
  assert.match(fresh.url, /^https:\/\/sandbox\.ipaymu\.com\//);
  assert.equal((await view(fresh)).status, 404);

  assert.ok((await view(pending)).body.qr);
  assert.equal((await book(await account(), pending.item, "10")).status, 400);
  assert.equal((await upload(pending)).status, 200);
  assert.equal((await decide(pending, "setujui")).status, 200);
  assert.equal((await saved(pending.id)).status_pembayaran, "paid");
  assert.equal((await saved(fresh.id)).status_pembayaran, "pending");
});

test("pembayaran iPaymu yang telat di tanggal pesanan QRIS: ditandai sebelum dan sesudah disetujui", { skip }, async () => {
  const late = await newOrder("11"); // iPaymu
  await age(late.id, 3); // lewat 2 jam, tanggalnya dilepas
  assert.equal((await toggle(true)).status, 200);
  const buyer = await account();
  const made = await book(buyer, late.item, "11");
  assert.equal(made.status, 201);
  const order = { buyer, id: String(made.body.booking._id) };
  await upload(order);

  await db("bookingrentals").updateOne({ _id: oid(late.id) }, { $set: { status_pembayaran: "paid" } });
  const row = (await queue()).data.find((item) => item.id === order.id);
  assert.equal(row.bentrok, true);

  assert.equal((await decide(order, "setujui")).status, 200);
  assert.match((await saved(order.id)).perlu_tinjauan, /bentrok/);
});

test("log server tidak memuat error tak terduga", { skip }, async () => {
  assert.doesNotMatch(logs, /Unhandled|TypeError|ReferenceError|Gagal menerima bukti|Gagal menyimpan keputusan/);
});
