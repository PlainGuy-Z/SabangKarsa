const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function loadListing(fetch) {
  const module = { exports: {} };
  const code = ts.transpileModule(read('src/lib/listing.ts'), {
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

// The server enum is the source of truth for what a rental can be.
const serverTypes = () => JSON.parse(
  fs.readFileSync(path.join(root, '../SabangKarsaBE_New/models/Rental.js'), 'utf8').match(/enum: (\[[^\]]+\])/)[1]);

test('rental types offered to sellers are exactly the ones the server accepts', () => {
  assert.deepEqual([...loadListing().RENTAL_TYPES].sort(), serverTypes().sort());
});

test('rental form sends fixed values, only the labels are translated', () => {
  const form = read('src/components/dashboardseller/RentalForm.tsx');
  assert.match(form, /RENTAL_TYPES/);
  assert.doesNotMatch(form, /options=\{\[t\(/);
});

test('every category filter on the rental page points at a real type', () => {
  const page = read('src/pages/layanan/rentaldansupir/RentalPage.tsx');
  const keys = [...page.matchAll(/if \(cat === t\("rpg-cat-\d"\)\) return "([^"]+)";/g)].map(m => m[1]);
  assert.equal(keys.length, 3);
  for (const key of keys) assert.ok(serverTypes().includes(key), key);
});

test('a saved listing resolves and sends the session cookie', async () => {
  let request;
  const { saveListing } = loadListing(async (url, options) => {
    request = { url, options };
    return new Response('{}', { status: 201 });
  });
  await saveListing('rental', 'POST', 'body');
  assert.equal(request.url, '/api/rental');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.body, 'body');
});

for (const [label, response, expected] of [
  ['server message', () => Response.json({ error: 'Data tidak valid: type' }, { status: 400 }), 'Data tidak valid: type'],
  ['limiter message', () => Response.json({ message: 'Coba lagi nanti' }, { status: 429 }), 'Coba lagi nanti'],
  ['non-JSON answer', () => new Response('<html>', { status: 502 }), 'HTTP 502'],
]) {
  test(`a rejected save throws the ${label}`, async () => {
    const { saveListing } = loadListing(async () => response());
    await assert.rejects(saveListing('rental', 'POST'), error => error.message === expected);
  });
}

for (const name of ['RentalForm', 'PenginapanForm', 'TourGuideForm']) {
  test(`${name} reports a rejected save and keeps what was typed`, () => {
    const form = read(`src/components/dashboardseller/${name}.tsx`);
    assert.doesNotMatch(form, /await fetch\(/);
    assert.match(form, /saveListing\(/);
    assert.match(form, /catch \(e\) \{[\s\S]{0,200}alert\(/);
  });
}

test('reading a listing sends the session so the owner keeps seeing contacts', async () => {
  let request;
  const { fetchListing } = loadListing(async (url, options) => {
    request = { url, options };
    return Response.json([]);
  });
  await fetchListing('rental');
  assert.equal(request.url, '/api/rental');
  assert.equal(request.options.credentials, 'include');
});

const CONTACT_PAGES = [
  'src/pages/layanan/dashboard/DashboardPage.tsx',
  'src/pages/layanan/penginapan/PenginapanDetailPage.tsx',
  'src/pages/layanan/rentaldansupir/DetailRentalPage.tsx',
  'src/pages/layanan/tourguide/DetailTourGuidePage.tsx',
];

for (const page of CONTACT_PAGES) {
  test(`${path.basename(page)} never reads a listing without the session`, () => {
    const source = read(page);
    assert.match(source, /fetchListing\(/);
    assert.doesNotMatch(source, /fetch\(`\$\{API_URL\}\/(rental|penginapan|tourguides)(\/\$\{id\})?`\)/);
  });
}

for (const page of CONTACT_PAGES.slice(1)) {
  test(`${path.basename(page)} masks contacts the server held back`, () => {
    assert.match(read(page), /signedIn && !\w+\.kontakDisembunyikan/);
  });
}

// A detail page that loads slowly sends the visitor back to itself; a wrong path lands on the 404 page.
test('slow detail pages return to a route that exists', () => {
  const routes = [...read('src/App.tsx').matchAll(/path="([^"]+)"/g)].map(([, route]) => route);
  const pages = [
    'src/pages/layanan/tourguide/DetailTourGuidePage.tsx',
    'src/pages/layanan/rentaldansupir/DetailRentalPage.tsx',
    'src/pages/layanan/penginapan/PenginapanDetailPage.tsx',
  ];
  for (const page of pages) {
    const [, target] = read(page).match(/onComplete=\{\(\) => navigate\(`([^`]+)`\)\}/);
    assert.ok(routes.includes(target.replace('${id}', ':id')), `${page} returns to ${target}`);
  }
});
