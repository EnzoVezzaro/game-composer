// Every Kitty player page must be the same generated shell, and every overlay
// command must reach the engine adapter instead of being decorative.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mount } = require('./helpers/player-dom.cjs');

const ROOT = path.join(__dirname, '..', '..');
const SHELL = path.join(ROOT, 'templates', '_shared', 'player-shell');
const CSS = fs.readFileSync(path.join(SHELL, 'shell.css'), 'utf8');
const JS = fs.readFileSync(path.join(SHELL, 'shell.js'), 'utf8');
const PAGES = JSON.parse(fs.readFileSync(path.join(SHELL, 'pages.json'), 'utf8')).pages;
const PLAYER = fs.readFileSync(path.join(ROOT, 'templates', '02-nes-local-homebrew', 'image', 'player.html'), 'utf8');

test('every player page embeds the identical shared CSS and JS shell', () => {
  assert.ok(PAGES.length >= 28, `expected all player pages, found ${PAGES.length}`);
  const files = new Set();
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, page.path), 'utf8');
    files.add(page.path);
    assert.ok(html.includes(CSS), `${page.path}: shared CSS is byte-identical`);
    assert.ok(html.includes(JS), `${page.path}: shared JS is byte-identical`);
    assert.match(html, /KITTY PLAYER SHELL v1/, page.path);
    assert.doesNotMatch(html, /<h1[ >]/, `${page.path}: no page title outside the overlay`);
    assert.doesNotMatch(html, /<p class="note"/, `${page.path}: no instruction paragraph outside the overlay`);
    assert.match(html, /id="controls"/, page.path);
    assert.match(html, /id="virtual-pad"/, page.path);
    const config = JSON.parse(/window\.__GC_PLAYER_CONFIG__ = ([\s\S]*?);\n/.exec(html)[1]);
    assert.equal(config.engine, page.engine, page.path);
    assert.equal(config.platform, page.platform, page.path);
    assert.ok(config.width > 0 && config.height > 0, page.path);
    assert.ok(Array.isArray(config.keys) && config.keys.length >= 6, page.path);
    assert.ok(config.capabilities.virtualPad, page.path);
  }
  // The pages named in the owner bug are all covered, including both EJS and
  // jsnes families and every console of the 10-duo template.
  for (const required of [
    'templates/01-nes-url-homebrew/image/player.html', 'templates/02-nes-local-homebrew/image/player.html',
    'templates/03-nes-keyboard-first/image/player.html', 'templates/04-nes-resource-boost/image/player.html',
    'templates/05-nes-no-network/image/player.html', 'templates/06-snes-url-homebrew/image/player.html',
    'templates/07-snes-local-homebrew/image/player.html', 'templates/08-snes-six-button/image/player.html',
    'templates/09-snes-audio-off/image/player.html', 'templates/10-console-duo/image/player.html',
    'templates/10-console-duo/image-nes/player.html', 'templates/10-console-duo/image-snes/player.html',
    'examples/nes/image/player.html', 'tests/cli/image/player.html',
  ]) assert.ok(files.has(required), required);
  assert.equal(files.size, PAGES.length, 'no duplicate page entries');
});

test('registry generator reuses the shell template, not a second player implementation', () => {
  const generator = fs.readFileSync(path.join(ROOT, 'registry-staging', 'generate.py'), 'utf8');
  assert.match(generator, /ejs-player\.template\.html/);
  assert.match(generator, /registry-configs\.json/);
  assert.doesNotMatch(generator, /^PLAYER = """<!doctype html>/m);
  const template = fs.readFileSync(path.join(SHELL, 'ejs-player.template.html'), 'utf8');
  assert.ok(template.includes(CSS) && template.includes(JS));
  assert.match(template, /__CORE__/);
  for (const page of PAGES.filter((entry) => entry.path.startsWith('registry-staging/'))) {
    const html = fs.readFileSync(path.join(ROOT, page.path), 'utf8');
    assert.ok(html.includes(`EJS_core = '${page.core}';`), page.path);
  }
});

test('overlay commands reach the adapter: save, load, pause, reset, speed and mute', async () => {
  const h = mount(PLAYER);
  await h.elements.get('start').listeners.click[0]();
  const click = (id) => h.elements.get(id).listeners.click[0]();

  h.elements.get('slot').value = '2';
  await click('save');
  assert.deepEqual(h.socketSends.at(-1), { t: 'save', slot: 2 });
  await click('load');
  assert.deepEqual(h.socketSends.at(-1), { t: 'load', slot: 2 });
  await click('start');
  assert.deepEqual(h.socketSends.at(-1), { t: 'pause' });
  await click('start');
  assert.deepEqual(h.socketSends.at(-1), { t: 'resume' });
  await click('reset');
  assert.deepEqual(h.socketSends.at(-1), { t: 'reset' });
  await click('speed');
  assert.deepEqual(h.socketSends.at(-1), { t: 'speed', value: 2 });
  assert.equal(h.elements.get('speed').textContent, '2×');
  await click('mute');
  assert.equal(h.elements.get('mute').getAttribute('aria-pressed'), 'true');
  await click('help');
  assert.equal(h.elements.get('keymap').hidden, false);
  assert.equal(h.elements.get('help').getAttribute('aria-expanded'), 'true');
  await click('fullscreen'); // no-op in the harness, must never throw
});

test('virtual gamepad buttons send press and release without the keyboard', async () => {
  const h = mount(PLAYER);
  await h.elements.get('start').listeners.click[0]();
  const padButtons = h.elements.get('virtual-pad').children;
  assert.equal(padButtons.length, 10, 'D-pad, A/B/X/Y, Select and Start');
  const a = padButtons.find((button) => button.dataset.button === 'A');
  a.listeners.pointerdown[0]({ preventDefault() {} });
  h.tick();
  assert.deepEqual(h.socketSends.at(-1), { t: 'down', b: 'A' });
  assert.equal(a.dataset.pressed, 'true');
  a.listeners.pointerup[0]();
  h.tick();
  assert.deepEqual(h.socketSends.at(-1), { t: 'up', b: 'A' });
  assert.equal(a.dataset.pressed, 'false');
});

test('gamepad connection status, EN/ES labels and inactivity auto-hide', async () => {
  const gamepads = [{ buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] }];
  const h = mount(PLAYER, { gamepads });
  h.tick();
  assert.equal(h.elements.get('gamepad-status').textContent, 'Gamepad: connected');
  assert.equal(h.elements.get('gamepad-status').dataset.connected, 'true');

  const spanish = mount(PLAYER, { language: 'es-ES' });
  assert.equal(spanish.elements.get('toggle-controls').textContent, 'Ocultar controles (H)');
  spanish.fire('keydown', { code: 'KeyH' });
  assert.equal(spanish.elements.get('toggle-controls').textContent, 'Mostrar controles (H)');
  assert.equal(spanish.elements.get('hidden-hint').textContent.includes('Controles ocultos'), true);

  await h.elements.get('start').listeners.click[0]();
  assert.equal(h.elements.get('controls').hidden, false);
  // The player re-arms the inactivity timer after Play. The last timer is the
  // one that hides the overlay while the emulator keeps running.
  h.timers.at(-1)();
  assert.equal(h.elements.get('controls').hidden, true);
  assert.equal(h.sockets[0].readyState, 1, 'auto-hide never disconnects the stream');
});
