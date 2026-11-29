// Item 191: first-boot screenshot of a running sandbox. Captured once in a
// hidden, muted, sandboxed window; loopback URLs only; saved under userData.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPreviewStore, previewKey } = require('../src/sandbox-preview.cjs');
const { isLoopbackUrl } = require('../src/main.cjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function fakeWindowClass(log) {
  return class FakeWindow {
    constructor(options) { this.options = options; this.destroyed = false; log.push({ created: options });
      this.webContents = {
        setAudioMuted: (v) => log.push({ muted: v }),
        setWindowOpenHandler: () => log.push({ denyOpen: true }),
        on: () => {},
        capturePage: async () => ({ isEmpty: () => false, resize: () => ({ toPNG: () => PNG }), toPNG: () => PNG }),
      };
    }
    async loadURL(url) { log.push({ loaded: url }); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; log.push({ destroyed: true }); }
  };
}

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gc-preview-'));

test('first boot captures once in a hidden muted sandboxed window and saves a PNG', async () => {
  const log = [];
  const dir = tmp();
  const store = createPreviewStore({ directory: dir, BrowserWindow: fakeWindowClass(log), isLoopbackUrl, settleMs: 0, wait: async () => {} });
  const uri = await store.capture({ configPath: '/p/gamecomposer.yml', service: 'nes', url: 'http://127.0.0.1:49304/' });
  assert.equal(uri, `data:image/png;base64,${PNG.toString('base64')}`);
  const created = log.find((e) => e.created).created;
  assert.equal(created.show, false);
  assert.equal(created.webPreferences.sandbox, true);
  assert.equal(created.webPreferences.nodeIntegration, false);
  assert.ok(created.webPreferences.preload === undefined);
  assert.ok(log.some((e) => e.muted === true));
  assert.ok(log.some((e) => e.denyOpen));
  assert.ok(log.some((e) => e.destroyed));
  assert.ok(fs.existsSync(path.join(dir, `${previewKey('/p/gamecomposer.yml', 'nes')}.png`)));
  // Later boots reuse the first image: no second window.
  const before = log.filter((e) => e.created).length;
  assert.equal(await store.capture({ configPath: '/p/gamecomposer.yml', service: 'nes', url: 'http://127.0.0.1:49304/' }), uri);
  assert.equal(log.filter((e) => e.created).length, before);
  assert.equal(store.get({ configPath: '/p/gamecomposer.yml', service: 'nes' }), uri);
});

test('non-loopback URLs are refused and open no window', async () => {
  const log = [];
  const store = createPreviewStore({ directory: tmp(), BrowserWindow: fakeWindowClass(log), isLoopbackUrl, settleMs: 0, wait: async () => {} });
  for (const url of ['https://example.com/', 'http://10.0.0.5:8080/', 'file:///etc/passwd', 'javascript:alert(1)', '']) {
    assert.equal(await store.capture({ configPath: '/p', service: 'nes', url }), null, url);
  }
  assert.equal(log.length, 0);
});

test('concurrent first-boot requests share one capture; failures fall back to null', async () => {
  const log = [];
  const store = createPreviewStore({ directory: tmp(), BrowserWindow: fakeWindowClass(log), isLoopbackUrl, settleMs: 0, wait: async () => {} });
  const args = { configPath: '/q', service: 'snes', url: 'http://localhost:5000/' };
  const [a, b] = await Promise.all([store.capture(args), store.capture(args)]);
  assert.equal(a, b);
  assert.equal(log.filter((e) => e.created).length, 1);
  class Broken { constructor() { this.webContents = { on() {}, capturePage: async () => { throw new Error('gpu'); } }; } async loadURL() {} isDestroyed() { return false; } destroy() {} }
  const broken = createPreviewStore({ directory: tmp(), BrowserWindow: Broken, isLoopbackUrl, settleMs: 0, wait: async () => {} });
  assert.equal(await broken.capture(args), null);
  assert.equal(broken.get(args), null);
});

test('IPC, preload and renderer are wired; pixel cover stays the fallback', () => {
  const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
  assert.match(src('main.cjs'), /ipcMain\.handle\('sandbox:capturePreview'[\s\S]*?isLoopbackUrl\(request\.url\)/);
  assert.match(src('preload.cjs'), /captureSandboxPreview: \(configPath, service, url\) => ipcRenderer\.invoke\('sandbox:capturePreview'/);
  assert.match(src('app.cjs'), /createPreviewStore\(\{ directory: path\.join\(app\.getPath\('userData'\), 'sandbox-previews'\), BrowserWindow, isLoopbackUrl \}\)/);
  const renderer = src('renderer.js');
  assert.match(renderer, /ensurePreview\(row, health === 'responding'\);/);
  assert.match(renderer, /previewImage\(previewFor\(row\.configPath, row\.service\), 'recent-thumb'\) \|\| coverImage\(/);
  assert.match(renderer, /previewImage\(projectPreview\(project\.configPath\), 'recent-thumb'\) \|\| coverImage\(/);
});
