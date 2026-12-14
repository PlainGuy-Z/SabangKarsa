const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const files = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? files(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);

function load() {
  const module = { exports: {} };
  const code = ts.transpileModule(read('src/lib/format.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports });
  return module.exports;
}

test('money uses dots for thousands', () => {
  const { rupiah } = load();
  assert.equal(rupiah(200000), 'Rp 200.000');
  assert.equal(rupiah('10000000'), 'Rp 10.000.000');
  assert.equal(rupiah(undefined), 'Rp 0');
});

test('a booking day is day-month-year and does not move with the device time zone', t => {
  const { formatDay } = load();
  const before = process.env.TZ;
  t.after(() => (before === undefined ? delete process.env.TZ : (process.env.TZ = before)));
  for (const zone of ['Asia/Jakarta', 'America/Los_Angeles', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    assert.equal(formatDay('2027-04-01T00:00:00.000Z', 'id'), '1 Apr 2027', zone);
    assert.equal(formatDay('2027-04-01', 'EN'), '1 Apr 2027', zone);
    assert.equal(formatDay('2027-08-10T00:00:00.000Z', 'id'), '10 Agu 2027', zone);
  }
});

test('no page formats numbers or dates the old way', () => {
  for (const file of files('src').filter(name => /\.(tsx?|json)$/.test(name))) {
    const text = read(file);
    assert.doesNotMatch(text, /toLocale(Date|Time)?String\(\)/, file);
    assert.doesNotMatch(text, /["']en-(EN|US)["']/, file);
    assert.doesNotMatch(text, /(Rp|IDR) ?\d{1,3},\d{3}/, file);
    assert.doesNotMatch(text, /"price": "[^"]*\d,\d{3}/, file);
  }
});
