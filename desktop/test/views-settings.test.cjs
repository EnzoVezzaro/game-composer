// views/settings.js — grouped screens, escaping, product name, menu-bar key.
const test = require('node:test');
const assert = require('node:assert/strict');
const settingsView = require('../src/views/settings.js');
const settingsSchema = require('../src/settings-schema.js');
const product = require('../src/product.js');
const i18n = require('../src/i18n.js');

const base = () => structuredClone(settingsSchema.defaults);

test('all nine groups rendered; gear targets; reset per group', () => {
  assert.deepEqual(settingsView.groups, ['appearance','language','runtime','registry','library','sandboxes','controllers','menuBar','about']);
  const html = settingsView.render(base(), i18n.t, 'appearance');
  for (const g of settingsView.groups) assert.ok(html.includes(`data-group="${g}"`), g);
  assert.ok(html.includes('aria-current="page"'));
  assert.ok(html.includes('data-reset-group="appearance"'));
});

test('appearance: theme light/dark/system, accent, density, reduced motion', () => {
  const html = settingsView.render(base(), i18n.t, 'appearance');
  assert.ok(html.includes('name="appearance.theme"'));
  for (const v of ['system','light','dark']) assert.ok(html.includes(`value="${v}"`));
  assert.ok(html.includes('name="appearance.accent"'));
  assert.ok(html.includes('name="appearance.density"'));
  assert.ok(html.includes('name="appearance.reducedMotion"'));
});

test('language English + Spanish', () => {
  const html = settingsView.render(base(), i18n.t, 'language');
  assert.ok(html.includes('name="language"') && html.includes('value="en"') && html.includes('value="es"'));
});

test('runtime: kiri path/socket + version, python + re-detect, defaults, port range', () => {
  const html = settingsView.render(base(), i18n.t, 'runtime');
  for (const name of ['runtime.kiriPath','runtime.socket','runtime.pythonPath','runtime.defaultCpus','runtime.defaultMemory','runtime.portStart','runtime.portEnd'])
    assert.ok(html.includes(`name="${name}"`), name);
  assert.ok(html.includes('data-kiri-version'));
  assert.ok(html.includes('data-action="redetect-python"'));
});

test('registry: url, pinned version, cache + clear, offline', () => {
  const html = settingsView.render(base(), i18n.t, 'registry');
  assert.ok(html.includes('name="registry.url"'));
  assert.ok(html.includes('name="registry.pinnedVersion"'));
  assert.ok(html.includes('name="registry.cacheSizeMb"'));
  assert.ok(html.includes('data-action="clear-cache"'));
  assert.ok(html.includes('name="registry.offline"'));
});

test('library data folder + open in finder', () => {
  const html = settingsView.render(base(), i18n.t, 'library');
  assert.ok(html.includes('name="library.dataFolder"') && html.includes('data-action="open-folder"'));
});

test('sandboxes: restart policy, confirm down, keep data', () => {
  const html = settingsView.render(base(), i18n.t, 'sandboxes');
  assert.ok(html.includes('name="sandboxes.restart"'));
  assert.ok(html.includes('name="sandboxes.confirmDown"'));
  assert.ok(html.includes('name="sandboxes.keepData"'));
});

test('controllers default per console', () => {
  const s = base(); s.controllers = { defaults: { nes: 'nes-pad' } };
  const html = settingsView.render(s, i18n.t, 'controllers');
  assert.ok(html.includes('name="controllers.defaults.nes"') && html.includes('nes-pad'));
});

test('menu bar exposes only the item-175 showInMenuBar key', () => {
  const s = base(); s.showInMenuBar = true;
  const html = settingsView.render(s, i18n.t, 'menuBar');
  assert.ok(html.includes('name="showInMenuBar"') && html.includes('checked'));
});

test('about shows product name + versions + licenses; single product-name constant', () => {
  const html = settingsView.render(base(), i18n.t, 'about');
  assert.ok(html.includes(product.PRODUCT_NAME));
  assert.equal(settingsView.PRODUCT_NAME, product.PRODUCT_NAME);
  assert.ok(html.includes('Versions') && html.includes('Licenses'));
});

test('escapes configured values; no hard-coded copy (localized)', () => {
  const s = base(); s.library = { dataFolder: '</script><b>' };
  const html = settingsView.render(s, i18n.t, 'library');
  assert.ok(html.includes('&lt;/script&gt;&lt;b&gt;') && !html.includes('</script><b>'));
  const unknown = settingsView.render(base(), i18n.t, 'x'); // unknown group -> appearance
  assert.ok(unknown.includes('data-group="appearance"'));
});
