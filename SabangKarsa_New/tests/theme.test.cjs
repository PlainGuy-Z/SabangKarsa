const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Theme classes only exist if the stylesheet the app loads maps them.
test('the loaded stylesheet exposes every theme colour to Tailwind', () => {
  assert.match(read('src/main.tsx'), /import '\.\/index\.css'/);
  const css = read('src/index.css');
  const colours = [
    'background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground',
    'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground',
    'accent', 'accent-foreground', 'destructive', 'destructive-foreground', 'border', 'input', 'ring',
  ];
  for (const name of colours) {
    assert.ok(css.includes(`--color-${name}: var(--${name});`), `--color-${name} is not mapped`);
  }
});

test('dark: classes follow the theme toggle, not the operating system', () => {
  assert.match(read('src/index.css'), /@custom-variant dark \(&:is\(\.dark \*\)\);/);
});

test('admin screens keep to one palette: teal, amber for waiting, red for problems', () => {
  const dir = 'src/components/admin';
  const files = fs.readdirSync(path.join(root, dir)).map(name => `${dir}/${name}`).concat('src/pages/verification/AdminDashboard.tsx');
  for (const file of files) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /(bg|text|border)-(emerald|green|teal|blue|purple|yellow|orange)-\d/, file);
  }
});

test('admin lists stay short: contact details live in one shared detail modal', () => {
  const read = name => fs.readFileSync(path.join(root, `src/components/admin/${name}.tsx`), 'utf8');
  for (const name of ['TransactionTable', 'FlaggedPayments', 'UsersPanel', 'VerificationPanel']) {
    const file = read(name);
    assert.match(file, /<DataTable/, `${name} uses the shared table`);
    const columns = file.slice(file.indexOf('columns={['), file.indexOf(']}', file.indexOf('columns={[')));
    assert.doesNotMatch(columns, /email|no_hp|phone|telepon|alamat/, name);
  }
  assert.match(read('DataTable'), /<DetailButton/);
  for (const name of ['TransactionModal', 'FlaggedPayments', 'UserDetailModal']) assert.match(read(name), /<Modal/, name);
  assert.match(read('TransactionTable'), /<TransactionModal/);
});
