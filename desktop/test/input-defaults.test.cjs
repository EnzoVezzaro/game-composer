// Settings > Controllers & input: platform grouping, default resolution, the
// Create preselection that reads it, and the Test input helpers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const input = require('../src/input-defaults.js');
const library = require('../src/views/library.js');

const SRC = path.join(__dirname, '..', 'src');
const shell = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');

const pad = (id, name, platforms, extra = {}) => ({ kind: 'controller', id, name, defaultMapping: Object.fromEntries(platforms.map((p) => [p, { a: 'south', b: 'east', dpad: 'dpad' }])), ...extra });
const CATALOG = [
  { kind: 'console', id: 'jsnes-nes', name: 'JSNES (NES)', platform: 'nes' },
  { kind: 'console', id: 'ejs-nes-fceumm', name: 'NES / Famicom (EmulatorJS fceumm)', platform: 'nes' },
  { kind: 'console', id: 'gopher64-n64', name: 'gopher64 (N64, aarch64)', platform: 'n64' },
  { kind: 'console', id: 'ejs-gbc-mgba', name: 'Game Boy Color (EmulatorJS mGBA)', platform: 'gbc' },
  { kind: 'console', id: 'ejs-vb-beetle', name: 'Virtual Boy (EmulatorJS Beetle VB)', platform: 'vb' },
  { kind: 'console', id: 'odd', name: 'Odd Thing (core)', platform: 'zzz' },
  pad('nes-pad', 'NES-style pad', ['nes']),
  pad('gb-pad', 'Game Boy pad', ['gb', 'gbc']),
  pad('gbc-pad', 'Game Boy Color pad', ['gbc']),
  pad('xbox-pad', 'Xbox-style gamepad', ['nes', 'gb', 'gbc', 'n64', 'vb']),
  pad('phone-virtual', 'Phone virtual pad (QR)', ['nes', 'gbc', 'n64'], { virtual: true }),
  pad('n64-pad', 'N64-style pad', ['n64']),
  { kind: 'game', id: 'g', platform: 'nes' },
];
const LIBRARY = {
  consoles: [{ id: 'console-1', source: 'config', name: 'My SNES', baseId: 'emulatorjs-snes', platform: 'snes' }],
  games: [{ id: 'local-1', platform: 'gba', consoleId: '' }],
  controllers: [
    { id: 'controller-1', source: 'config', name: 'Couch pad', baseId: 'xbox-pad', platforms: ['nes', 'n64'] },
    { id: 'gbc-pad', source: 'registry', name: 'Game Boy Color pad' }, // saved straight from the registry: no platforms list
  ],
};

test('groups by platform, not by core: every registry + Library platform once, clean names, known order', () => {
  const rows = input.groupPlatforms(CATALOG, LIBRARY);
  assert.deepEqual(rows.map((row) => row.platform), ['nes', 'snes', 'n64', 'gbc', 'gba', 'vb', 'zzz']);
  assert.deepEqual(rows.map((row) => row.name), ['NES', 'SNES', 'Nintendo 64', 'Game Boy Color', 'Game Boy Advance', 'Virtual Boy', 'Odd Thing']);
  const nes = rows[0];
  assert.deepEqual(nes.consoles.map((item) => item.id), ['jsnes-nes', 'ejs-nes-fceumm']);
  assert.deepEqual(rows[1].consoles, [{ id: 'console-1', name: 'My SNES', source: 'library' }]);
  assert.equal(input.platformName('ws'), 'WonderSwan');
  assert.equal(input.platformName('lynx'), 'Atari Lynx');
  assert.equal(input.platformName('a5200'), 'Atari 5200');
  assert.equal(input.platformName('md'), 'Mega Drive');
});

test('options: Library first, then dedicated registry pads, generic pads, and virtual pads last', () => {
  const rows = input.groupPlatforms(CATALOG, LIBRARY);
  const ids = (platform) => rows.find((row) => row.platform === platform).options.map((option) => `${option.id}:${option.source}`);
  assert.deepEqual(ids('nes'), ['controller-1:library', 'nes-pad:registry', 'xbox-pad:registry', 'phone-virtual:registry']);
  assert.deepEqual(ids('gbc'), ['gbc-pad:library', 'gb-pad:registry', 'xbox-pad:registry', 'phone-virtual:registry']);
  assert.deepEqual(ids('n64'), ['controller-1:library', 'n64-pad:registry', 'xbox-pad:registry', 'phone-virtual:registry']);
  assert.deepEqual(ids('snes'), []);
  const noLibrary = input.groupPlatforms(CATALOG, {});
  assert.equal(noLibrary.find((row) => row.platform === 'gbc').suggested, 'gbc-pad', 'the dedicated pad beats the shared Game Boy pad');
  assert.equal(noLibrary.find((row) => row.platform === 'nes').suggested, 'nes-pad');
});

test('resolveDefault: saved and available wins; stale or missing falls back to the suggestion', () => {
  const row = input.groupPlatforms(CATALOG, {}).find((item) => item.platform === 'nes');
  assert.deepEqual(input.resolveDefault(row, {}), { id: 'nes-pad', source: 'suggested', stale: '' });
  assert.deepEqual(input.resolveDefault(row, { nes: 'xbox-pad' }), { id: 'xbox-pad', source: 'saved', stale: '' });
  assert.deepEqual(input.resolveDefault(row, { nes: 'nes-pad' }), { id: 'nes-pad', source: 'suggested', stale: '' });
  assert.deepEqual(input.resolveDefault(row, { nes: 'deleted-pad' }), { id: 'nes-pad', source: 'suggested', stale: 'deleted-pad' });
  assert.deepEqual(input.resolveDefault({ platform: 'snes', options: [], suggested: '' }, { snes: 'x' }), { id: '', source: 'none', stale: 'x' });
  assert.deepEqual(input.resolveDefault(row, Object.create({ nes: 'xbox-pad' })).source, 'suggested', 'inherited keys are ignored');
});

test('Create preselection (local ROM / URL): the Settings default when offered, else the suggestion, else the first option', () => {
  const rows = input.groupPlatforms(CATALOG, {});
  const options = [{ id: 'xbox-pad' }, { id: 'nes-pad' }, { id: 'phone-virtual' }];
  assert.equal(input.pickController(options, 'nes', { nes: 'phone-virtual' }, rows), 'phone-virtual');
  assert.equal(input.pickController(options, 'nes', {}, rows), 'nes-pad');
  assert.equal(input.pickController(options, 'nes', { nes: 'gone' }, rows), 'nes-pad');
  assert.equal(input.pickController([{ id: 'xbox-pad' }], 'nes', { nes: 'gone' }, rows), 'xbox-pad');
  assert.equal(input.pickController([], 'nes', { nes: 'nes-pad' }, rows), '');
  assert.equal(input.pickController(options, '', { nes: 'phone-virtual' }, rows), 'xbox-pad', 'unknown platform keeps the first option');
});

test('Create preselection (Library set): defaultsForGame uses the platform default from Settings', () => {
  const lib = { games: [{ id: 'local-1', platform: 'nes', consoleId: 'jsnes-nes' }], consoles: [], controllers: LIBRARY.controllers };
  const choices = library.createChoices(lib, CATALOG);
  const rows = input.groupPlatforms(CATALOG, lib);
  assert.equal(library.defaultsForGame('local-1', choices).controllerId, 'controller-1', 'no defaults: first compatible (unchanged)');
  assert.equal(library.defaultsForGame('local-1', choices, {}, { nes: 'xbox-pad' }, rows).controllerId, 'xbox-pad');
  assert.equal(library.defaultsForGame('local-1', choices, {}, { nes: 'gone' }, rows).controllerId, 'controller-1', 'stale default: suggestion');
  assert.equal(library.defaultsForGame('local-1', choices, { controllerId: 'nes-pad' }, { nes: 'xbox-pad' }, rows).controllerId, 'nes-pad', 'an explicit pick is kept');
  assert.equal(library.defaultsForGame('local-1', choices, {}, { nes: 'gbc-pad' }, rows).controllerId, 'controller-1', 'an incompatible default is ignored');
});

test('shell wires the default into every Create path and Settings actions', () => {
  assert.match(shell, /w\.controllerId = await preferredController\(w\.controllerOptions, found\.platform \|\| ''\);/);
  assert.match(shell, /view\.defaultsForGame\(w\.source\.id, choices, w, defaults, rows\)/);
  assert.match(shell, /view\.defaultsForGame\(value, choices, \{\}, defaults, rows\)/);
  assert.match(shell, /w\.controllerId = await preferredController\(fits, platform\);/);
  assert.match(shell, /return input\.pickController\(options, platform, await controllerDefaults\(\), rows\);/);
  assert.match(shell, /\[data-action="open-library-controllers"\]'\)\?\.addEventListener\('click', \(\) => navigate\('controllers'\)\)/);
  assert.match(shell, /\[data-action="reset-controller"\]/);
  assert.match(shell, /root\.GCInputTest\.mount\(inputTest,/);
});

test('Test input: standard gamepad buttons, keyboard labels and the mapping table', () => {
  const pressed = input.pressedTargets({ buttons: [{ pressed: true }, { pressed: false }, 0, 0, 0, 0, 0, 0, 0, { pressed: true }, 0, 0, { pressed: true }] });
  assert.deepEqual([...pressed].sort(), ['dpad', 'south', 'start', 'up']);
  assert.equal(input.pressedTargets(null).size, 0);
  assert.ok(input.keyMatches('X', { key: 'x', code: 'KeyX' }));
  assert.ok(input.keyMatches('Enter', { key: 'Enter', code: 'Enter' }));
  assert.ok(input.keyMatches('Shift', { key: 'Shift', code: 'ShiftRight' }));
  assert.ok(input.keyMatches('Arrow keys', { key: 'ArrowLeft', code: 'ArrowLeft' }));
  assert.ok(!input.keyMatches('X', { key: 'z', code: 'KeyZ' }));
  assert.ok(!input.keyMatches('', { key: 'x' }));
  const registry = new Map([['n64-pad', { id: 'n64-pad', buttons: ['a', 'b', 'start', 'dpad'], defaultMapping: { n64: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' } }, keyboardFallback: { a: 'X', b: 'Z', start: 'Enter', dpad: 'Arrow keys' } }]]);
  assert.deepEqual(input.mappingRows(registry.get('n64-pad'), 'n64', registry)[0], { control: 'a', target: 'south', key: 'X' });
  const custom = input.mappingRows({ id: 'controller-1', baseId: 'n64-pad', mapping: { a: 'west' } }, 'n64', registry);
  assert.deepEqual(custom.find((row) => row.control === 'a'), { control: 'a', target: 'west', key: 'X' }, 'a Library mapping overrides the registry default');
  assert.deepEqual(input.mappingRows(null, 'nes', registry), []);
});

test('Test input panel: lights the pressed control, reports gamepads, stops once removed', () => {
  const { mount } = require('../src/input-test.js');
  const listeners = {};
  const doc = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
    createElement: (tag) => element(tag),
  };
  function element(tag) {
    const node = { tagName: tag.toUpperCase(), children: [], dataset: {}, setAttribute() {}, textContent: '', classList: new Set(),
      append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; } };
    node.classList.toggle = (name, on) => (on ? node.classList.add(name) : node.classList.delete(name));
    return node;
  }
  const body = element('tbody');
  body.querySelector = (selector) => body.children.find((tr) => selector.includes(`"${tr.dataset.control}"`));
  const select = { value: 'n64', addEventListener() {} };
  const pads = element('output'); const last = element('output');
  const fallback = { hidden: true };
  const modelEvents = {};
  const model = {
    open: false, canvas: null,
    addEventListener: (type, fn) => { modelEvents[type] = fn; },
    removeEventListener: (type) => { delete modelEvents[type]; },
    append(canvas) { this.canvas = canvas; canvas.remove = () => { this.canvas = null; }; },
    querySelector: (selector) => selector === 'canvas' ? model.canvas : fallback,
  };
  const panel = { isConnected: true, ownerDocument: doc, querySelector: (selector) => ({
    '[data-input-test-platform]': select, '[data-input-map] tbody': body, '[data-input-gamepads]': pads, '[data-input-last]': last, '[data-input-model]': model,
  })[selector] };
  let buttons = [];
  const frames = [];
  const win = { navigator: { getGamepads: () => [{ id: 'Test Pad', buttons }] }, requestAnimationFrame: (fn) => frames.push(fn), cancelAnimationFrame() {} };
  let allocations = 0;
  let disposals = 0;
  let modelTargets;
  win.GCInputController = { createControllerScene(canvas) {
    assert.deepEqual([canvas.width, canvas.height], [320, 160]);
    allocations++;
    return { setPressed: (targets) => { modelTargets = [...targets]; }, dispose: () => { disposals++; } };
  } };
  const catalog = [{ kind: 'controller', id: 'n64-pad', buttons: ['a', 'b', 'dpad'], defaultMapping: { n64: { a: 'south', b: 'east', dpad: 'dpad' } }, keyboardFallback: { a: 'X', b: 'Z', dpad: 'Arrow keys' } }];
  const rows = input.groupPlatforms([{ kind: 'console', id: 'c', platform: 'n64' }, ...catalog], {});
  const t = (key, params = {}) => `${key}${Object.values(params).length ? `:${Object.values(params).join('|')}` : ''}`;
  mount(panel, { rows, catalog, library: {}, defaults: {}, t, win, doc });
  assert.deepEqual(body.children.map((tr) => tr.dataset.control), ['a', 'b', 'dpad']);
  assert.equal(pads.textContent, 'settings.input.gamepadList:1|Test Pad');
  assert.equal(allocations, 0, 'collapsed preview never creates a renderer');
  model.open = true;
  modelEvents.toggle();
  assert.equal(allocations, 1);
  let prevented = false;
  listeners.keydown({ key: 'x', code: 'KeyX', target: {}, preventDefault: () => { prevented = true; } });
  assert.ok(body.children[0].classList.has('is-pressed') && prevented);
  assert.equal(last.textContent, 'settings.input.pressedKey:x|a');
  assert.deepEqual(modelTargets, ['south']);
  frames.shift()();
  assert.ok(body.children[0].classList.has('is-pressed'), 'a held key stays lit while the gamepad poll runs');
  listeners.keyup({ key: 'x', code: 'KeyX', target: {} });
  assert.ok(!body.children[0].classList.has('is-pressed'));
  listeners.keydown({ key: 'x', code: 'KeyX', target: { tagName: 'SELECT' } });
  assert.ok(!body.children[0].classList.has('is-pressed'), 'keys typed into a form control are ignored');
  buttons = [{ pressed: false }, { pressed: true }];
  frames.shift()();
  assert.ok(body.children[1].classList.has('is-pressed'));
  assert.equal(last.textContent, 'settings.input.pressedPad:east|b');
  assert.deepEqual(modelTargets, ['east']);
  model.open = false;
  modelEvents.toggle();
  assert.equal(disposals, 1);
  model.open = true;
  modelEvents.toggle();
  assert.equal(allocations, 2);
  panel.isConnected = false;
  frames.shift()();
  assert.equal(listeners.keydown, undefined, 'removed from the page: listeners are gone');
  assert.equal(frames.length, 0, 'and polling stopped');
  assert.equal(disposals, 2);
  assert.equal(model.canvas, null);
});
