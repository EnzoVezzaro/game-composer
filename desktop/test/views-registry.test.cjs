// views/registry.js — marketplace grid, chips, search, detail; escaping; i18n.
const test = require('node:test');
const assert = require('node:assert/strict');
const registry = require('../src/views/registry.js');
const i18n = require('../src/i18n.js');
const { t } = { t: i18n.t };

const entry = {
  kind: 'game', id: '8bit-table-tennis', name: '8-Bit Table Tennis', publisher: 'Carmelorczyk',
  version: '1.0.0', license: 'MIT', verified: true, description: 'A tiny homebrew NES game.',
  sourceUrl: 'https://example.test/source', consoles: ['nes'],
};

test('filter: kind chip, console, and case-insensitive query', () => {
  const all = [entry, { kind: 'console', id: 'jsnes-nes', name: 'JSNES NES', consoles: [] }, { kind: 'controller', id: 'nes-pad', name: 'NES Pad', consoles: ['nes'] }];
  assert.equal(registry.filter(all, { kind: 'game' }).length, 1);
  assert.equal(registry.filter(all, { kind: 'controller', consoleId: 'nes' }).length, 1);
  assert.equal(registry.filter(all, { query: 'nes' }).length, 3);
  assert.equal(registry.filter(all, { query: 'PAD' }).length, 1);
  assert.equal(registry.filter(all, {}).length, 3);
});

test('cards show kind, name, publisher, version, license, verified badge; escape user strings', () => {
  const html = registry.cards([{ ...entry, name: '<img src=x onerror=alert(1)>' }], t);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('data-kind="game"'));
  assert.ok(html.includes('Carmelorczyk'));
  assert.ok(html.includes('1.0.0'));
  assert.ok(html.includes('MIT'));
  assert.ok(html.includes('data-verified'));
  assert.ok(html.includes('data-action="detail"'));
  assert.ok(html.includes('Verified checksum'));
});

test('empty registry is localized; nothing rendered for unknown data', () => {
  assert.ok(registry.cards([], t).includes('No entries found'));
  assert.ok(registry.cards([], key => key).includes('empty.registry'));
});

test('detail page: description, version, license, source link, add + use actions', () => {
  const html = registry.detail(entry, t);
  assert.ok(html.includes('A tiny homebrew NES game.'));
  assert.ok(html.includes('https://example.test/source'));
  assert.ok(html.includes('rel="noreferrer noopener"'));
  assert.ok(html.includes('Add to library'));
  assert.ok(html.includes('Use in new sandbox'));
  assert.ok(html.includes('MIT'));
});

test('detail escapes malicious fields and a bad source URL', () => {
  const html = registry.detail({ id: 'x', name: '<script>', description: '<b>', sourceUrl: '" onmouseover="x' }, t);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('onmouseover="x"'));
});

test('kinds cover the four marketplace kinds', () => {
  assert.deepEqual(registry.KINDS, ['template', 'console', 'game', 'controller']);
});

test('platform filter spans consoles, games, templates and controller mappings', () => {
  const all = [
    { kind: 'console', id: 'ejs-gba-mgba', name: 'GBA (mGBA)', platform: 'gba', core: 'gba', model: 'Game Boy Advance' },
    { kind: 'game', id: 'db-xniq', name: 'xniq', platform: 'gba', consoles: ['ejs-gba-mgba'], tags: ['homebrew'] },
    { kind: 'template', id: '10-console-duo', name: 'Duo', consoles: ['nes', 'snes'] },
    { kind: 'controller', id: 'gba-pad', name: 'GBA pad', defaultMapping: { gba: {} } },
    { kind: 'controller', id: 'xbox-pad', name: 'Xbox', defaultMapping: { gba: {}, nes: {}, md: {} } },
  ];
  assert.deepEqual(registry.platformsOf(all[3]), ['gba']);
  assert.deepEqual(registry.platformsOf(all[2]), ['nes', 'snes']);
  // Controllers do not add platforms nobody can run (md has no console).
  assert.deepEqual(registry.platforms(all), ['gba', 'nes', 'snes']);
  assert.deepEqual(registry.filter(all, { platform: 'GBA' }).map((e) => e.id), ['ejs-gba-mgba', 'db-xniq', 'gba-pad', 'xbox-pad']);
  assert.deepEqual(registry.filter(all, { platform: 'nes', kind: 'controller' }).map((e) => e.id), ['xbox-pad']);
  assert.deepEqual(registry.filter(all, { query: 'game boy advance' }).map((e) => e.id), ['ejs-gba-mgba']);
  assert.deepEqual(registry.filter(all, { query: 'homebrew' }).map((e) => e.id), ['db-xniq']);
});
