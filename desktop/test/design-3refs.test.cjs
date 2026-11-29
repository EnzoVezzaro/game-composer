// design-3refs visual pass: the three owner reference screens set the cream +
// lime direction for every view; the owner explicitly kept the pixel faces.
// These checks codify the visual tokens and the new decorative markup without
// weakening any feature assertion in the pre-existing suites.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const REPO = path.join(ROOT, '..');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

const tokens = read(SRC, 'styles', 'tokens.css');
const styles = read(SRC, 'styles.css');
const views = read(SRC, 'styles', 'views.css');
const html = read(SRC, 'index.html');
const settingsView = read(SRC, 'views', 'settings.js');
const island = require('../src/scenes/voxel-island.js');

test('owner direction keeps the pixel display and caps faces', () => {
  assert.match(tokens, /--display:\s*'Kitty Pixel'/);
  assert.match(tokens, /--caps:\s*'Kitty Caps'/);
  assert.match(tokens, /url\('\.\.\/assets\/fonts\/silkscreen-700\.woff2'\)/);
  assert.doesNotMatch(tokens, /Kitty Round|Fredoka/);
});

test('cream ground, white cards and one lime action colour are tokens, not local literals', () => {
  const light = tokens.slice(tokens.indexOf(':root {'), tokens.indexOf(':root[data-theme'));
  for (const [name, value] of [
    ['--ground', '#f7f5ea'], ['--rail', '#fbfaf3'], ['--surface', '#ffffff'],
    ['--ink', '#1f2430'], ['--lime', '#c7f144'], ['--lime-line', '#a9d636'],
  ]) assert.match(light, new RegExp(`${name}:\\s*${value}`), name);
  const dark = tokens.slice(tokens.indexOf(":root[data-theme='dark']"), tokens.indexOf("@media (prefers-color-scheme"));
  for (const [name, value] of [['--ground', '#12151b'], ['--surface', '#1e222b'], ['--lime', '#c7f144']]) {
    assert.match(dark, new RegExp(`${name}:\\s*${value}`), `dark ${name}`);
  }
  assert.match(tokens, /--radius-l:\s*20px/);
  assert.match(tokens, /--rail-width:\s*212px/);
});

test('the rail keeps every destination and adds the owner SETTINGS group label', () => {
  for (const id of ['nav-project', 'nav-sandboxes']) assert.match(html, new RegExp(`id="${id}"`));
  for (const route of ['registry', 'consoles', 'settings']) assert.match(html, new RegExp(`data-route="${route}"`));
  assert.match(html, /id="rail-settings-label" data-i18n="rail.settings"/);
  assert.match(html, /class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png" alt="Kitty" width="184" height="184"/);
  const en = read(SRC, 'i18n', 'en.js');
  const es = read(SRC, 'i18n', 'es.js');
  assert.match(en, /'rail.settings':"Settings"/);
  assert.match(es, /'rail.settings':"Ajustes"/);
  assert.match(styles, /\.rail-button\[aria-current="page"\]\s*\{[^}]*background: var\(--lime\)/);
  assert.doesNotMatch(styles, /\.rail-button\[aria-current="page"\]::before\s*\{\s*content: ''/);
});

test('cards, stepper and settings sub-navigation use the rounded card rhythm', () => {
  assert.match(styles, /\.quick-start button\s*\{[^}]*border-radius: var\(--radius-l\)/);
  assert.match(styles, /\.status-chip\s*\{[^}]*border-radius: var\(--pill\)/);
  assert.match(views, /\.stepper li\s*\{[^}]*border-radius: var\(--pill\)/);
  assert.match(views, /\.library-tabs\s*\{[^}]*border-radius: var\(--pill\)/);
  assert.match(views, /\.settings-section\s*\{[^}]*border-radius: var\(--radius-l\)/);
});

test('settings keeps all nine groups, adds glyphs and a decorative mascot', () => {
  for (const group of ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about']) {
    assert.match(settingsView, new RegExp(`data-group="\\$\\{g\\}"`), 'group buttons still drive navigation');
    assert.ok(settingsView.includes(`'${group}'`), group);
  }
  assert.match(settingsView, /GROUP_ICONS/);
  assert.match(settingsView, /class="settings-art"/);
  assert.match(settingsView, /logo\/kitty-peek\.png/);
  assert.match(settingsView, /pixel\/grass-block\.svg/);
  assert.match(views, /\.settings-section\[data-group='about'\] \.settings-art \{ display: none; \}/);
});

test('studio hero island is brighter but keeps its tested voxel contract', () => {
  assert.equal(island.COLORS.case, '#e6ebee');
  assert.equal(island.COLORS.screen, '#79c4ea');
  assert.equal(island.COLORS.lime, '#c7f144');
  const built = island.buildIsland('kitty');
  assert.ok(built.solid.length > 200);
  assert.ok(built.fine.some((v) => v.color === island.COLORS.lime));
  assert.ok(built.clouds.length > 0);
  assert.ok(fs.existsSync(path.join(ROOT, 'assets', 'brand', 'pixel', 'island.png')));
});

test('native player overlay is restyled without losing hide, play or checkpoint controls', () => {
  const player = read(REPO, 'templates', '02-nes-local-homebrew', 'image', 'player.html');
  assert.match(player, /body\[data-controls="hidden"\] #hidden-hint\{display:block\}/);
  assert.match(player, /#controls\[hidden\]\{display:none\}/);
  assert.match(player, /e\.code === 'KeyH'/);
  for (const id of ['toggle-controls', 'controls', 'screen', 'start', 'save', 'load', 'status']) {
    assert.match(player, new RegExp(`id="${id}"`), id);
  }
  assert.match(player, /#c7f144/, 'lime accent is on the overlay');
  assert.match(player, /border-radius:12px/, 'rounded control buttons');
});

test('design screenshots harness asserts real views and a feature checklist', () => {
  const steps = read(ROOT, 'docs', 'screenshots', 'design-3refs', 'capture-steps.cjs');
  for (const phrase of ['01-studio-home', '02-worlds', '08-create-select', '11-manifest-editor', '13-settings-appearance', '16-tour-step-3']) {
    assert.ok(steps.includes(phrase), phrase);
  }
  for (const feature of ['open-file', 'Phone controller', 'Edit manifest', 'rail-settings']) {
    assert.ok(steps.includes(feature) || html.includes(feature), feature);
  }
});
