const crypto = require("crypto");
const { paymentExpiryHours } = require("./booking");

// Klien iPaymu API v2 (redirect payment).
const INTEGER_FIELDS = ["trx_id", "status_code", "transaction_status_code", "paid_off"];

// Alamat API wajib diisi: server produksi tidak boleh diam-diam memakai sandbox.
const REQUIRED = ["IPAYMU_VA", "IPAYMU_API_KEY", "IPAYMU_BASE_URL", "IPAYMU_NOTIFY_URL", "FRONTEND_URL"];
const isConfigured = () => REQUIRED.every((name) => Boolean(process.env[name]));
const isSandbox = () => /sandbox/i.test(process.env.IPAYMU_BASE_URL || "");

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const hmac = (data, key) => crypto.createHmac("sha256", key).update(data).digest("hex");

// YYYYMMDDHHmmss
const timestamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);

async function request(path, payload) {
  const { IPAYMU_VA: va, IPAYMU_API_KEY: apiKey } = process.env;
  const body = JSON.stringify(payload);
  const response = await fetch(`${process.env.IPAYMU_BASE_URL}${path}`, {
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
    // Memuat pesanannya, supaya halaman tujuan bisa menunggu statusnya berubah menjadi lunas.
    returnUrl: `${frontend}/pesanan?payment=success&pesanan=${encodeURIComponent(referenceId)}`,
    cancelUrl: `${frontend}/pesanan?payment=failed&pesanan=${encodeURIComponent(referenceId)}`,
    notifyUrl: process.env.IPAYMU_NOTIFY_URL,
    referenceId,
    buyerName,
    buyerEmail,
    expired: paymentExpiryHours(),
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

// Dua cara urut yang ada di dokumentasi iPaymu: contoh JavaScript dan PHP (ksort).
const SORTERS = [(a, b) => a.localeCompare(b), (a, b) => (a < b ? -1 : a > b ? 1 : 0)];
// Kolom yang dibiarkan teks. Pada notifikasi kedaluwarsa, iPaymu menandatangani
// transaction_status_code sebagai teks, sedangkan pada status lain sebagai angka.
const AS_TEXT = [[], ["transaction_status_code"]];
// PHP json_encode menulis huruf non-ASCII sebagai \uXXXX.
const escapeUnicode = (json) =>
  json.replace(/[\u0080-\uffff]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);

// Callback ditandatangani dengan nomor VA, bukan API key. Status pesanan tetap
// diambil dari Cek Transaksi; tanda tangan hanya saringan pertama.
function verifyCallbackSignature(body, signature) {
  const va = process.env.IPAYMU_VA;
  if (!va || typeof signature !== "string" || !/^[0-9a-f]{64}$/i.test(signature)) return false;

  const source = { additional_info: undefined, ...body };
  delete source.signature;
  const given = Buffer.from(signature, "hex");

  const signs = (sorter, asText) => {
    const sorted = {};
    for (const key of Object.keys(source).sort(sorter)) {
      sorted[key] = asText.includes(key) ? String(source[key]) : normalizeCallbackValue(key, source[key]);
    }
    const json = JSON.stringify(sorted).replace(/\//g, "\\/");
    return [json, escapeUnicode(json)].some((candidate) =>
      crypto.timingSafeEqual(Buffer.from(hmac(candidate, va), "hex"), given)
    );
  };
  return SORTERS.some((sorter) => AS_TEXT.some((asText) => signs(sorter, asText)));
}

module.exports = { isConfigured, isSandbox, createPayment, checkTransaction, transactionHistory, verifyCallbackSignature };
