// Item 186/193: native single-purpose player window + shared hideable overlay.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createDesktopHandlers } = require('../src/main.cjs');
const {
  PLATFORM_DISPLAY, DEFAULT_PLATFORM, PLAYER_WINDOW_TITLE, PLAYER_ICON_PATH,
  normalizePlatform, displayForPlatform, playerWindowSize, playerWindowOptions, createPlayerWindowOpener,
} = require('../src/player-window.cjs');
const { mount } = require('./helpers/player-dom.cjs');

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
      this.aspect = [];
      this.resizable = [];
      this.fullscreenable = [];
      this.webContents = { setWindowOpenHandler: (fn) => { this.handlers.open = fn; } };
      created.push(this);
    }
    on(name, fn) { this.handlers[name] = fn; }
    setTitle(value) { this.titles.push(value); }
    setMenuBarVisibility(value) { this.menuVisible = value; }
    setAspectRatio(value) { this.aspect.push(value); }
    setResizable(value) { this.resizable.push(value); }
    setFullScreenable(value) { this.fullscreenable.push(value); }
    async loadURL(url) { this.loaded.push(url); }
  }
  return { created, opener: createPlayerWindowOpener(FakeBrowserWindow, { screen: null }) };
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

test('native player window uses the game-sized content area, Kitty title and brand icon', () => {
  const options = playerWindowOptions();
  assert.equal(options.width, 1024);
  assert.equal(options.height, 960);
  assert.equal(options.useContentSize, true);
  assert.equal(options.title, PLAYER_WINDOW_TITLE);
  assert.equal(PLAYER_WINDOW_TITLE, 'Kitty player');
  assert.equal(options.icon, PLAYER_ICON_PATH);
  assert.match(options.icon, /assets\/brand\/png\/icon-512\.png$/);
  assert.ok(fs.existsSync(options.icon), 'window icon exists on disk');
  assert.equal(options.resizable, true);
  assert.equal(options.fullscreenable, true);
  assert.equal(options.aspectRatio, 256 / 240);
  assert.equal(options.webPreferences.nodeIntegration, false);
  assert.equal(options.webPreferences.contextIsolation, true);
  assert.equal(options.webPreferences.sandbox, true);
  assert.equal(DEFAULT_PLATFORM, 'nes');
});

test('window sizing uses an integer multiple of each console resolution that fits the work area', () => {
  const workArea = { width: 1440, height: 812 };
  const expected = {
    nes: [768, 720], snes: [768, 672], gb: [800, 720], gbc: [800, 720],
    gba: [1200, 800], n64: [960, 720], sms: [1024, 768],
    md: [960, 672], lynx: [1120, 714], a5200: [1280, 768], gg: [800, 720],
  };
  for (const [platform, size] of Object.entries(expected)) {
    assert.deepEqual(Object.values({ w: playerWindowSize({ platform, workArea }).width, h: playerWindowSize({ platform, workArea }).height }), size, platform);
    const s = playerWindowSize({ platform, workArea });
    assert.equal(s.width % s.nativeWidth, 0, `${platform} width is an integer multiple`);
    assert.equal(s.height % s.nativeHeight, 0, `${platform} height is an integer multiple`);
    assert.equal(s.width / s.height, s.nativeWidth / s.nativeHeight, `${platform} keeps aspect ratio`);
    assert.ok(s.width <= workArea.width && s.height <= workArea.height, `${platform} fits the work area`);
  }
  assert.equal(playerWindowSize({ platform: 'NES', workArea }).width, 768);
  assert.equal(playerWindowSize({ platform: 'gameboy-advance' }).nativeWidth, 256, 'unknown default is NES');
  assert.deepEqual(displayForPlatform('gbc'), [160, 144]);
  assert.deepEqual(displayForPlatform('md'), [320, 224]);
  assert.deepEqual(displayForPlatform('lynx'), [160, 102]);
  assert.deepEqual(displayForPlatform('a5200'), [320, 192]);
  assert.deepEqual(Object.keys(PLATFORM_DISPLAY).map(normalizePlatform), Object.keys(PLATFORM_DISPLAY));
  assert.equal(normalizePlatform('nonsense'), DEFAULT_PLATFORM);
  assert.equal(normalizePlatform(null), DEFAULT_PLATFORM);
});

test('manifest console platform reaches the native player window through sandbox:openUrl', async () => {
  const { created, opener } = openedWindows();
  const { openUrl, external } = handlerHarness(opener);
  assert.equal(await openUrl({}, URL), true, 'bare URL (tray) still opens');
  assert.equal(await openUrl({}, { url: URL, platform: 'SNES' }), true);
  assert.equal(created.length, 2);
  assert.deepEqual(created[0].loaded, [URL]);
  assert.equal(created[0].options.width, 1024, 'bare URL defaults to NES');
  assert.equal(created[1].options.width, 1024, 'SNES at 3x would be 768 on a 1440x812 screen; no work area means 4x');
  assert.deepEqual(created[1].aspect.map((value) => Math.round(value * 1000)), [Math.round((256 / 224) * 1000)]);
  assert.deepEqual(created[1].resizable, [true]);
  assert.deepEqual(created[1].fullscreenable, [true]);
  assert.equal(created[1].menuVisible, false);
  assert.deepEqual(created[1].handlers.open(), { action: 'deny' });
  let prevented = false;
  created[1].handlers['page-title-updated']({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true, 'page title cannot rename the player window');
  assert.deepEqual(created[1].titles, ['Kitty player']);
  assert.equal(await openUrl({}, { url: 'https://evil.example/', platform: 'nes' }), false);
  assert.equal(await openUrl({}, 'file:///etc/passwd'), false);
  assert.equal(created.length, 2, 'non-loopback URLs never create a window');
  assert.deepEqual(external, [], 'shell.openExternal is not used by the player path');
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
  }
  assert.equal(await openUrl({}, 'https://evil.example/'), false);
  assert.equal(created.length, 2);
  assert.deepEqual(external, []);
});

test('tray and app share the same native player opener', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.cjs'), 'utf8');
  assert.match(app, /createPlayerWindowOpener\(BrowserWindow, \{ screen \}\)/);
  assert.match(app, /openPlayerWindow\(url, \{ platform:/);
  assert.match(app, /openPlayer:/);
  assert.doesNotMatch(app, /openPlayer:.*shell\.openExternal/);
  const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.cjs'), 'utf8');
  assert.match(preload, /openSandboxUrl: \(url, options\) => ipcRenderer\.invoke\('sandbox:openUrl', \{ url: String\(url\), platform: options\?\.platform \?\? null \}\)/);
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer.js'), 'utf8');
  assert.match(renderer, /openSandboxUrl\(row\.url, \{ platform: row\.platform \}\)/);
});

const PLAYER_HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'templates', '02-nes-local-homebrew', 'image', 'player.html'), 'utf8');

test('player command buttons live in a hideable overlay with a visible restore hint', () => {
  for (const id of ['start', 'reset', 'save', 'load', 'mute', 'fullscreen', 'screenshot', 'speed', 'help', 'slot', 'status', 'virtual-pad', 'gamepad-status']) {
    assert.match(PLAYER_HTML, new RegExp(`id="${id}"`), `${id} is in the overlay`);
  }
  assert.match(PLAYER_HTML, /id="toggle-controls"[^>]*aria-controls="controls"/);
  assert.match(PLAYER_HTML, /Controls hidden — press H or click "Show controls" to bring them back\./);
  assert.match(PLAYER_HTML, /body\[data-controls="hidden"\] #hidden-hint\{display:block\}/);
  assert.match(PLAYER_HTML, /e\.code === 'KeyH'/);
  assert.match(PLAYER_HTML, /e\.code === 'F1'/);
  assert.match(PLAYER_HTML, /#controls\[hidden\]\{display:none\}/, 'hidden attribute beats display:flex');
});

test('overlay toggle hides only the controls; game input and stream keep running', async () => {
  const h = mount(PLAYER_HTML);
  const controls = h.elements.get('controls');
  const toggle = h.elements.get('toggle-controls');
  const hint = h.elements.get('hidden-hint');
  assert.equal(controls.hidden, false);
  assert.equal(h.document.body.dataset.controls, 'visible');

  await h.elements.get('start').listeners.click[0]();
  h.fire('keydown', { code: 'KeyX' });
  h.tick();
  assert.deepEqual(h.socketSends.at(-1), { t: 'down', b: 'A' });

  h.fire('keydown', { code: 'KeyH' });
  assert.equal(controls.hidden, true);
  assert.equal(h.document.body.dataset.controls, 'hidden');
  assert.equal(toggle.textContent, 'Show controls (H)');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(hint.getAttribute('aria-hidden'), 'false');

  assert.equal(h.sockets[0].readyState, 1);
  assert.equal(h.sockets.length, 1);
  h.fire('keydown', { code: 'KeyZ' });
  h.tick();
  assert.deepEqual(h.socketSends.at(-1), { t: 'down', b: 'B' }, 'game keys still reach the emulator while hidden');
  assert.equal(h.elements.get('save').disabled, false, 'save stays armed while hidden');

  h.fire('keydown', { code: 'KeyH', repeat: true });
  h.fire('keydown', { code: 'KeyH', ctrlKey: true });
  assert.equal(controls.hidden, true);

  h.document.activeElement = toggle;
  toggle.listeners.click[0]();
  assert.equal(toggle.blurs, 1, 'focus returns to the game after a toggle click');
  assert.equal(controls.hidden, false);
  assert.equal(h.document.body.dataset.controls, 'visible');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(hint.getAttribute('aria-hidden'), 'true');
  h.fire('keydown', { code: 'F1' });
  assert.equal(controls.hidden, true);
  h.fire('keydown', { code: 'F1' });
  assert.equal(controls.hidden, false);
});
