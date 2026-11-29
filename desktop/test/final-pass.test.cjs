// Final verification pass against kitti_screen.png: truthful empty states,
// Spanish coverage of Studio/Worlds status copy, a legible rail logo in the
// light grade and a read-only template preview on the Select stage.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');
const library = require('../src/views/library.js');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');
const i18n = require('../src/i18n.js');

test('library empty tab does not claim the whole library is empty when another tab has entries', () => {
  const t = (key, vars) => i18n.t(key, vars);
  const onlyGames = { consoles: [], games: [{ id: 'g1', title: 'Game', platform: 'nes' }], controllers: [] };
  const consoles = library.render(onlyGames, 'consoles', t);
  assert.ok(!consoles.includes('library is empty'), consoles);
  assert.ok(consoles.includes(en['empty.libraryKind.consoles']));
  assert.ok(consoles.includes('data-action="add"'), 'the tab keeps its one next step');
  // Truly empty library keeps the original line.
  assert.ok(library.render({ consoles: [], games: [], controllers: [] }, 'consoles', t).includes('library is empty'));
});

test('Studio and Worlds status lines go through i18n with Spanish text', () => {
  const renderer = read('renderer.js');
  const keys = ['home.opening', 'home.checkingPython', 'home.needsPython', 'home.openPath', 'home.projectsOpen',
    'worlds.reopenedOne', 'worlds.reopened', 'worlds.openFirst', 'worlds.projectsOneInstance', 'worlds.projectsInstances',
    'top.noProject', 'top.projectsCount', 'stage.total'];
  for (const key of keys) {
    assert.ok(renderer.includes(`tr('${key}'`), `${key} is used by the renderer`);
    assert.ok(en[key], `${key} en`);
    assert.ok(es[key] && es[key] !== '', `${key} es`);
  }
  assert.notEqual(es['home.projectsOpen'], en['home.projectsOpen']);
  // Pills and the detail status use the localized status labels, not the raw English map.
  assert.ok(!renderer.includes('text: `${model.STATUS_LABELS[status]}${extra}`'));
  assert.ok(renderer.includes('ui.detailStatus.textContent = statusText(row.status)'));
});

test('Review & Launch labels the validation row once, not "Manifest is valid: Manifest is valid"', () => {
  const shell = read('shell.js');
  assert.ok(shell.includes("[t('create.validation'), w.validation ?"));
  assert.ok(!shell.includes("[t('status.valid'), w.validation ?"));
});

test('Select shows a picked template through the read-only registry.preview only', () => {
  const shell = read('shell.js');
  const start = shell.indexOf('async function selectStage()');
  const body = shell.slice(start, shell.indexOf('const sources', start));
  assert.ok(body.includes("request('registry.preview', { kind: 'template', id: w.source.id })"));
  assert.ok(!/sandbox\.create|lifecycle|'up'/.test(body), 'Select never creates or starts anything');
  assert.ok(en['create.templatePicked'].includes('{id}') && es['create.templatePicked'].includes('{id}'));
});

test('the owner logo stays the rail mark and sits on its own night ground in the light grade only', () => {
  const html = read('index.html');
  assert.match(html, /<img class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png" alt="Kitty"/);
  const tokens = read('styles/tokens.css');
  assert.equal((tokens.match(/--logo-plate:/g) || []).length, 3, 'light, dark and system-dark define the plate');
  assert.match(tokens, /--logo-plate: #100b18;/);
  assert.equal((tokens.match(/--logo-plate: transparent;/g) || []).length, 2);
  const css = read('styles.css');
  assert.match(css, /\.rail-mark \{[^}]*background: var\(--logo-plate, transparent\)/);
  assert.match(css, /\.rail-mark \{[^}]*object-view-box: inset\(/);
});

test('Discover filtered-empty block spans the whole grid', () => {
  assert.match(read('styles/views.css'), /p\[data-empty="registry"\] \{ grid-column: 1 \/ -1; \}/);
});

test('Library cards keep a full-width cover: the Worlds card-actions grid placement does not leak in', () => {
  assert.match(read('styles/views.css'), /\.library-grid \.card-actions \{[^}]*grid-column: 1 \/ -1; grid-row: auto;/);
});

test('bottom-bar Worlds count sits on the icon instead of wrapping under the label', () => {
  const css = read('styles.css');
  const narrow = css.slice(css.indexOf('@media (max-width: 700px)'));
  assert.match(narrow, /\.rail-count \{ position: absolute;/);
});
