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

test('cards show game metadata without suggesting a launch was verified and escape user strings', () => {
  const html = registry.cards([{ ...entry, name: '<img src=x onerror=alert(1)>' }], t);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('data-kind="game"'));
  assert.ok(html.includes('Carmelorczyk'));
  assert.ok(html.includes('1.0.0'));
  assert.ok(html.includes('MIT'));
  assert.ok(!html.includes('data-verified'));
  assert.ok(html.includes('data-action="detail"'));
  assert.ok(!html.includes('Verified checksum'));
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
  assert.ok(html.includes('checks the source file, not whether it runs'));
  assert.ok(!html.includes('data-verified'));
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

// QA sweep 2026-11-29: templates cannot go in the library (library.add rejects
// them), so the detail page must not offer an Add button that always fails.
test('template detail offers Use but no Add to library', () => {
  const html = registry.detail({ kind: 'template', id: '01-nes-url-homebrew', name: 'NES URL homebrew' }, t);
  assert.ok(html.includes('Use in new sandbox'));
  assert.ok(!html.includes('data-action="add"'));
  assert.ok(registry.detail({ ...entry }, t).includes('data-action="add"'));
});

test('detail without a source URL renders no dead "#" link', () => {
  const html = registry.detail({ kind: 'console', id: 'jsnes-nes', name: 'JSNES' }, t);
  assert.ok(!html.includes('href="#"'));
  assert.ok(!html.includes(t('registry.source')));
});

// QA sweep 2026-11-29: the "Compatible console" filter listed raw ids and mixed
// platforms ("n64") with emulator cores ("gopher64-n64") in one alphabetical list.
test('console filter options are readable: platforms first, then named consoles', () => {
  const catalog = [
    { kind: 'console', id: 'gopher64-n64', name: 'gopher64 (N64, aarch64)', platform: 'n64' },
    { kind: 'console', id: 'jsnes-nes', name: 'JSNES (NES)', platform: 'nes' },
    { kind: 'game', id: 'tortimer', name: 'Tortimer', platform: 'n64', consoles: ['gopher64-n64'] },
  ];
  const names = { n64: 'Nintendo 64', nes: 'NES' };
  const options = registry.consoleOptions(catalog, (id) => names[id] || id.toUpperCase(), t);
  assert.deepEqual(options.map((o) => o.value), ['nes', 'n64', 'gopher64-n64', 'jsnes-nes']);
  assert.deepEqual(options.map((o) => o.text), ['NES · any console', 'Nintendo 64 · any console', 'gopher64 (N64, aarch64)', 'JSNES (NES)']);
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


test('emulator previews distinguish source checks from launch; controller checksum badge stays', () => {
  const consoleEntry = { kind: 'console', id: 'ines', name: 'NES', verified: true };
  const controllerEntry = { kind: 'controller', id: 'pad', name: 'Pad', verified: true };
  assert.ok(!registry.cards([consoleEntry], t).includes('data-verified'));
  assert.ok(registry.detail(consoleEntry, t).includes('Launch a world to test it.'));
  assert.ok(registry.cards([controllerEntry], t).includes('Verified checksum'));
});
