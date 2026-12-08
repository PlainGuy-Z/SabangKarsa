// Mencari pembayaran yang notifikasinya tidak pernah sampai.
const ipaymu = require("./ipaymu");
const { BOOKING_TYPES, PAID, sameSession, applyStatus } = require("./payment-status");
const { DAY_MS } = require("./booking");

const LOOKBACK_DAYS = 3;
const MAX_PAGES = 25; // 20 transaksi per halaman
const INTERVAL_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;

const day = (date) => date.toISOString().slice(0, 10);

async function unpaidBookings(since) {
  const unpaid = new Map(); // referensi (huruf kecil) -> pesanan
  for (const [prefix, type] of Object.entries(BOOKING_TYPES)) {
    const list = await type.Model.find({
      status_pembayaran: { $in: ["pending", "failed", "cancelled"] },
      perlu_tinjauan: null,
      createdAt: { $gte: since },
    });
    for (const booking of list) unpaid.set(`${prefix}-${booking._id}`.toLowerCase(), { ...type, booking });
  }
  return unpaid;
}

async function reconcilePayments() {
  if (!ipaymu.isConfigured()) return;
  const now = Date.now();
  const since = new Date(now - LOOKBACK_DAYS * DAY_MS);
  const unpaid = await unpaidBookings(since);
  if (!unpaid.size) return;

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const history = await ipaymu.transactionHistory({
      startdate: day(since),
      enddate: day(new Date(now + DAY_MS)), // zona waktu iPaymu di depan UTC
      page,
    });

    for (const item of history.Transaction || []) {
      if (!PAID.includes(Number(item.Status))) continue;
      const reference = item.ReferenceId ? String(item.ReferenceId).toLowerCase() : null;
      if (reference && !unpaid.has(reference)) continue;

      try {
        const transaction = await ipaymu.checkTransaction(item.TransactionId);
        const found = reference
          ? unpaid.get(reference)
          : [...unpaid.values()].find(({ booking }) => sameSession(transaction.SessionId, booking.payment_id));
        if (found) await applyStatus(found, transaction);
      } catch (err) {
        console.error(`Cek ulang transaksi ${item.TransactionId} gagal:`, err.message);
      }
    }

    if (page >= Number(history.Pagination?.total_pages || 1)) break;
  }
}

let running = null;
let lastStart = 0;

// Aman dipanggil dari permintaan publik: paling sering sekali per menit.
function reconcileSoon() {
  if (running || Date.now() - lastStart < MIN_GAP_MS) return running;
  lastStart = Date.now();
  running = reconcilePayments()
    .catch((err) => console.error("Cek ulang pembayaran gagal:", err.message))
    .finally(() => {
      running = null;
    });
  return running;
}

function startReconciler() {
  reconcileSoon();
  setInterval(reconcileSoon, INTERVAL_MS).unref();
}

module.exports = { reconcilePayments, reconcileSoon, startReconciler };
