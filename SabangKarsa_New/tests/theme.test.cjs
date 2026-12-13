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
