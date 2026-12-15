const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function load(file, { fetch, modules = {}, globals = {} } = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports, fetch, URLSearchParams, ...globals,
    require: name => {
      if (name === './api') return { API_URL: '/api' };
      if (name in modules) return modules[name];
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return module.exports;
}

test('page numbers show the ends, the neighbours, and gaps', () => {
  const { pageNumbers } = load('src/lib/pagination.ts');
  const show = (page, total) => pageNumbers(page, total).join(' ');

  assert.equal(show(1, 1), '1');
  assert.equal(show(3, 7), '1 2 3 4 5 6 7');
  assert.equal(show(1, 20), '1 2 3 4 5 gap 20');
  assert.equal(show(10, 20), '1 gap 9 10 11 gap 20');
  assert.equal(show(20, 20), '1 gap 16 17 18 19 20');
});

test('only the offered page sizes are accepted from the address bar', () => {
  const { readPage, readLimit } = load('src/lib/pagination.ts');

  assert.deepEqual([readPage('3'), readPage(null), readPage('-2'), readPage('x')], [3, 1, 1, 1]);
  assert.deepEqual([readLimit('20'), readLimit('50'), readLimit('1000'), readLimit(null)], [20, 50, 10, 10]);
});

test('empty parameters stay out of the request', () => {
  const { toQuery } = load('src/lib/http.ts');

  assert.equal(toQuery({ page: 2, limit: 9, q: '', type: undefined, mine: 1 }), 'page=2&limit=9&mine=1');
  assert.equal(toQuery({ q: 'a&b c' }), 'q=a%26b+c');
});

test('a read sends the session and turns a refusal into an error', async () => {
  let request;
  const { getJson, HttpError } = load('src/lib/http.ts', {
    fetch: async (url, options) => {
      request = { url, options };
      return url.endsWith('ok') ? Response.json({ a: 1 }) : Response.json({ error: 'Hanya admin' }, { status: 403 });
    },
  });

  assert.equal((await getJson('ok')).a, 1);
  assert.equal(request.url, '/api/ok');
  assert.equal(request.options.credentials, 'include');
  await assert.rejects(getJson('admin/users'), error => error instanceof HttpError && error.status === 403 && error.message === 'Hanya admin');
});

test('only a 404 or a malformed id means a listing is missing; being busy or offline does not', () => {
  const { isMissing, HttpError } = load('src/lib/http.ts');

  assert.equal(isMissing(new HttpError(404, 'Tidak ditemukan')), true);
  assert.equal(isMissing(new HttpError(400, 'ID tidak valid')), true);
  for (const error of [new HttpError(429, 'Terlalu banyak'), new HttpError(500, 'x'), new HttpError(503, 'x'), new TypeError('Failed to fetch'), null]) {
    assert.equal(isMissing(error), false, String(error));
  }
});

test('signing out or in tells the data cache to forget the previous account', async () => {
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const { signOut, completeSignIn, onSessionChange } = load('src/lib/session.ts', {
    fetch: async url => Response.json(url.endsWith('/token') ? { active: true } : {}),
    globals: { localStorage: storage, AbortController, setTimeout, clearTimeout, console },
  });
  let changes = 0;
  onSessionChange(() => { changes += 1; });

  await signOut();
  await completeSignIn({ id: 'x' });

  assert.equal(changes, 2);
});

test('every pagination and new admin text exists in both languages', () => {
  const texts = read('src/i18n/i18n.ts');
  const used = [
    'src/components/Pagination.tsx',
    'src/components/admin/AdminSidebar.tsx',
    'src/components/admin/UsersPanel.tsx',
    'src/components/admin/VerificationPanel.tsx',
  ].flatMap(file => [...read(file).matchAll(/["'](pg-[a-z0-9-]+|ad-(?:menu|search|role|verif)-[a-z0-9-]+)["']/g)].map(m => m[1]));

  assert.ok(used.length > 5);
  for (const key of new Set(used)) assert.equal(texts.split(`"${key}":`).length - 1, 2, key);
});
