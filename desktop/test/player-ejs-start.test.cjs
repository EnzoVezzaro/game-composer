// EmulatorJS start timing (templates 06-09 and registry EJS consoles).
// Play can come before /emulator.js has loaded, and EmulatorJS still has to
// download its core after its own start button is clicked. The shell must
// not give up early or say "Playing" over an area with no game in it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mount, element } = require('./helpers/player-dom.cjs');

const ROOT = path.join(__dirname, '..', '..');
const PLAYER = fs.readFileSync(path.join(ROOT, 'templates', '07-snes-local-homebrew', 'image', 'player.html'), 'utf8');

// A stand-in for EmulatorJS 4.2.3: its start button removes itself and starts
// a core download; `started` flips once the game runs, `failedToStart` and
// textElem carry its load error.
function fakeEmulatorJs(h) {
  const emu = { started: false, failedToStart: false, textElem: null, gameManager: null, clicks: 0 };
  const button = element('', 'BUTTON');
  button.addEventListener('click', () => { emu.clicks += 1; button.removed = true; emu.textElem = { innerText: 'Download Game Core' }; });
  const query = h.document.querySelector;
  h.document.querySelector = (selector) => (selector.includes('ejs_start_button') ? (button.removed ? null : button) : query(selector));
  return emu;
}

const runTimers = (h) => { const pending = h.timers.splice(0); pending.forEach((fn) => fn()); };
const flush = () => new Promise((resolve) => setImmediate(resolve));
const label = (h) => h.elements.get('start').textContent;
const status = (h) => h.elements.get('status').textContent;

test('Play before the EmulatorJS loader arrives waits for it instead of failing', async () => {
  const h = mount(PLAYER);
  delete h.window.EJS_emulator;
  const play = h.elements.get('start').listeners.click[0]();
  await flush(); runTimers(h); await flush();
  assert.doesNotMatch(status(h), /not ready/i, 'an early Play is not thrown away');
  assert.equal(h.elements.get('start').disabled, true, 'Play stays busy while the emulator loads');

  const emu = fakeEmulatorJs(h);
  h.window.EJS_emulator = emu;
  runTimers(h); await flush();
  assert.equal(emu.clicks, 1, 'the EmulatorJS start button is pressed once it exists');

  emu.started = true;
  runTimers(h); await play;
  assert.equal(label(h), 'Pause');
  assert.equal(h.elements.get('start').disabled, false);
});

test('the shell does not report Playing until EmulatorJS has started the game', async () => {
  const h = mount(PLAYER);
  const emu = fakeEmulatorJs(h);
  h.window.EJS_emulator = emu;
  const play = h.elements.get('start').listeners.click[0]();
  await flush(); runTimers(h); await flush(); runTimers(h); await flush();
  assert.equal(emu.clicks, 1);
  assert.notEqual(label(h), 'Pause', 'the core is still downloading: no game on screen yet');
  assert.doesNotMatch(status(h), /playing/i);

  emu.started = true;
  runTimers(h); await play;
  assert.equal(label(h), 'Pause');
  assert.match(status(h), /playing/i);
});

test('an EmulatorJS load error is shown and Play can be pressed again', async () => {
  const h = mount(PLAYER);
  const emu = fakeEmulatorJs(h);
  h.window.EJS_emulator = emu;
  const play = h.elements.get('start').listeners.click[0]();
  await flush(); runTimers(h); await flush();
  emu.failedToStart = true;
  emu.textElem = { innerText: 'Network Error' };
  runTimers(h); await play;
  assert.match(status(h), /Network Error/);
  assert.equal(label(h), 'Play');
  assert.equal(h.elements.get('start').disabled, false);
});

test('Enter while the game is still starting does not start EmulatorJS twice', async () => {
  const h = mount(PLAYER);
  const emu = fakeEmulatorJs(h);
  h.window.EJS_emulator = emu;
  let startGameCalls = 0;
  emu.startGame = () => { startGameCalls += 1; };
  const play = h.elements.get('start').listeners.click[0]();
  await flush(); runTimers(h); await flush();
  h.fire('keydown', { code: 'Enter' });
  await flush(); runTimers(h); await flush(); runTimers(h); await flush();
  assert.equal(emu.clicks, 1);
  assert.equal(startGameCalls, 0, 'startGame() is never called behind EmulatorJS\'s back');
  emu.started = true;
  runTimers(h); await play;
  assert.equal(label(h), 'Pause');
});
