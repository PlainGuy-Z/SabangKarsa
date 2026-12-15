const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function load(sent) {
  const module = { exports: {} };
  const code = ts.transpileModule(read('src/lib/qris.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const fetch = async (url, options) => {
    sent.push({ url, ...options });
    return { ok: true, json: async () => ({}) };
  };
  vm.runInNewContext(code, {
    module, exports: module.exports, fetch, FormData, Blob,
    require: name => {
      if (name === './api') return { API_URL: '/api' };
      if (name === './http') return { getJson: async url => url, readResponse: async r => r.json() };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return module.exports;
}

test('a proof is sent with the cookie, the sender name and nothing about the price', async () => {
  const sent = [];
  await load(sent).sendProof('rental', 'abc', new Blob(['x'], { type: 'image/png' }), 'Budi');
  const [request] = sent;
  assert.equal(request.url, '/api/payments/qris/rental/abc/bukti');
  assert.equal(request.method, 'POST');
  assert.equal(request.credentials, 'include');
  assert.deepEqual([...request.body.keys()].sort(), ['bukti', 'nama_pengirim']);
});

test('a decision carries the upload time it was made on and goes through the route admin and sellers share', async () => {
  const sent = [];
  await load(sent).decide({ jenis: 'penginapan', id: 'a1', diunggah_at: '2027-01-01T00:00:00.000Z', total: 5 }, 'setujui');
  assert.equal(sent[0].url, '/api/transaksi/qris/penginapan/a1');
  assert.equal(sent[0].method, 'PUT');
  assert.equal(sent[0].credentials, 'include');
  assert.deepEqual(JSON.parse(sent[0].body), { aksi: 'setujui', diunggah_at: '2027-01-01T00:00:00.000Z' });
});

test('a rejection or cancellation sends its reason; the proof opens through the shared route', async () => {
  const sent = [];
  const { decide, proofUrl } = load(sent);
  await decide({ jenis: 'rental', id: 'b2', diunggah_at: 'x' }, 'tolak', 'Nominal kurang');
  assert.deepEqual(JSON.parse(sent[0].body), { aksi: 'tolak', alasan: 'Nominal kurang', diunggah_at: 'x' });
  assert.equal(proofUrl({ jenis: 'tourGuide', id: 'c3' }), '/api/transaksi/qris/tourGuide/c3/bukti');
});

test('the payment status is read from the light route, with the ids escaped', async () => {
  assert.equal(await load([]).fetchStatus('penginapan', 'a1'), 'payments/status/penginapan/a1');
  assert.equal(await load([]).fetchStatus('a/b', '../x'), 'payments/status/a%2Fb/..%2Fx');
});

test('the order reference iPaymu returns is read, and anything else is ignored', () => {
  const { parseOrderReference } = load([]);
  const id = '65f0000000000000000000c1';
  assert.deepEqual({ ...parseOrderReference(`PNG-${id}`) }, { jenis: 'penginapan', id });
  assert.deepEqual({ ...parseOrderReference(`rnt-${id.toUpperCase()}`) }, { jenis: 'rental', id });
  assert.deepEqual({ ...parseOrderReference(`TG-${id}`) }, { jenis: 'tourGuide', id });
  for (const bad of [null, '', 'PNG-1', `XYZ-${id}`, `PNG-${id}x`, `../PNG-${id}`, `PNG-${id}/../..`]) {
    assert.equal(parseOrderReference(bad), null, String(bad));
  }
});

test('closing bookings sends only that switch, with the cookie, to the admin settings route', async () => {
  const sent = [];
  await load(sent).setBookingClosed(true);
  assert.equal(sent[0].url, '/api/admin/pembayaran/pengaturan');
  assert.equal(sent[0].method, 'PUT');
  assert.equal(sent[0].credentials, 'include');
  assert.deepEqual(JSON.parse(sent[0].body), { pemesanan_ditutup: true });
});

test('an order iPaymu itself expired reads as expired; a cancelled or refused one does not', () => {
  const { expiredAtIpaymu } = load([]);
  assert.equal(expiredAtIpaymu({ status_pembayaran: 'failed', status_ipaymu: -2 }), true);
  assert.equal(expiredAtIpaymu({ status_pembayaran: 'failed', status_ipaymu: 2 }), false);
  assert.equal(expiredAtIpaymu({ status_pembayaran: 'failed' }), false);
  assert.equal(expiredAtIpaymu({ status_pembayaran: 'paid', status_ipaymu: -2 }), false);
});

test('small images are sent untouched', async () => {
  const file = { size: 1000 };
  assert.equal(await load([]).shrinkImage(file), file);
});

// The hook is run with a stand-in for TanStack Query, so its own steps can be called one by one.
function loadBooking({ answer, status = 200, offline = false, path: route = 'rental' }) {
  const log = { qris: [], went: [], sent: [], invalidated: [], mutations: 0 };
  const module = { exports: {} };
  const code = ts.transpileModule(read('src/hooks/useBooking.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let options;
  vm.runInNewContext(code, {
    module, exports: module.exports,
    fetch: async (url, request) => {
      log.sent.push({ url, ...request });
      if (offline) throw new TypeError('Failed to fetch');
      return { ok: status < 400, status, json: async () => answer };
    },
    window: { location: { assign: url => log.went.push(url) } },
    require: name => {
      if (name === 'react') return { useEffect: () => {}, useRef: current => ({ current }) };
      if (name === '@/lib/api') return { API_URL: '/api' };
      if (name === '@tanstack/react-query') return {
        useQueryClient: () => ({ invalidateQueries: ({ queryKey }) => log.invalidated.push(queryKey[0]) }),
        useMutation: given => ((options = given), { reset() {}, mutate: () => (log.mutations += 1) }),
      };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const booking = module.exports.useBooking(route, { onQris: id => log.qris.push(id), refused: 'ditolak', noPage: 'tanpa halaman' });
  const run = async () => options.onSuccess(await options.mutationFn({ a: 1 }));
  return { run, log, options, submit: booking.submit };
}

test('a QRIS order stays on the page, an iPaymu order goes to its payment page', async () => {
  const qris = loadBooking({ answer: { booking: { _id: 'b1', metode_bayar: 'qris' }, payment_url: '/pesanan?bayar=b1' } });
  await qris.run();
  assert.deepEqual(qris.log.qris, ['b1']);
  assert.deepEqual(qris.log.went, []);
  assert.deepEqual(qris.log.invalidated, ['orders']);
  assert.equal(qris.log.sent[0].url, '/api/booking/rental');
  assert.equal(qris.log.sent[0].credentials, 'include');

  for (const answer of [{ booking: { _id: 'b2', metode_bayar: 'ipaymu' }, payment_url: 'https://pay.test/1' },
    { booking: { _id: 'b3' }, payment: { redirect_url: 'https://pay.test/1' } }]) {
    const ipaymu = loadBooking({ answer });
    await ipaymu.run();
    assert.deepEqual(ipaymu.log.went, ['https://pay.test/1']);
    assert.deepEqual(ipaymu.log.qris, []);
  }
});

test('a refused or unreachable order reports why and goes nowhere', async () => {
  for (const [setup, message] of [
    [{ status: 400, answer: { error: 'Kamar penuh' } }, 'Kamar penuh'],
    [{ status: 502, answer: null }, 'ditolak'],
    [{ offline: true }, 'ditolak'],
    [{ answer: { booking: { _id: 'b4' } } }, 'tanpa halaman'],
  ]) {
    const order = loadBooking(setup);
    await assert.rejects(order.run(), { message });
    assert.deepEqual([...order.log.went, ...order.log.qris], []);
  }
});

test('two clicks in the same instant make one order; a refusal unlocks the button', async () => {
  const order = loadBooking({ status: 400, answer: { error: 'x' } });
  order.submit({});
  order.submit({});
  assert.equal(order.log.mutations, 1);
  order.options.onError();
  order.submit({});
  assert.equal(order.log.mutations, 2);
});

test('an order is never queued to be sent later', () => {
  assert.equal(loadBooking({}).options.networkMode, 'always');
});

test('all three booking pages order through the same hook and show the steps in place', () => {
  for (const [page, kind, route] of [['Rental', 'rental', 'rental'], ['Penginapan', 'penginapan', 'penginapan'], ['Tourguide', 'tourGuide', 'tour-guide']]) {
    const view = read(`src/pages/layanan/booking/Booking${page}Page.tsx`);
    assert.match(view, new RegExp(`<QrisCheckout jenis="${kind}"`));
    assert.match(view, new RegExp(`useBooking\\("${route}"`));
    assert.doesNotMatch(view, /axios|window\.location|method: ['"]POST/, page);
  }
  assert.doesNotMatch(read('src/App.tsx'), /pesanan\/bayar/);
});

test('unfinished QRIS orders are paid inside their card', () => {
  const link = read('src/components/QrisOrderLink.tsx');
  assert.match(link, /metode_bayar !== "qris" \|\| order\.status_pembayaran !== "pending"/);
  assert.match(link, /<QrisCheckout [^>]*inline/);
  const orders = read('src/pages/layanan/pemesanan/PesananPage.tsx');
  for (const kind of ['rental', 'penginapan', 'tourGuide']) assert.match(orders, new RegExp(`<QrisOrderLink kind="${kind}"`));
});

test('every QRIS text exists in both languages', () => {
  const files = [
    'src/components/QrisCheckout.tsx', 'src/pages/layanan/pemesanan/PesananPage.tsx', 'src/components/QrisOrderLink.tsx',
    'src/components/admin/PaymentsPanel.tsx', 'src/components/admin/TransactionModal.tsx', 'src/components/admin/QrisSettings.tsx',
    'src/components/PaymentSuccess.tsx',
  ];
  const texts = read('src/i18n/i18n.ts');
  const keys = new Set(files.flatMap(file => read(file).match(/"qr-[a-z-]+"/g) || []));
  assert.ok(keys.size > 40, String(keys.size));
  for (const key of keys) assert.equal(texts.split(`${key}:`).length - 1, 2, key);
});

test('the payment method has its own menu, and the two payment lists are named for what they hold', () => {
  assert.match(read('src/components/admin/AdminSidebar.tsx'), /tab=metode/);
  assert.match(read('src/pages/verification/AdminDashboard.tsx'), /tab === 'metode' && <QrisSettings \/>/);
  assert.doesNotMatch(read('src/components/admin/PaymentsPanel.tsx'), /QrisSettings|pengaturan/);
  const texts = read('src/i18n/i18n.ts');
  for (const name of ['Metode Pembayaran', 'Bukti Bayar QRIS', 'Pembayaran Bermasalah']) assert.ok(texts.includes(name), name);
  for (const key of ['ad-menu-method', 'ad-method-sub']) assert.equal(texts.split(`"${key}":`).length - 1, 2, key);
});
