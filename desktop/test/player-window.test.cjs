// Item 186: native single-purpose player window + hideable command overlay.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createDesktopHandlers } = require('../src/main.cjs');
const {
  PLAYER_WINDOW_WIDTH, PLAYER_WINDOW_HEIGHT, PLAYER_WINDOW_TITLE, PLAYER_ICON_PATH,
  playerWindowOptions, createPlayerWindowOpener,
} = require('../src/player-window.cjs');

const URL = 'http://127.0.0.1:49153/';

function openedWindows() {
  const created = [];
  class FakeBrowserWindow {
    constructor(options) {
      this.options = options;
      this.loaded = [];
      this.menuVisible = true;
      this.handlers = {};
      this.titles = [];
      this.webContents = { setWindowOpenHandler: (fn) => { this.handlers.open = fn; } };
      created.push(this);
    }
    on(name, fn) { this.handlers[name] = fn; }
    setTitle(value) { this.titles.push(value); }
    setMenuBarVisibility(value) { this.menuVisible = value; }
    async loadURL(url) { this.loaded.push(url); }
  }
  return { created, opener: createPlayerWindowOpener(FakeBrowserWindow) };
}

function handlerHarness(opener) {
  const handlers = new Map();
  const external = [];
  createDesktopHandlers({
    ipcMain: { handle: (name, callback) => handlers.set(name, callback) },
    dialog: {}, repositoryRoot: '/r', openPlayerWindow: opener,
    shell: { openExternal: async (url) => external.push(url) },
    pythonLocator: async () => ({ ok: true }),
  });
  return { openUrl: handlers.get('sandbox:openUrl'), external };
}

test('native player window uses the game-sized content area, Kitty title and brand icon', async () => {
  const options = playerWindowOptions();
  assert.equal(options.width, 1024);
  assert.equal(options.height, 960);
  assert.equal(options.useContentSize, true);
  assert.equal(options.title, PLAYER_WINDOW_TITLE);
  assert.equal(PLAYER_WINDOW_TITLE, 'Kitty player');
  assert.equal(options.icon, PLAYER_ICON_PATH);
  assert.match(options.icon, /assets\/brand\/png\/icon-512\.png$/);
  assert.ok(fs.existsSync(options.icon), 'window icon exists on disk');
  assert.equal(options.webPreferences.nodeIntegration, false);
  assert.deepEqual([PLAYER_WINDOW_WIDTH, PLAYER_WINDOW_HEIGHT], [1024, 960]);
});

test('sandbox:openUrl opens a fresh native window for loopback URLs only, never a browser', async () => {
  const { created, opener } = openedWindows();
  const { openUrl, external } = handlerHarness(opener);
  assert.equal(await openUrl({}, URL), true);
  assert.equal(await openUrl({}, URL), true);
  assert.equal(created.length, 2, 'each Open player click creates a new window');
  for (const window of created) {
    assert.deepEqual(window.loaded, [URL]);
    assert.equal(window.options.title, 'Kitty player');
    assert.equal(window.options.width, 1024);
    assert.equal(window.options.height, 960);
    assert.equal(window.menuVisible, false);
    assert.deepEqual(window.handlers.open(), { action: 'deny' });
    let prevented = false;
    window.handlers['page-title-updated']({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true, 'page title cannot rename the player window');
    assert.deepEqual(window.titles, ['Kitty player']);
  }
  assert.equal(await openUrl({}, 'https://evil.example/'), false);
  assert.equal(await openUrl({}, 'file:///etc/passwd'), false);
  assert.equal(created.length, 2, 'non-loopback URLs never create a window');
  assert.deepEqual(external, [], 'shell.openExternal is not used by the player path');
});

test('tray and app share the same native player opener', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.cjs'), 'utf8');
  assert.match(app, /createPlayerWindowOpener\(BrowserWindow\)/);
  assert.match(app, /openPlayerWindow,/);
  assert.match(app, /openPlayer: async \(url\) => \{ if \(isLoopbackUrl\(url\)\) await openPlayerWindow\(url\); \}/);
  assert.doesNotMatch(app, /openPlayer:.*shell\.openExternal/);
});

const PLAYER_HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'templates', '02-nes-local-homebrew', 'image', 'player.html'), 'utf8');

function overlayHarness() {
  const script = /<script>([\s\S]*?)<\/script>/.exec(PLAYER_HTML)?.[1];
  assert.ok(script, 'player page has an inline script');
  const elements = new Map();
  const makeElement = (id) => ({
    id, textContent: '', hidden: false, disabled: false, dataset: {}, attrs: {}, listeners: {}, blurs: 0,
    setAttribute(key, value) { this.attrs[key] = value; },
    getAttribute(key) { return this.attrs[key] ?? null; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    blur() { this.blurs += 1; },
  });
  for (const id of ['status', 'screen', 'start', 'save', 'load', 'controls', 'toggle-controls', 'hidden-hint']) elements.set(id, makeElement(id));
  const canvas = elements.get('screen');
  canvas.getContext = () => ({
    createImageData: () => ({ data: new Uint8ClampedArray(256 * 240 * 4) }),
    putImageData: () => {},
  });
  const listeners = {};
  const sent = [];
  const sockets = [];
  const frames = [];
  class FakeSocket {
    constructor(url, protocol) { this.url = url; this.protocol = protocol; this.readyState = 1; sockets.push(this); }
    send(data) { sent.push(JSON.parse(data)); }
    static OPEN = 1;
  }
  class FakeAudio {
    constructor() { this.state = 'running'; this.sampleRateIn = 48000; }
    resume() {}
  }
  const sandbox = {
    document: {
      body: { dataset: {} },
      querySelector: (selector) => elements.get(selector.slice(1)) ?? null,
      getElementById: (id) => elements.get(id) ?? null,
      activeElement: null,
    },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    location: { host: '127.0.0.1:49153' },
    navigator: { getGamepads: () => [] },
    WebSocket: FakeSocket,
    AudioContext: FakeAudio,
  };
  vm.runInNewContext(script, sandbox);
  const fireKey = (code, extra = {}) => (listeners.keydown || []).forEach((fn) => fn({
    code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, ...extra,
  }));
  const tick = () => frames.at(-1)(); // one real animation frame: loop() sends held buttons
  return { elements, document: sandbox.document, listeners, sent, sockets, fireKey, tick };
}

test('player command buttons live in a hideable overlay with a visible restore hint', () => {
  const controls = /<div id="controls"[^>]*>([\s\S]*?)<\/div>/.exec(PLAYER_HTML)?.[1] ?? '';
  for (const id of ['start', 'save', 'load', 'status']) assert.match(controls, new RegExp(`id="${id}"`), `${id} is in the overlay`);
  assert.match(PLAYER_HTML, /id="toggle-controls"[^>]*aria-controls="controls"/);
  assert.match(PLAYER_HTML, /Controls hidden — press H or click/);
  assert.match(PLAYER_HTML, /body\[data-controls="hidden"\] #hidden-hint\{display:block\}/);
  assert.match(PLAYER_HTML, /e\.code === 'KeyH'/);
  assert.match(PLAYER_HTML, /#controls\[hidden\]\{display:none\}/, 'hidden attribute beats display:flex');
});

test('overlay toggle hides only the controls; game input and stream keep running', () => {
  const h = overlayHarness();
  const controls = h.elements.get('controls');
  const toggle = h.elements.get('toggle-controls');
  const hint = h.elements.get('hidden-hint');
  assert.equal(controls.hidden, false);
  assert.equal(h.document.body.dataset.controls, 'visible');

  // Start the stream the way the page does, then send a game input.
  h.elements.get('start').onclick();
  h.sockets[0].onopen();
  h.fireKey('KeyX');
  h.tick();
  assert.deepEqual(h.sent.at(-1), { t: 'down', b: 'A' });

  // Keyboard shortcut hides everything except the always-visible toggle + hint.
  h.fireKey('KeyH');
  assert.equal(controls.hidden, true);
  assert.equal(h.document.body.dataset.controls, 'hidden');
  assert.equal(toggle.textContent, 'Show controls (H)');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(hint.getAttribute('aria-hidden'), 'false');

  // Hiding controls must not disconnect or pause the game stream.
  assert.equal(h.sockets[0].readyState, 1);
  assert.equal(h.sockets.length, 1);
  h.fireKey('KeyZ');
  h.tick();
  assert.deepEqual(h.sent.at(-1), { t: 'down', b: 'B' }, 'game keys still reach the emulator while hidden');
  assert.equal(h.elements.get('save').disabled, false, 'save stays armed while hidden');

  // Modifier and auto-repeat presses must not flicker the overlay.
  h.fireKey('KeyH', { repeat: true });
  h.fireKey('KeyH', { ctrlKey: true });
  assert.equal(controls.hidden, true);

  // Clicking the toggle (and pressing H again) restores the same buttons.
  h.document.activeElement = toggle;
  toggle.listeners.click.forEach((fn) => fn());
  assert.equal(toggle.blurs, 1, 'focus returns to the game after a toggle click');
  assert.equal(controls.hidden, false);
  assert.equal(h.document.body.dataset.controls, 'visible');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(hint.getAttribute('aria-hidden'), 'true');
  h.fireKey('KeyH');
  h.fireKey('KeyH');
  assert.equal(controls.hidden, false);
});
