const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function load(file, requires) {
  const module = { exports: {} };
  const code = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => requires[name] ?? (() => { throw new Error(name); })() });
  return module.exports;
}

const http = {
  getJson: async url => url,
  toQuery: params => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString(),
};
const transactions = () => load('src/lib/transactions.ts', { './http': http, './pagination': {} });
const polling = () => load('src/lib/qris.ts', { './api': { API_URL: '/api' }, './http': http });

test('admin reads every transaction and a seller only their own, without empty filters in the address', async () => {
  const { fetchTransactions } = transactions();
  const none = { kind: '', status: '', metode: '' };
  assert.equal(await fetchTransactions('admin', 1, 10, none), 'admin/transaksi?page=1&limit=10');
  assert.equal(await fetchTransactions('seller', 2, 20, { kind: 'rental', status: 'menunggu', metode: 'qris' }),
    'transaksi/saya?page=2&limit=20&kind=rental&status=menunggu&metode=qris');
});

test('only a QRIS payment that is pending and has a proof waiting can be decided', () => {
  const { isWaiting } = transactions();
  const row = { metode: 'qris', status: 'pending', qris: { status: 'menunggu' } };
  assert.equal(isWaiting(row), true);
  assert.equal(isWaiting({ ...row, metode: 'ipaymu' }), false);
  assert.equal(isWaiting({ ...row, status: 'paid' }), false);
  assert.equal(isWaiting({ ...row, status: 'cancelled' }), false);
  assert.equal(isWaiting({ ...row, qris: { status: 'ditolak' } }), false);
  assert.equal(isWaiting({ ...row, qris: undefined }), false);
});

test('payment polling is fast while waiting, slow after an error, and stops at a final answer', () => {
  const { pollDelay, POLL_FAST_MS, POLL_SLOW_MS } = polling();
  assert.equal(POLL_FAST_MS, 5000);
  for (const state of [undefined, 'menunggu', 'menunggu_bayar']) assert.equal(pollDelay({ failed: false, state }), 5000, String(state));
  for (const state of ['lunas', 'dibatalkan', 'kedaluwarsa', 'ditolak', 'bisa_unggah']) assert.equal(pollDelay({ failed: false, state }), false, state);
  assert.equal(pollDelay({ failed: true, state: 'menunggu' }), POLL_SLOW_MS);
  assert.ok(POLL_SLOW_MS > POLL_FAST_MS);
  assert.equal(pollDelay({ failed: false, state: 'menunggu_bayar', expired: true }), false);
  assert.equal(pollDelay({ failed: true, expired: true }), false);
});

test('the transaction list is one screen for both roles, in the admin menu and on the seller page', () => {
  assert.match(read('src/pages/verification/AdminDashboard.tsx'), /tab === 'transaksi' && <TransactionTable scope="admin"/);
  assert.match(read('src/components/admin/AdminSidebar.tsx'), /tab=transaksi/);
  assert.match(read('src/pages/layanan/pemesanan/PemesananPage.tsx'), /<TransactionTable scope="seller"/);
  // The old card list is gone, so there is one place to look at orders.
  assert.doesNotMatch(read('src/pages/layanan/pemesanan/PemesananPage.tsx'), /useOrders|grid-cols/);
});

test('the transaction modal is read-only for iPaymu: no decision buttons unless a QRIS proof waits', () => {
  const modal = read('src/components/admin/TransactionModal.tsx');
  assert.match(modal, /const waiting = isWaiting\(row\)/);
  assert.match(modal, /const footer = !waiting \? undefined/);
  assert.match(modal, /scope === "admin" && row\.metode === "ipaymu"/); // the iPaymu transaction id is for admin only
});

test('every dashboard list reads its data again by itself', () => {
  for (const file of [
    'src/lib/admin.ts', 'src/components/admin/UsersPanel.tsx', 'src/components/admin/VerificationPanel.tsx',
    'src/components/admin/FlaggedPayments.tsx', 'src/components/admin/TransactionTable.tsx',
    'src/pages/layanan/dashboard/DashboardPage.tsx', 'src/hooks/useOrders.ts',
  ]) {
    assert.match(read(file), /refetchInterval: SYNC_INTERVAL/, file);
  }
  assert.match(read('src/lib/queryClient.ts'), /SYNC_INTERVAL = 60_000/);
  assert.doesNotMatch(read('src/lib/queryClient.ts'), /refetchIntervalInBackground: true/);
});

test('the QRIS page watches the status route, and iPaymu returns to a page that waits for the webhook', () => {
  const checkout = read('src/components/QrisCheckout.tsx');
  assert.match(checkout, /usePaymentStatus\(jenis, id, \{ enabled: state === "menunggu" \}\)/);
  assert.doesNotMatch(checkout, /refetchInterval/); // the heavy page is not polled
  assert.match(checkout, /before\.current !== "lunas" && state === "lunas"/); // only a payment seen happening
  assert.match(read('src/components/PaymentSuccess.tsx'), /REDIRECT_SECONDS = 5/);
  assert.match(read('src/components/PaymentSuccess.tsx'), /navigate\(to\)/);
  assert.match(read('src/pages/layanan/pemesanan/PesananPage.tsx'), /<PaymentResult \/>/);
});

test('a pending order past its deadline is shown as expired, filterable, and not waited for', () => {
  const table = read('src/components/admin/TransactionTable.tsx');
  assert.match(table, /STATUSES = \["menunggu", "pending", "kedaluwarsa"/);
  assert.match(table, /if \(row\.expired\) return \{ label: t\("tx-status-expired"\)/);
  // The expired check comes before the "pending is amber" fallback, or expired rows would still look like waiting ones.
  assert.ok(table.indexOf('row.expired') < table.indexOf('row.status === "pending" ? "warning"'));
  assert.match(read('src/components/admin/TransactionModal.tsx'), /row\.status === "pending" && !row\.expired/);
  assert.match(read('src/lib/transactions.ts'), /expired: boolean/);
  const texts = read('src/i18n/i18n.ts');
  assert.equal(texts.split('"tx-status-expired":').length - 1, 2);
});
