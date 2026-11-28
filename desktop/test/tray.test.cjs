const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { createInsight } = require('../src/insight.cjs');
const { buildMenuTemplate, describeTemplate, trayState, formatBytes, formatDuration, formatPercent } = require('../src/tray-menu.cjs');
const { createTrayController, ICON_DIR } = require('../src/tray.cjs');
const { createSettingsStore, sanitize } = require('../src/settings.cjs');
const { NOW, ID_A, ID_B, fakeKiri, fakeHost } = require('./helpers/kiri-fixture.cjs');

const noopActions = () => {
  const calls = [];
  const record = (name) => (...args) => { calls.push([name, ...args]); };
  return {
    calls,
    actions: {
      openApp: record('openApp'), newSandbox: record('newSandbox'), openPlayer: record('openPlayer'),
      showInApp: record('showInApp'), showLogs: record('showLogs'), stop: record('stop'), down: record('down'),
      refresh: record('refresh'), quit: record('quit'),
    },
  };
};

async function snapshotFrom(options) {
  const kiri = fakeKiri(options);
  const insight = createInsight({ kiriPath: '/bin/kiri', run: kiri.run, now: () => NOW, hostSampler: fakeHost() });
  await insight.snapshot();
  return insight.snapshot();
}

const flatten = (template) => template.flatMap((item) => [item, ...(item.submenu ? flatten(item.submenu) : [])]);
const findItem = (template, id) => flatten(template).find((item) => item.id === id);

test('menu template snapshot for two running, one stopped and one failed sandbox', async () => {
  const snap = await snapshotFrom();
  const template = describeTemplate(buildMenuTemplate(snap, noopActions().actions));
  const labels = template.map((item) => (item === '---' ? '---' : item.label));
  const clock = labels[1];
  assert.match(clock, /^Updated \d\d:\d\d:\d\d$/);
  assert.deepEqual(labels, [
    'Kitty: 2 running, 1 in error',
    clock,
    '---',
    'Kiri: reachable · v0.2.2',
    'Kiri VM: 2 CPUs · 8 GB memory',
    'Sandboxes memory: 1 GB',
    'Host: CPU 25% · memory 8 GB / 16 GB',
    '---',
    'Running sandboxes (2)',
    'nes-url-homebrew · nes · 6m 0s · CPU 1.5% · 12 MB',
    'nes-url-homebrew #2 · nes · 2h 0m · CPU 12% · 1 GB',
    'Other sandboxes (2)',
    '---',
    'Totals: 2 running · 1 stopped · 1 error',
    'Recent errors',
    `${clockOf('2026-11-28T18:05:00Z')}  gba-demo: exited with code 2`,
    '---',
    'Open Kitty',
    'New sandbox…',
    'Refresh',
    '---',
    'Quit Kitty',
  ]);
  const first = template[9];
  assert.deepEqual(first.submenu, [
    { label: 'Template: 01-nes-url-homebrew', enabled: false },
    { label: 'Console: nes', enabled: false },
    { label: 'Status: running', enabled: false },
    { label: 'Uptime: 6m 0s', enabled: false },
    { label: 'CPU: 1.5%', enabled: false },
    { label: 'Memory: 12 MB / 256 MB', enabled: false },
    { label: 'URL: http://127.0.0.1:51310/', enabled: false },
    { label: 'Container: gc-60bfb2764493-nes', enabled: false },
    '---',
    { label: 'Open player' },
    { label: 'Show in app' },
    { label: 'Logs' },
    '---',
    { label: 'Stop' },
    { label: 'Down (remove container, keep saves)' },
  ]);
  const others = template[11].submenu.map((item) => item.label);
  assert.deepEqual(others, ['gba-demo · error', 'snes-url-homebrew · stopped']);
  const stoppedSub = template[11].submenu[1].submenu;
  assert.deepEqual(stoppedSub.find((i) => i.label === 'Stop'), { label: 'Stop', enabled: false });
  assert.deepEqual(stoppedSub.find((i) => i.label === 'Open player'), { label: 'Open player', enabled: false });
  assert.equal(stoppedSub.some((i) => /^URL:|^CPU:|^Uptime:/.test(i.label)), false);
});

function clockOf(iso) {
  const d = new Date(Date.parse(iso));
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

test('instance numbers distinguish duplicate sandboxes', async () => {
  const snap = await snapshotFrom();
  const template = buildMenuTemplate(snap, noopActions().actions);
  assert.match(findItem(template, `sandbox:${ID_A}`).label, /^nes-url-homebrew · /);
  assert.match(findItem(template, `sandbox:${ID_B}`).label, /^nes-url-homebrew #2 · /);
  const unlabelled = { ...snap, sandboxes: snap.sandboxes.map((s) => ({ ...s, instance: null })) };
  assert.match(findItem(buildMenuTemplate(unlabelled, noopActions().actions), `sandbox:${ID_B}`).label, /^nes-url-homebrew · /);
});

test('menu items call the action for exactly that sandbox', async () => {
  const snap = await snapshotFrom();
  const { actions, calls } = noopActions();
  const template = buildMenuTemplate(snap, actions);
  findItem(template, `stop:${ID_A}`).click();
  findItem(template, `down:${ID_B}`).click();
  findItem(template, `open-player:${ID_A}`).click();
  findItem(template, 'new-sandbox').click();
  assert.deepEqual(calls.map(([name, sandbox]) => [name, sandbox?.id]), [['stop', ID_A], ['down', ID_B], ['openPlayer', ID_A], ['newSandbox', undefined]]);
});

test('unreachable engine: warning badge and n/a, no fake sandboxes', async () => {
  const snap = await snapshotFrom({ failWith: 'kiri version failed: connection refused' });
  const state = trayState(snap);
  assert.deepEqual(state, { title: '', warning: true, tooltip: 'Kitty: Kiri unreachable' });
  const labels = describeTemplate(buildMenuTemplate(snap, noopActions().actions)).map((i) => i.label ?? i);
  assert.ok(labels.includes('Kiri: unreachable'));
  assert.ok(labels.includes('kiri version failed: connection refused'));
  assert.ok(labels.includes('Sandbox list unavailable while Kiri is unreachable'));
  assert.equal(labels.some((l) => /running sandboxes \([1-9]/i.test(l)), false);
});

test('badge shows running count, warns on errors, stays empty when idle', async () => {
  const snap = await snapshotFrom();
  assert.deepEqual(trayState(snap), { title: '2', warning: true, tooltip: 'Kitty: 2 running, 1 in error' });
  const healthy = { ...snap, totals: { running: 3, stopped: 0, error: 0, other: 0 } };
  assert.deepEqual(trayState(healthy), { title: '3', warning: false, tooltip: 'Kitty: 3 running' });
  const idle = { ...snap, totals: { running: 0, stopped: 1, error: 0, other: 0 } };
  assert.equal(trayState(idle).title, '');
  assert.equal(trayState(null).warning, false);
});

test('host memory on macOS is labelled as including file cache', async () => {
  const snap = await snapshotFrom();
  const mac = { ...snap, host: { ...snap.host, memoryIncludesCache: true } };
  const labels = describeTemplate(buildMenuTemplate(mac, noopActions().actions)).map((i) => i.label ?? i);
  assert.ok(labels.includes('Host: CPU 25% · memory 8 GB / 16 GB (incl. cache)'));
});

test('formatters say n/a for missing values', () => {
  assert.equal(formatBytes(null), 'n/a');
  assert.equal(formatBytes(512 * 1024 ** 2), '512 MB');
  assert.equal(formatPercent(undefined), 'n/a');
  assert.equal(formatPercent(0.04), '0.0%');
  assert.equal(formatDuration(null), 'n/a');
  assert.equal(formatDuration(90061000), '1d 1h');
});

// --- controller -----------------------------------------------------------

function fakeElectron() {
  const trays = [];
  class Tray extends EventEmitter {
    constructor(image) {
      super();
      this.image = image;
      this.destroyed = false;
      this.popups = 0;
      trays.push(this);
    }
    setImage(image) { this.image = image; }
    setToolTip(text) { this.tooltip = text; }
    setTitle(text) { this.title = text; }
    setContextMenu(menu) { this.contextMenu = menu; }
    popUpContextMenu(menu) { this.popups += 1; this.popped = menu; }
    destroy() { this.destroyed = true; }
  }
  const Menu = {
    buildFromTemplate(template) {
      const menu = new EventEmitter();
      menu.template = template;
      return menu;
    },
  };
  const nativeImage = {
    createFromPath(file) {
      return { file, template: false, setTemplateImage(value) { this.template = value; } };
    },
  };
  return { Tray, Menu, nativeImage, trays };
}

function fakeTimers() {
  const intervals = new Map();
  let next = 1;
  return {
    intervals,
    setInterval(fn, ms) { const id = next++; intervals.set(id, { fn, ms }); return id; },
    clearInterval(id) { intervals.delete(id); },
    setTimeout(fn) { const id = next++; Promise.resolve().then(fn); return id; },
    clearTimeout() {},
  };
}

function controller({ insight, platform = 'darwin', actions = noopActions().actions } = {}) {
  const electron = fakeElectron();
  const timers = fakeTimers();
  const kiri = fakeKiri();
  const realInsight = insight ?? createInsight({ kiriPath: '/bin/kiri', run: kiri.run, now: () => NOW, hostSampler: fakeHost() });
  const errors = [];
  const tray = createTrayController({ ...electron, insight: realInsight, actions, platform, timers, now: () => NOW, onError: (e) => errors.push(e) });
  return { tray, electron, timers, errors };
}

test('controller sets template icon, badge and tooltip from a real refresh', async () => {
  const { tray, electron } = controller();
  tray.start();
  await tray.refresh();
  const [instance] = electron.trays;
  assert.equal(instance.title, '2');
  assert.equal(instance.tooltip, 'Kitty: 2 running, 1 in error');
  assert.equal(path.basename(instance.image.file), 'trayWarningTemplate.png');
  assert.equal(instance.image.template, true);
});

test('refresh timer runs while active, speeds up while the menu is open, and is cleared on stop', async () => {
  const { tray, electron, timers } = controller();
  tray.start();
  await tray.refresh();
  assert.equal(timers.intervals.size, 1);
  assert.equal([...timers.intervals.values()][0].ms, 5000);
  tray.openMenu();
  await new Promise((resolve) => setImmediate(resolve));
  const instance = electron.trays[0];
  assert.equal(instance.popups, 1);
  instance.popped.emit('menu-will-show');
  assert.equal(timers.intervals.size, 1);
  assert.equal([...timers.intervals.values()][0].ms, 2000);
  instance.popped.emit('menu-will-close');
  assert.equal([...timers.intervals.values()][0].ms, 5000);
  tray.stop();
  assert.equal(timers.intervals.size, 0);
  assert.equal(instance.destroyed, true);
  assert.equal(tray.isRunning(), false);
});

test('a refresh that finishes after stop does not touch the destroyed tray', async () => {
  let release;
  const slow = { snapshot: () => new Promise((resolve) => { release = resolve; }) };
  const { tray, electron } = controller({ insight: slow });
  tray.start();
  const pending = tray.refresh();
  tray.stop();
  const before = electron.trays[0].tooltip;
  release({ at: NOW, engine: { reachable: true }, sandboxes: [], totals: { running: 9, stopped: 0, error: 0, other: 0 }, recentErrors: [], host: {} });
  await pending;
  assert.equal(electron.trays[0].tooltip, before);
  assert.equal(tray.getSnapshot(), null);
});

test('concurrent refreshes share one Kiri round trip', async () => {
  let count = 0;
  const counting = { snapshot: async () => { count += 1; return { at: NOW, engine: { reachable: true }, sandboxes: [], totals: { running: 0, stopped: 0, error: 0, other: 0 }, recentErrors: [], host: {} }; } };
  const { tray } = controller({ insight: counting });
  tray.start();
  await Promise.all([tray.refresh(), tray.refresh(), tray.refresh()]);
  assert.equal(count, 1);
  tray.stop();
});

test('Stop from the menu calls the stop action for that sandbox only, then refreshes', async () => {
  const { actions, calls } = noopActions();
  const { tray, electron } = controller({ actions });
  tray.start();
  await tray.refresh();
  const menu = electron.trays[0].popped ?? null;
  assert.equal(menu, null);
  await tray.openMenu();
  const template = electron.trays[0].popped.template;
  await findItem(template, `stop:${ID_A}`).click();
  assert.deepEqual(calls.filter(([name]) => name === 'stop').map(([, s]) => s.id), [ID_A]);
  tray.stop();
});

test('a failing menu action is surfaced in Recent errors instead of thrown', async () => {
  const { actions } = noopActions();
  actions.stop = () => { throw new Error('stop refused'); };
  const { tray, electron, errors } = controller({ actions });
  tray.start();
  await tray.refresh();
  await tray.openMenu();
  await findItem(electron.trays[0].popped.template, `stop:${ID_A}`).click();
  await tray.openMenu();
  const labels = flatten(electron.trays[0].popped.template).map((i) => i.label);
  assert.ok(labels.some((l) => /Menu action: stop refused/.test(l ?? '')));
  assert.equal(errors.length, 1);
  tray.stop();
});

test('linux attaches the menu to the tray instead of popping it up', async () => {
  const { tray, electron } = controller({ platform: 'linux' });
  tray.start();
  await tray.refresh();
  assert.ok(electron.trays[0].contextMenu);
  assert.equal(electron.trays[0].title, undefined);
  tray.stop();
});

test('setEnabled toggles the tray on and off', () => {
  const { tray, electron } = controller();
  tray.setEnabled(true);
  assert.equal(tray.isRunning(), true);
  tray.setEnabled(false);
  assert.equal(tray.isRunning(), false);
  assert.equal(electron.trays[0].destroyed, true);
});

// --- icons and settings ----------------------------------------------------

test('tray icons are monochrome macOS template images at 1x and 2x', () => {
  const pngSize = (file) => {
    const buffer = fs.readFileSync(path.join(ICON_DIR, file));
    assert.equal(buffer.toString('ascii', 1, 4), 'PNG', file);
    return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
  };
  for (const base of ['trayTemplate', 'trayWarningTemplate']) {
    assert.deepEqual(pngSize(`${base}.png`), [16, 16]);
    assert.deepEqual(pngSize(`${base}@2x.png`), [32, 32]);
  }
  for (const svg of ['tray-template.svg', 'tray-warning-template.svg']) {
    const source = fs.readFileSync(path.join(ICON_DIR, svg), 'utf8');
    const colours = new Set(source.match(/#[0-9a-f]{6}/gi).map((c) => c.toLowerCase()));
    assert.deepEqual([...colours], ['#000000'], `${svg} must be black-only so macOS can tint it`);
  }
});

test('settings persist "Show in menu bar" and reject bad values', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-'));
  try {
    const store = createSettingsStore({ directory: dir });
    assert.equal(store.get().showInMenuBar, true);
    store.set({ showInMenuBar: false });
    assert.equal(createSettingsStore({ directory: dir }).get().showInMenuBar, false);
    fs.writeFileSync(path.join(dir, 'settings.json'), '{"showInMenuBar":"yes","other":1}');
    assert.deepEqual(createSettingsStore({ directory: dir }).get(), { showInMenuBar: true });
    fs.writeFileSync(path.join(dir, 'settings.json'), 'not json');
    const errors = [];
    assert.equal(createSettingsStore({ directory: dir, onError: (e) => errors.push(e) }).get().showInMenuBar, true);
    assert.equal(errors.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual(sanitize(null), { showInMenuBar: true });
});

test('the tray toggle keeps the Settings groups that share settings.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-'));
  try {
    const { createSettingsStore: createGroupStore } = require('../src/settings-store.cjs');
    const groups = createGroupStore(path.join(dir, 'settings.json'));
    const saved = groups.save({ ...groups.load(), language: 'es', runtime: { ...groups.load().runtime, kiriPath: '/opt/kiri' } });
    assert.equal(saved.showInMenuBar, true); // same default as the tray
    createSettingsStore({ directory: dir }).set({ showInMenuBar: false });
    const after = groups.load();
    assert.equal(after.showInMenuBar, false);
    assert.equal(after.language, 'es');
    assert.equal(after.runtime.kiriPath, '/opt/kiri');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
