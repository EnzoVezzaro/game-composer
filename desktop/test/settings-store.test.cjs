// settings-store.cjs — versioned JSON, defaults, validation, migration, reset.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore, migrate } = require('../src/settings-store.cjs');
const { SETTINGS_VERSION, defaults, groups, validate } = require('../src/settings-schema.js');

function tmpFile() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-')), 'settings.json'); }

test('defaults: versioned, full shape, item-175 showInMenuBar key', () => {
  assert.equal(defaults.version, SETTINGS_VERSION);
  assert.equal(defaults.showInMenuBar, true); // the tray's own default (settings.cjs)
  assert.ok(groups.includes('appearance') && groups.includes('language') && groups.includes('runtime'));
  assert.ok(groups.includes('registry') && groups.includes('library') && groups.includes('sandboxes') && groups.includes('controllers'));
  assert.ok(!groups.includes('version') && !groups.includes('showInMenuBar'));
});

test('load returns defaults when missing or corrupt; never throws', () => {
  const store = createSettingsStore(tmpFile());
  assert.deepEqual(store.load(), { ...defaults });
  const file = tmpFile(); fs.writeFileSync(file, 'not json');
  assert.deepEqual(createSettingsStore(file).load(), { ...defaults });
});

test('save persists one versioned JSON; atomic temp rename; loads back', () => {
  const file = tmpFile(); const store = createSettingsStore(file);
  const saved = store.save({ ...defaults, language: 'es', showInMenuBar: true });
  assert.equal(saved.version, SETTINGS_VERSION);
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(onDisk.language, 'es');
  assert.equal(onDisk.showInMenuBar, true); // item-175 key preserved
  assert.equal(onDisk.version, SETTINGS_VERSION);
  assert.equal(store.load().language, 'es');
  assert.ok(!fs.existsSync(file + '.tmp'));
});

test('save rejects invalid input; validation coerces + clamps', () => {
  const store = createSettingsStore(tmpFile());
  assert.throws(() => store.save(null), TypeError);
  assert.throws(() => store.save({ ...defaults, appearance: { ...defaults.appearance, theme: 'neon' } }), TypeError);
  const { ok, value } = validate({ ...defaults, appearance: { theme: 'dark' }, runtime: { defaultCpus: -5, portStart: 99999 } });
  assert.equal(ok, true);
  assert.equal(value.appearance.theme, 'dark');
  assert.equal(value.runtime.defaultCpus, 0.1);
  assert.equal(value.runtime.portStart, 65535);
  assert.equal(value.runtime.portEnd, 65535);
  assert.equal(validate({ appearance: { theme: 'nope' } }).ok, false);
});

test('migration v0 -> v1; item-175 menuBar.showInMenuBar lifted; unknown keys dropped', () => {
  const file = tmpFile(); fs.writeFileSync(file, JSON.stringify({ version: 0, language: 'en', theme: 'dark', junk: 1 }));
  const loaded = createSettingsStore(file).load();
  assert.equal(loaded.version, SETTINGS_VERSION);
  assert.equal(loaded.appearance.theme, 'dark');
  assert.equal(loaded.junk, undefined);
  const v175 = migrate({ version: 1, menuBar: { showInMenuBar: true } });
  assert.equal(v175.showInMenuBar, true);
  const file2 = tmpFile(); fs.writeFileSync(file2, JSON.stringify({ menuBar: { showInMenuBar: true } }));
  assert.equal(createSettingsStore(file2).load().showInMenuBar, true);
});

test('reset per group; menuBar + showInMenuBar reset; unknown group rejected', () => {
  const file = tmpFile(); const store = createSettingsStore(file);
  store.save({ ...defaults, language: 'es', appearance: { ...defaults.appearance, theme: 'dark' }, showInMenuBar: false });
  const reset = store.resetGroup('appearance');
  assert.equal(reset.appearance.theme, 'system');
  assert.equal(reset.language, 'es'); // other groups untouched
  const menu = store.resetGroup('menuBar');
  assert.equal(menu.showInMenuBar, true);
  assert.throws(() => store.resetGroup('nope'), RangeError);
});

test('prototype pollution keys are ignored', () => {
  const { value } = validate({ controllers: { defaults: { __proto__: 'x', nes: 'nes-pad' } }, __proto__: { polluted: true } });
  assert.equal(value.controllers.defaults.nes, 'nes-pad');
  assert.equal({}.polluted, undefined);
});
