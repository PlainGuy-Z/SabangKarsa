const crypto = require("crypto");

// Klien iPaymu API v2 (redirect payment).
const SANDBOX_URL = "https://sandbox.ipaymu.com/api/v2";
const INTEGER_FIELDS = ["trx_id", "status_code", "transaction_status_code", "paid_off"];

const isConfigured = () =>
  ["IPAYMU_VA", "IPAYMU_API_KEY", "IPAYMU_NOTIFY_URL", "FRONTEND_URL"].every((name) => Boolean(process.env[name]));

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const hmac = (data, key) => crypto.createHmac("sha256", key).update(data).digest("hex");

// YYYYMMDDHHmmss
const timestamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);

async function request(path, payload) {
  const { IPAYMU_VA: va, IPAYMU_API_KEY: apiKey } = process.env;
  const body = JSON.stringify(payload);
  const response = await fetch(`${process.env.IPAYMU_BASE_URL || SANDBOX_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      va,
      signature: hmac(`POST:${va}:${sha256(body)}:${apiKey}`, apiKey),
      timestamp: timestamp(),
    },
    body,
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);

  if (!response.ok || result?.Status !== 200 || !result.Data) {
    throw new Error(`iPaymu ${path} gagal (${response.status}): ${result?.Message || "jawaban tidak dikenal"}`);
  }
  return result.Data;
}

async function createPayment({ referenceId, product, description, amount, buyerName, buyerEmail }) {
  const frontend = process.env.FRONTEND_URL.replace(/\/$/, "");
  const data = await request("/payment", {
    product: [product],
    qty: ["1"],
    price: [String(amount)],
    description: [description],
    returnUrl: `${frontend}/pesanan?payment=success`,
    cancelUrl: `${frontend}/pesanan?payment=failed`,
    notifyUrl: process.env.IPAYMU_NOTIFY_URL,
    referenceId,
    buyerName,
    buyerEmail,
    expired: 24,
    feeDirection: "MERCHANT",
  });

  if (!data.SessionID || !data.Url) {
    throw new Error("iPaymu tidak mengirim halaman pembayaran");
  }
  return { sessionId: data.SessionID, url: data.Url };
}

const checkTransaction = (transactionId) => request("/transaction", { transactionId: String(transactionId) });

const transactionHistory = ({ startdate, enddate, page }) =>
  request("/history", {
    date: "created_at",
    startdate,
    enddate,
    page: String(page),
    limit: "20",
    orderBy: "id",
    order: "DESC",
  });

function normalizeCallbackValue(key, value) {
  if (INTEGER_FIELDS.includes(key)) return parseInt(value, 10);
  if (key === "is_escrow") return value === true || value === 1 || value === "1" || value === "true";
  if (key === "additional_info") return value === undefined || value === "[]" ? [] : value;
  return String(value);
}

// Callback ditandatangani dengan nomor VA, bukan API key.
function verifyCallbackSignature(body, signature) {
  const va = process.env.IPAYMU_VA;
  if (!va || typeof signature !== "string" || !/^[0-9a-f]{64}$/i.test(signature)) return false;

  const source = { additional_info: undefined, ...body };
  delete source.signature;
  const sorted = {};
  for (const key of Object.keys(source).sort((a, b) => a.localeCompare(b))) {
    sorted[key] = normalizeCallbackValue(key, source[key]);
  }
  const expected = hmac(JSON.stringify(sorted).replace(/\//g, "\\/"), va);
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
}

module.exports = { isConfigured, createPayment, checkTransaction, transactionHistory, verifyCallbackSignature };
