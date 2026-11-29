// Drives renderer.js through the real preload.cjs (with a fake Electron) and
// the real IPC handlers, so the request shape the UI sends is the one main.cjs
// accepts. Guards against the 526f5b2 bug where Run sent no operation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createDesktopHandlers, LIFECYCLE_OPERATIONS } = require('../src/main.cjs');
const { loadRenderer, flush } = require('./helpers/mock-dom.cjs');

const ROOT = path.resolve(__dirname, '../..');

function realBridge() {
  const handlers = new Map();
  const sent = [];
  let listings = 0;
  const duo = path.join(ROOT, 'templates', '10-console-duo', 'gamecomposer.yml');
  // First listing (startup restore) is empty; afterwards Kiri reports nes
  // exited and snes running, so every state-aware action is on screen.
  const records = () => JSON.stringify([
    { container: 'gc-duo-nes', project: 'duo', instance: '1', service: 'nes', manifest: duo, state: 'exited', running: false, url: null },
    { container: 'gc-duo-snes', project: 'duo', instance: '1', service: 'snes', manifest: duo, state: 'running', running: true, url: 'http://127.0.0.1:49999/' },
  ]);
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  const transportFactory = () => ({
    invoke: async (request) => {
      sent.push({ operation: request.operation, services: request.services ?? [], newInstance: request.newInstance });
      if (request.operation === 'config') return JSON.stringify({ name: 'console-duo', services: { nes: {}, snes: {} } });
      if (request.operation === 'status') return 'nes: absent\nsnes: absent';
      if (request.operation === 'ls') { listings += 1; return listings === 1 ? '[]' : records(); }
      return `${request.operation}: ok`;
    },
  });
  createDesktopHandlers({
    ipcMain,
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
    repositoryRoot: ROOT,
    transportFactory,
    pythonLocator: async () => ({ ok: true, executable: '/fake/python', source: 'test', version: '3.12.0' }),
  });
  const invoked = [];
  const sender = { id: 1, once() {}, send() {} };
  const ipcRenderer = {
    invoke: async (channel, payload) => {
      invoked.push({ channel, payload });
      const handler = handlers.get(channel);
      if (!handler) throw new Error(`No handler registered for '${channel}'`);
      return handler({ sender }, payload);
    },
    on() {},
    removeListener() {},
  };
  let api;
  const electron = { contextBridge: { exposeInMainWorld: (_name, value) => { api = value; } }, ipcRenderer };
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.cjs'), 'utf8');
  vm.runInNewContext(source, { require: (id) => (id === 'electron' ? electron : require(id)), Object, Array, String, Boolean });
  return { api, invoked, sent };
}

async function settle() {
  for (let i = 0; i < 8; i += 1) await flush();
}

test('every lifecycle request the UI sends through the real preload names a supported operation', async () => {
  const { api, invoked, sent } = realBridge();
  const { el } = loadRenderer(api);
  await settle();
  await el('template-list').querySelector('[data-id="10-console-duo"]').click();
  await settle();
  const rows = el('sandbox-rows');
  const project = invoked.find((call) => call.channel === 'project:openTemplate');
  assert.ok(project, 'template opened through the preload');
  const configPath = path.join(ROOT, 'templates', '10-console-duo', 'gamecomposer.yml');
  for (const key of ['nes|up', 'snes|stop', 'nes|logs', 'snes|down']) {
    const [service, action] = key.split('|');
    await rows.querySelector(`[data-focus-key="${configPath}#1#${service}|${action}"]`).click();
    await settle();
    if (!el('worlds-confirm').hidden) { await el('worlds-confirm-ok').click(); await settle(); }
  }
  await rows.querySelector(`[data-focus-key="${configPath}|new"]`).click();
  await settle();
  for (const id of ['refresh-status', 'up-all', 'stop-all', 'down-all', 'refresh-logs']) {
    await el(id).click();
    await settle();
    if (!el('worlds-confirm').hidden) { await el('worlds-confirm-ok').click(); await settle(); }
  }
  const runs = invoked.filter((call) => call.channel === 'lifecycle:run');
  assert.ok(runs.length >= 8, `expected at least 8 lifecycle requests, saw ${runs.length}`);
  for (const { payload } of runs) {
    assert.ok(LIFECYCLE_OPERATIONS.includes(payload.operation), `unsupported operation: ${payload.operation}`);
    assert.ok(Array.isArray(payload.services));
    assert.equal(payload.configPath, configPath, 'every request names its project');
    assert.ok(payload.instance === '1' || payload.newInstance === true, 'every request names its instance');
  }
  assert.ok(invoked.some((call) => call.channel === 'sandboxes:list'), 'Refresh status reads the Kiri list');
  assert.ok(sent.some((call) => call.operation === 'up' && call.newInstance === true), 'New instance reached the transport');
  assert.equal(el('sandbox-error').hidden, true, 'no request was rejected by main.cjs');
  const nesStop = sent.find((call) => call.operation === 'stop' && call.services.join() === 'snes');
  assert.ok(nesStop, 'row Stop reached the transport with its service name');
  assert.ok(invoked.every((call) => call.channel !== 'lifecycle:run' || call.payload.operation !== undefined));
});

test('the preload exposes only the documented bridge functions', () => {
  const { api } = realBridge();
  assert.deepEqual(Object.keys(api).sort(), [
    'cancelLifecycle', 'captureSandboxPreview', 'checkRuntime', 'closeProject', 'disconnectPhonePad', 'getEffectiveSettings', 'getManifestSchema', 'getSandboxPreview', 'getSettings', 'listSandboxes', 'listTemplates', 'onPhonePadRequest', 'onPhonePadStatus', 'onTrayNavigate', 'openDataFolder', 'openProject', 'openSandboxUrl',
    'openTemplate', 'phonePadCapabilities', 'pickCover', 'pickManifest', 'pickPath', 'pickRom', 'probeSandbox', 'registryRequest', 'resetSettingsGroup', 'restoreProject', 'runLifecycle', 'saveSettings', 'startPhoneController', 'startPhonePad', 'stopPhonePad',
  ]);
  assert.ok(Object.isFrozen(api));
});

test('tray navigation subscription uses the dedicated IPC channel and can be removed', () => {
  const listeners = new Map();
  const api = {};
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, value) => Object.assign(api, value) },
    ipcRenderer: {
      on: (channel, listener) => listeners.set(channel, listener),
      removeListener: (channel, listener) => { if (listeners.get(channel) === listener) listeners.delete(channel); },
      invoke: async () => null,
    },
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.cjs'), 'utf8');
  vm.runInNewContext(source, { require: (id) => (id === 'electron' ? electron : require(id)), Object, Array, String, Boolean });
  const received = [];
  const unsubscribe = api.onTrayNavigate((request) => received.push(request));
  listeners.get('tray:navigate')({}, { kind: 'newSandbox' });
  assert.deepEqual(received, [{ kind: 'newSandbox' }]);
  unsubscribe();
  assert.equal(listeners.has('tray:navigate'), false);
});

test('registry:request payloads are shape- and size-checked, and storage paths never come from the page', () => {
  const { registryPayload } = require('../src/main.cjs');
  const payload = registryPayload({ operation: 'library.addConsole', payload: { baseId: 'jsnes-nes', dataDir: '/etc', cacheDir: '/tmp', registryUrl: 'https://evil.test/index.json' } });
  assert.deepEqual(payload, { baseId: 'jsnes-nes' });
  for (const bad of [null, { operation: 'os.system', payload: {} }, { operation: 'library.add; rm', payload: {} }, { operation: 'library.list', payload: [] }, { operation: 'library.list' }]) {
    assert.throws(() => registryPayload(bad), TypeError);
  }
  assert.throws(() => registryPayload({ operation: 'library.addController', payload: { name: 'x'.repeat(300 * 1024) } }), RangeError);
});

test('Settings Re-detect: getEffectiveSettings sends only a boolean force, and refreshRuntimeChips updates both top-bar chips', async () => {
  const { api, invoked } = realBridge();
  const { el, window } = loadRenderer(api);
  await settle();
  invoked.length = 0;
  await api.getEffectiveSettings({ force: true, evil: '/etc/passwd' });
  assert.deepEqual(JSON.parse(JSON.stringify(invoked[0])), { channel: 'settings:effective', payload: { force: true } });
  invoked.length = 0;
  await window.GCStudio.refreshRuntimeChips();
  await settle();
  const channels = invoked.map((call) => call.channel);
  assert.ok(channels.includes('runtime:check'), channels.join(','));
  assert.ok(channels.includes('sandboxes:list'), channels.join(','));
  assert.match(el('runtime-chip-text').textContent, /Python 3\.12\.0/);
  assert.equal(el('hud-kiri').dataset.state, 'ok');
  assert.match(el('hud-kiri-text').textContent, /Kiri: ready/);
});
