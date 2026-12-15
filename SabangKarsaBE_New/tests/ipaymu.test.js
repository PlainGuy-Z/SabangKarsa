const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const ipaymu = require("../utils/ipaymu");

const ENV = {
  IPAYMU_VA: "0000001234567890",
  IPAYMU_API_KEY: "SANDBOX-TEST-KEY",
  IPAYMU_NOTIFY_URL: "https://example.test/api/payments/ipaymu/notify",
  FRONTEND_URL: "https://example.test",
  IPAYMU_BASE_URL: "https://sandbox.ipaymu.com/api/v2",
};
const originalEnv = { ...process.env };
const originalFetch = global.fetch;
let calls;

const hmac = (data, key) => crypto.createHmac("sha256", key).update(data).digest("hex");
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

function fakeFetch(status, payload) {
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: status < 400, status, json: async () => payload };
  };
}

beforeEach(() => {
  Object.assign(process.env, ENV);
  calls = [];
});

afterEach(() => {
  process.env = { ...originalEnv };
  global.fetch = originalFetch;
});

test("isConfigured is false when a required variable is missing", () => {
  for (const name of Object.keys(ENV)) {
    Object.assign(process.env, ENV);
    delete process.env[name];
    assert.equal(ipaymu.isConfigured(), false, name);
  }
  Object.assign(process.env, ENV);
  assert.equal(ipaymu.isConfigured(), true);
});

test("createPayment signs the exact body it sends and returns the payment page", async () => {
  fakeFetch(200, { Status: 200, Message: "success", Data: { SessionID: "ABC-1", Url: "https://sandbox.ipaymu.com/payment/ABC-1" } });

  const result = await ipaymu.createPayment({
    referenceId: "PNG-1",
    product: "Penginapan Contoh",
    description: "2 malam",
    amount: 500000,
    buyerName: "Pembeli",
    buyerEmail: "pembeli@example.test",
  });

  assert.deepEqual(result, { sessionId: "ABC-1", url: "https://sandbox.ipaymu.com/payment/ABC-1" });
  const [{ url, options }] = calls;
  assert.equal(url, "https://sandbox.ipaymu.com/api/v2/payment");
  assert.equal(options.method, "POST");
  assert.equal(options.headers.va, ENV.IPAYMU_VA);
  assert.match(options.headers.timestamp, /^\d{14}$/);
  const stringToSign = `POST:${ENV.IPAYMU_VA}:${sha256(options.body)}:${ENV.IPAYMU_API_KEY}`;
  assert.equal(options.headers.signature, hmac(stringToSign, ENV.IPAYMU_API_KEY));
  assert.deepEqual(JSON.parse(options.body), {
    product: ["Penginapan Contoh"],
    qty: ["1"],
    price: ["500000"],
    description: ["2 malam"],
    returnUrl: "https://example.test/pesanan?payment=success&pesanan=PNG-1",
    cancelUrl: "https://example.test/pesanan?payment=failed&pesanan=PNG-1",
    notifyUrl: ENV.IPAYMU_NOTIFY_URL,
    referenceId: "PNG-1",
    buyerName: "Pembeli",
    buyerEmail: "pembeli@example.test",
    expired: 2,
    feeDirection: "MERCHANT",
  });
});

test("createPayment fails when iPaymu rejects the request", async () => {
  fakeFetch(401, { Status: 401, Message: "unauthorized signature" });
  await assert.rejects(
    ipaymu.createPayment({ referenceId: "PNG-1", product: "x", description: "x", amount: 1000 }),
    /unauthorized signature/
  );
});

test("createPayment fails when the answer has no payment page", async () => {
  fakeFetch(200, { Status: 200, Message: "success", Data: {} });
  await assert.rejects(ipaymu.createPayment({ referenceId: "PNG-1", product: "x", description: "x", amount: 1000 }));
});

test("checkTransaction asks iPaymu about one transaction", async () => {
  const data = { TransactionId: 4719, Status: 1, Amount: 1000 };
  fakeFetch(200, { Status: 200, Success: true, Data: data });

  assert.deepEqual(await ipaymu.checkTransaction("4719"), data);
  assert.equal(calls[0].url, "https://sandbox.ipaymu.com/api/v2/transaction");
  assert.deepEqual(JSON.parse(calls[0].options.body), { transactionId: "4719" });
});

// Bentuk yang ditandatangani iPaymu: tipe dinormalkan, kunci diurutkan, "/" di-escape.
const CALLBACK = {
  trx_id: "4719",
  status: "berhasil",
  status_code: "1",
  reference_id: "PNG-1",
  url: "https://example.test/notify",
  is_escrow: "0",
};
const CANONICAL =
  '{"additional_info":[],"is_escrow":false,"reference_id":"PNG-1","status":"berhasil",' +
  '"status_code":1,"trx_id":4719,"url":"https:\\/\\/example.test\\/notify"}';

test("verifyCallbackSignature accepts a signature made with the merchant VA", () => {
  assert.equal(ipaymu.verifyCallbackSignature(CALLBACK, hmac(CANONICAL, ENV.IPAYMU_VA)), true);
});

test("verifyCallbackSignature ignores a signature field inside the body", () => {
  const body = { ...CALLBACK, signature: "anything" };
  assert.equal(ipaymu.verifyCallbackSignature(body, hmac(CANONICAL, ENV.IPAYMU_VA)), true);
});

test("verifyCallbackSignature rejects a tampered body", () => {
  const signature = hmac(CANONICAL, ENV.IPAYMU_VA);
  assert.equal(ipaymu.verifyCallbackSignature({ ...CALLBACK, reference_id: "PNG-2" }, signature), false);
});

test("verifyCallbackSignature rejects missing or malformed signatures", () => {
  for (const signature of [undefined, "", "abc", "z".repeat(64), hmac(CANONICAL, "wrong-key")]) {
    assert.equal(ipaymu.verifyCallbackSignature(CALLBACK, signature), false, String(signature));
  }
});

test("verifyCallbackSignature rejects everything when the VA is not configured", () => {
  delete process.env.IPAYMU_VA;
  assert.equal(ipaymu.verifyCallbackSignature(CALLBACK, hmac(CANONICAL, "")), false);
});

// Contoh callback iPaymu memuat reference_id dan referenceId sekaligus. Urutan keduanya
// berbeda antara contoh JavaScript (localeCompare) dan PHP (ksort, urutan byte).
const BOTH_KEYS = { trx_id: "1", reference_id: "PNG-1", referenceId: "PNG-1", buyer_name: "Sitié" };

test("verifyCallbackSignature menerima urutan kunci cara PHP maupun cara JavaScript", () => {
  const javascript =
    '{"additional_info":[],"buyer_name":"Sitié","reference_id":"PNG-1","referenceId":"PNG-1","trx_id":1}';
  const php =
    '{"additional_info":[],"buyer_name":"Siti\\u00e9","referenceId":"PNG-1","reference_id":"PNG-1","trx_id":1}';

  for (const canonical of [javascript, php]) {
    assert.equal(ipaymu.verifyCallbackSignature(BOTH_KEYS, hmac(canonical, ENV.IPAYMU_VA)), true, canonical);
    assert.equal(ipaymu.verifyCallbackSignature(BOTH_KEYS, hmac(canonical, "bukan-va")), false);
  }
});

test("isConfigured mewajibkan alamat API dipilih dengan sengaja", () => {
  delete process.env.IPAYMU_BASE_URL;
  assert.equal(ipaymu.isConfigured(), false);
});

test("batas bayar di iPaymu sama dengan lama tanggal ditahan", async () => {
  process.env.PAYMENT_EXPIRY_HOURS = "6";
  fakeFetch(200, { Status: 200, Data: { SessionID: "ABC-1", Url: "https://sandbox.ipaymu.com/payment/ABC-1" } });

  await ipaymu.createPayment({ referenceId: "PNG-1", product: "x", description: "x", amount: 1000 });

  assert.equal(JSON.parse(calls[0].options.body).expired, 6);
});

// Dilihat di sandbox: pada notifikasi kedaluwarsa, iPaymu menandatangani
// transaction_status_code sebagai teks, sedangkan status_code tetap angka.
test("notifikasi kedaluwarsa dengan kode status bertipe teks diterima", () => {
  const body = {
    trx_id: "4719", status: "expired", status_code: "-2", transaction_status_code: "-2",
    reference_id: "PNG-1", paid_at: "",
  };
  const canonical =
    '{"additional_info":[],"paid_at":"","reference_id":"PNG-1","status":"expired",' +
    '"status_code":-2,"transaction_status_code":"-2","trx_id":4719}';

  assert.equal(ipaymu.verifyCallbackSignature(body, hmac(canonical, ENV.IPAYMU_VA)), true);
  assert.equal(ipaymu.verifyCallbackSignature({ ...body, transaction_status_code: "1" }, hmac(canonical, ENV.IPAYMU_VA)), false);
  assert.equal(ipaymu.verifyCallbackSignature(body, hmac(canonical, "bukan-va")), false);
});
