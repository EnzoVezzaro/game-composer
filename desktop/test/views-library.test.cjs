// views/library.js — consoles, games, controllers; ANY game; escaping; i18n.
const test = require('node:test');
const assert = require('node:assert/strict');
const library = require('../src/views/library.js');
const i18n = require('../src/i18n.js');

test('renders games with escaped titles, favorite toggle, edit', () => {
  const items = { games: [{ id: 'g1', title: '<My Game>', consoleId: 'nes', favorite: true }] };
  const html = library.render(items, 'games', i18n.t);
  assert.ok(html.includes('&lt;My Game&gt;'));
  assert.ok(!html.includes('<My Game>'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes('data-favorite="g1"'));
  assert.ok(html.includes('data-action="edit"'));
});

test('empty kind shows localized empty state', () => {
  assert.ok(library.render({}, 'games', i18n.t).includes('data-empty="games"'));
  assert.ok(library.render({ consoles: [] }, 'consoles', i18n.t).includes('library is empty'));
});

test('consoles/controllers render name + platform; no game-only controls', () => {
  const html = library.render({ consoles: [{ id: 'c', name: 'JSNES', platform: 'nes' }] }, 'consoles', i18n.t);
  assert.ok(html.includes('JSNES') && html.includes('nes'));
  assert.ok(!html.includes('data-favorite'));
});

test('add-local-game form accepts ANY file, requires title + console, optional cover', () => {
  const html = library.localGameInput(i18n.t);
  assert.ok(html.includes('data-action="add-local-game"'));
  assert.ok(html.includes('type="file" name="file"'));
  assert.ok(!/accept="[^"]*\.nes/.test(html)); // not limited to known ROM extensions
  assert.ok(/name="title"[^>]*required/.test(html));
  assert.ok(/name="consoleId"[^>]*required/.test(html));
  assert.ok(/name="cover" type="file" accept="image\/\*"/.test(html));
});

// ---------- Add / edit / remove and Create choices ----------

test('every empty tab offers its own primary Add action', () => {
  for (const [kind, label] of [['consoles', 'Add console'], ['games', 'Add game'], ['controllers', 'Add controller']]) {
    const html = library.render({}, kind, i18n.t);
    assert.ok(html.includes(`data-empty="${kind}"`));
    assert.ok(html.includes('data-action="add"'), kind);
    assert.ok(html.includes('class="primary"'), kind);
    assert.ok(html.includes(`>${label}</button>`), kind);
  }
  i18n.setLocale('es');
  try { assert.ok(library.render({}, 'controllers', i18n.t).includes('Añadir mando')); } finally { i18n.setLocale('en'); }
});

test('saved configurations can be edited and removed; registry items only removed', () => {
  const html = library.render({ consoles: [
    { id: 'console-1', source: 'config', name: 'Lab <NES>', platform: 'nes', baseId: 'jsnes-nes', settings: { cpus: 2, memory: '512MiB', port: 9090 } },
    { id: 'jsnes-nes', source: 'registry', name: 'JSNES', platform: 'nes' },
  ] }, 'consoles', i18n.t);
  assert.ok(html.includes('Lab &lt;NES&gt;'));
  assert.equal((html.match(/data-action="edit"/g) || []).length, 1);
  assert.equal((html.match(/data-action="remove"/g) || []).length, 2);
  assert.ok(html.includes('aria-label="Remove Lab &lt;NES&gt;"'));
  assert.ok(html.includes('2 CPU · 512MiB · port 9090'));
});

test('controller summary lists platforms, pads and remaps', () => {
  const text = library.summary({ source: 'config', platforms: ['nes', 'snes'], baseId: 'snes-pad', gamepads: 2, mapping: { a: 'west' } }, 'controllers', i18n.t);
  assert.equal(text, 'nes/snes · snes-pad · 2 pad(s) · 1 mapped');
});

test('console form starts from the registry manifest, saved settings win; payload drops blanks', () => {
  const base = { id: 'jsnes-nes', name: 'JSNES', manifest: { resources: { cpus: 1, memory: '256MiB' }, outputs: { port: 8080 } } };
  assert.deepEqual(library.consoleFormModel(base), { baseId: 'jsnes-nes', name: 'JSNES', cpus: 1, memory: '256MiB', port: 8080, network: 'bridge' });
  assert.equal(library.consoleFormModel(base, { name: 'Mine', settings: { memory: '1GiB' } }).memory, '1GiB');
  assert.deepEqual(library.consolePayload({ baseId: 'jsnes-nes', name: ' Mine ', cpus: '', memory: '1GiB', port: ' ', network: 'none' }),
    { baseId: 'jsnes-nes', name: 'Mine', settings: { memory: '1GiB', network: 'none' } });
});

test('console/controller/game validators mirror the Python rules', () => {
  const t = i18n.t;
  assert.deepEqual(library.validateConsole({ baseId: 'x', name: 'n', cpus: '2', memory: '1GiB', port: '8080', network: 'bridge' }, t), []);
  assert.equal(library.validateConsole({ baseId: '', name: '', cpus: '0', memory: 'lots', port: '0', network: 'host' }, t).length, 6);
  assert.deepEqual(library.validateController({ baseId: 'p', name: 'n', gamepads: '8' }, t), []);
  assert.equal(library.validateController({ baseId: 'p', name: 'n', gamepads: '9' }, t).length, 1);
  assert.equal(library.validateGame({ path: '', name: 'g', consoleId: 'c' }, t).length, 1);
  assert.deepEqual(library.validateGame({ path: '', name: 'g', consoleId: 'c' }, t, true), []);
});

test('controller form rows use the controller buttons, saved mapping, and its own targets', () => {
  const base = { id: 'nes-pad', name: 'Pad', gamepads: 1, buttons: ['a', 'b'], targets: ['south', 'east', 'west'], defaultMapping: { nes: { a: 'south', b: 'east' } } };
  const model = library.controllerFormModel(base, { baseId: 'nes-pad', name: 'Mine', gamepads: 2, mapping: { a: 'west' } });
  assert.deepEqual(model.rows.map((row) => [row.button, row.target]), [['a', 'west'], ['b', 'east']]);
  assert.equal(model.gamepads, 2);
  assert.deepEqual(library.controllerPayload({ ...model, rows: [{ button: 'a', target: 'west' }, { button: 'b', target: '' }] }),
    { baseId: 'nes-pad', name: 'Mine', gamepads: 2, mapping: { a: 'west' } });
});

test('Create lists saved items first, then registry entries, without duplicates', () => {
  const lib = {
    games: [{ id: 'local-1', name: 'Green', platform: 'nes', consoleId: 'console-1' }],
    consoles: [{ id: 'console-1', source: 'config', name: 'My NES', platform: 'nes' }, { id: 'jsnes-nes', source: 'registry', name: 'JSNES', platform: 'nes' }],
    controllers: [{ id: 'controller-1', source: 'config', name: 'My pad', platforms: ['nes'] }],
  };
  const catalog = [
    { kind: 'console', id: 'jsnes-nes', name: 'JSNES', platform: 'nes' }, { kind: 'console', id: 'emulatorjs-snes', name: 'SNES', platform: 'snes' },
    { kind: 'controller', id: 'snes-pad', name: 'SNES pad', defaultMapping: { snes: {}, nes: {} } },
  ];
  const choices = library.createChoices(lib, catalog);
  assert.deepEqual(choices.games.map((g) => g.name), ['Green']);
  assert.deepEqual(choices.consoles.map((c) => c.id), ['console-1', 'jsnes-nes', 'emulatorjs-snes']);
  assert.deepEqual(choices.controllers.map((c) => c.id), ['controller-1', 'snes-pad']);
  assert.ok(choices.consoles[0].name.includes('library'));
  assert.deepEqual(library.defaultsForGame('local-1', choices), { consoleId: 'console-1', controllerId: 'controller-1' });
  // A console for another platform is replaced by a compatible one.
  assert.deepEqual(library.defaultsForGame('local-1', choices, { consoleId: 'emulatorjs-snes', controllerId: 'snes-pad' }),
    { consoleId: 'console-1', controllerId: 'snes-pad' });
  assert.deepEqual(library.defaultsForGame('missing', choices, { consoleId: 'x' }), { consoleId: 'x', controllerId: '' });
});

test('a game card names its saved console instead of the raw id', () => {
  const items = { consoles: [{ id: 'console-1', source: 'config', name: 'Lab NES' }], games: [{ id: 'g', name: 'Green', platform: 'nes', consoleId: 'console-1' }] };
  assert.ok(library.render(items, 'games', i18n.t).includes('nes · Lab NES'));
  assert.ok(library.render({ games: [{ id: 'g', name: 'G', platform: 'nes', consoleId: 'jsnes-nes' }] }, 'games', i18n.t).includes('nes · jsnes-nes'));
});

// QA sweep 2026-11-29: the Controllers tab said "Your library is empty" while
// the Consoles and Games tabs had items.
test('an empty tab in a non-empty library does not claim the whole library is empty', () => {
  const items = { consoles: [{ id: 'c', name: 'JSNES', platform: 'nes' }], games: [], controllers: [] };
  const html = library.render(items, 'controllers', i18n.t);
  assert.ok(html.includes('data-empty="controllers"'));
  assert.ok(!html.includes('library is empty'), html);
  assert.ok(html.includes('No controllers saved yet.'));
  assert.ok(html.includes('>Add controller</button>'));
  assert.ok(library.render({ consoles: [], games: [], controllers: [] }, 'controllers', i18n.t).includes('library is empty'));
});
