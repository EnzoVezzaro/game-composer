// Item 191 — Opus full-page review guards. Styles and markup only; these
// tests pin the fixes so a later pass cannot silently undo them, and confirm
// the controls they restyle are still rendered.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const html = read(SRC, 'index.html');
const css = read(SRC, 'styles', 'opus-pages.css');
const shell = read(SRC, 'shell.js');
const library = read(SRC, 'views', 'library.js');

test('opus-pages stylesheet loads last, after views.css', () => {
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(sheets.slice(-2), ['./styles/views.css', './styles/opus-pages.css']);
});

test('library cards no longer inherit the Worlds card-head action column', () => {
  assert.match(css, /\.library-grid \.card-actions \{[^}]*grid-column: auto;[^}]*grid-row: auto;/);
  assert.match(css, /\.library-grid article \{[^}]*flex-direction: column;/);
  // Edit, Remove and favourite controls are still rendered by the view.
  assert.match(library, /data-action="edit"/);
  assert.match(library, /data-action="remove"/);
  assert.match(library, /data-favorite=/);
});

test('create source picker keeps all four sources and tags each for its glyph', () => {
  for (const type of ['template', 'library', 'local', 'url']) {
    assert.ok(shell.includes(`['${type}', t('create.source`), type);
    assert.match(css, new RegExp(`\\.source-option\\[data-source='${type}'\\]::before`));
  }
  assert.match(shell, /className: 'source-option', dataset: \{ source: type \}, 'aria-pressed'/);
  assert.match(css, /\.source-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
});

test('empty states are friendly cards with the mascot, same text element', () => {
  assert.match(css, /\[data-empty\]::before \{[^}]*kitty-cat\.png/);
  assert.match(css, /\.catalog-grid > \[data-empty\] \{ grid-column: 1 \/ -1;/);
});

test('voxel stage lift applies in light only; dark keeps the original grade', () => {
  assert.match(css, /:root \{ --stage-lift: 1\.38; \}/);
  assert.match(css, /:root\[data-theme='dark'\] \{ --stage-lift: 1; \}/);
  assert.match(css, /:root\[data-theme='system'\] \{ --stage-lift: 1; \}/);
});

test('rail keeps the transparent full-Kitty logo at its declared size', () => {
  assert.match(html, /class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png" alt="Kitty" width="184" height="184"/);
  assert.match(css, /\.rail-mark \{ margin: -26px auto -34px; \}/);
});

test('every asset referenced by opus-pages.css exists', () => {
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 5);
  for (const url of urls) assert.ok(fs.existsSync(path.join(SRC, 'styles', url)), url);
});

test('settings decoration is removed (owner feedback)', () => {
  const settingsView = read(SRC, 'views', 'settings.js');
  assert.doesNotMatch(settingsView, /settings-art/);
  assert.doesNotMatch(css, /settings-art/);
  assert.doesNotMatch(read(SRC, 'styles', 'views.css'), /settings-art/);
});

test('light themes use a logo variant with a readable tagline; dark keeps the original', () => {
  assert.match(html, /<img class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png" alt="Kitty" width="184" height="184" \/>\n\s*<img class="rail-mark rail-mark-light" src="\.\.\/assets\/brand\/kitty-logo-light\.png" alt="Kitty" width="184" height="184" \/>/);
  assert.ok(fs.existsSync(path.join(SRC, '..', 'assets', 'brand', 'kitty-logo-light.png')));
  assert.match(css, /:root:not\(\[data-theme='dark'\]\) \.rail-mark-light \{ display: block; \}/);
  assert.match(css, /:root\[data-theme='system'\] \.rail-mark-light \{ display: none; \}/);
});
