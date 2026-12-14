const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function load(fetch) {
  const module = { exports: {} };
  const code = ts.transpileModule(read('src/lib/flagged.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports, fetch,
    require: name => {
      if (name === './api') return { API_URL: '/api' };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return module.exports;
}

const buyer = { name: 'Pembeli', email: 'p@a.test', no_hp: '0811' };
const answer = {
  penginapan: [{ _id: 'a', user: buyer, penginapan: { nama: 'Pondok' }, total_harga: 250000,
    check_in_date: '2027-03-01T00:00:00.000Z', check_out_date: '2027-03-02T00:00:00.000Z',
    status_pembayaran: 'cancelled', perlu_tinjauan: 'Dibayar setelah pesanan dibatalkan' }],
  rental: [{ _id: 'b', user: buyer, rental: { name: 'Motor' }, totalHarga: 100000,
    tanggalMulai: '2027-03-01T00:00:00.000Z', tanggalSelesai: '2027-03-04T00:00:00.000Z',
    status_pembayaran: 'pending', perlu_tinjauan: 'Nominal kurang' }],
  // Akun dan layanannya sudah dihapus.
  tourGuide: [{ _id: 'c', user: null, tourGuide: null, totalHarga: 5, status_pembayaran: 'paid', perlu_tinjauan: 'x' }],
};

// Objects built inside the vm have a foreign prototype, so compare plain copies.
const plain = value => JSON.parse(JSON.stringify(value));

// The server merges the three kinds and sends one page of them.
const page = {
  data: Object.entries(answer).flatMap(([kind, bookings]) => bookings.map(booking => ({ kind, booking }))),
  page: 2, limit: 20, total: 23, totalPages: 2,
};

test('the three booking shapes become one list of rows', async () => {
  let request;
  const { fetchFlagged } = load(async (url, options) => {
    request = { url, options };
    return Response.json(page);
  });

  const result = plain(await fetchFlagged(2, 20));
  const rows = result.data;

  assert.equal(request.url, '/api/admin/pembayaran-bermasalah?page=2&limit=20');
  assert.deepEqual([result.page, result.total, result.totalPages], [2, 23, 2]);
  assert.equal(request.options.credentials, 'include');
  assert.deepEqual(rows[0], {
    kind: 'penginapan', id: 'a', item: 'Pondok', buyer: 'Pembeli', email: 'p@a.test', phone: '0811',
    total: 250000, from: '2027-03-01', to: '2027-03-02', status: 'cancelled',
    reason: 'Dibayar setelah pesanan dibatalkan',
  });
  assert.deepEqual([rows[1].item, rows[1].total, rows[1].from, rows[1].to], ['Motor', 100000, '2027-03-01', '2027-03-04']);
  assert.deepEqual([rows[2].item, rows[2].buyer, rows[2].email, rows[2].from], ['-', '-', '-', '-']);
});

test('closing a note names the reason that was on screen', async () => {
  let request;
  const { resolveFlagged } = load(async (url, options) => {
    request = { url, options };
    return Response.json({ message: 'ok' });
  });

  await resolveFlagged({ kind: 'rental', id: 'b', reason: 'Nominal kurang' });

  assert.equal(request.url, '/api/admin/pembayaran-bermasalah/rental/b/selesai');
  assert.equal(request.options.method, 'PUT');
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), { alasan: 'Nominal kurang' });
});

test('a rejected request surfaces the server message', async () => {
  const { fetchFlagged, resolveFlagged } = load(async () => Response.json({ error: 'Muat ulang' }, { status: 409 }));

  await assert.rejects(fetchFlagged(), error => error.message === 'Muat ulang');
  await assert.rejects(resolveFlagged({ kind: 'rental', id: 'b', reason: 'x' }), error => error.message === 'Muat ulang');
});

test('the admin area shows the review list and confirms before closing', () => {
  assert.match(read('src/pages/verification/AdminDashboard.tsx'), /<PaymentsPanel \/>/);
  assert.match(read('src/components/admin/PaymentsPanel.tsx'), /<FlaggedPayments \/>/);
  const view = read('src/components/admin/FlaggedPayments.tsx');
  assert.match(view, /window\.confirm\(/);
  for (const key of view.match(/"ad-flag-[a-z-]+"/g)) {
    // Setiap teks ada dalam dua bahasa.
    assert.equal(read('src/i18n/i18n.ts').split(`${key}:`).length - 1, 2, key);
  }
});
