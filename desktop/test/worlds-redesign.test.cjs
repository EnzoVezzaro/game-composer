// Worlds redesign: state-aware actions, confirmations, status filters and the
// busy state, through the pure action model and the real renderer (mock DOM).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const acts = require('../src/worlds-actions.js');
const { loadRenderer, flush } = require('./helpers/mock-dom.cjs');

const SRC = path.join(__dirname, '..', 'src');
const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');

const row = (status, extra = {}) => ({ status, container: null, url: null, ...extra });

// ---------- pure action model ----------

test('primary action follows the real state', () => {
  assert.equal(acts.serviceActions(row('running', { container: 'c', url: 'http://127.0.0.1:1/' })).primary, 'open');
  assert.equal(acts.serviceActions(row('running', { container: 'c' })).primary, 'logs', 'running without an address offers logs, not Start');
  assert.equal(acts.serviceActions(row('stopped')).primary, 'up');
  assert.equal(acts.serviceActions(row('error')).primary, 'up');
  assert.equal(acts.serviceActions(row('unknown')).primary, 'refresh');
  assert.equal(acts.serviceActions(row('starting')).primary, null, 'nothing to press while Kiri starts it and no container exists');
});

test('running rows never offer Start; stopped rows never offer Stop; no container means no Down or Logs', () => {
  const running = acts.serviceActions(row('running', { container: 'c', url: 'http://127.0.0.1:1/' }));
  assert.ok(![running.primary, ...running.secondary].includes('up'));
  assert.deepEqual([...running.danger], ['stop', 'down']);
  const exited = acts.serviceActions(row('stopped', { container: 'c' }));
  assert.deepEqual([...exited.danger], ['down']);
  assert.deepEqual([...exited.secondary], ['logs']);
  const fresh = acts.serviceActions(row('stopped'));
  assert.deepEqual([...fresh.danger], []);
  assert.deepEqual([...fresh.secondary], []);
});

test('instance actions: Start all only when something is not running; stop/down only when there is something to act on', () => {
  const allUp = acts.groupActions([row('running', { container: 'a' }), row('running', { container: 'b' })]);
  assert.equal(allUp.primary, null);
  assert.deepEqual([...allUp.danger], ['stop', 'down']);
  assert.equal(allUp.running, 2);
  const none = acts.groupActions([row('stopped'), row('stopped')]);
  assert.equal(none.primary, 'up');
  assert.deepEqual([...none.danger], []);
});

test('aggregate status: the worst state wins', () => {
  assert.equal(acts.aggregateStatus([row('running'), row('error')]), 'error');
  assert.equal(acts.aggregateStatus([row('running'), row('stopped')]), 'running');
  assert.equal(acts.aggregateStatus([row('stopped')]), 'stopped');
  assert.equal(acts.aggregateStatus([]), 'stopped');
});

test('destructive operations need confirmation and the copy names the target and consequence', () => {
  for (const op of ['stop', 'down', 'close', 'stop-all', 'down-all', 'restart']) assert.ok(acts.needsConfirm(op), op);
  for (const op of ['up', 'logs', 'open', 'refresh']) assert.equal(acts.needsConfirm(op), false, op);
  const down = acts.confirmCopy('down', { who: 'nes #2 in duo', count: 1 });
  assert.equal(down.title, 'Remove containers for nes #2 in duo?');
  assert.match(down.body, /Saves and user data are kept/);
  assert.equal(down.confirm, 'Remove containers');
  assert.match(acts.confirmCopy('close', { who: 'duo' }).body, /keep running in Kiri/);
});

test('shortPath keeps the last two segments; filter matches status', () => {
  assert.equal(acts.shortPath('/Users/me/game/templates/10-console-duo/gamecomposer.yml'), '…/10-console-duo/gamecomposer.yml');
  assert.equal(acts.shortPath('a/b.yml'), 'a/b.yml');
  assert.ok(acts.matchesFilter(row('running'), 'all'));
  assert.equal(acts.matchesFilter(row('running'), 'stopped'), false);
});

test('every Worlds copy key exists in English and Spanish', () => {
  const files = ['worlds-actions.js', 'worlds-view.js', 'renderer.js'].map((file) => fs.readFileSync(path.join(SRC, file), 'utf8'));
  const keys = new Set(files.flatMap((text) => [...text.matchAll(/'(worlds\.[a-zA-Z]+)'/g)].map((m) => m[1])));
  assert.ok(keys.size > 30);
  for (const key of keys) {
    assert.equal(typeof en[key], 'string', `en ${key}`);
    assert.equal(typeof es[key], 'string', `es ${key}`);
  }
});

test('::selection has its own readable colour, distinct from the lime fill', () => {
  assert.doesNotMatch(css, /::selection \{[^}]*var\(--lime\)/);
  assert.match(css, /::selection \{ background: var\(--selection\); color: var\(--on-selection\); \}/);
  assert.match(css, /--selection: #bcd9f5; --on-selection: #10233d;/);
  assert.match(css, /:root\[data-theme="dark"\] \{ --selection: #2f5c8a; --on-selection: #ffffff; \}/);
});

// ---------- renderer ----------

const DUO_PATH = '/repo/templates/10-console-duo/gamecomposer.yml';
const DUO = {
  name: 'console-duo',
  services: {
    nes: { console: { platform: 'nes' }, game: { title: 'Table Tennis' }, resources: { cpus: 1, memory: '256MiB' }, outputs: { port: 8080 } },
    snes: { console: { platform: 'snes' }, game: { title: 'Rooftop' }, resources: { cpus: 1, memory: '512MiB' }, outputs: { port: 8088 } },
  },
};
const fk = (service, action) => `${DUO_PATH}#1#${service}|${action}`;
const rec = (service, state, port) => ({
  container: `gc-duo-${service}`, project: 'duo', instance: '1', service, manifest: DUO_PATH, state,
  running: state === 'running', url: state === 'running' ? `http://127.0.0.1:${port}/` : null,
});

function bridge(kiri, overrides = {}) {
  const calls = [];
  return {
    calls,
    checkRuntime: async () => ({ ok: true, executable: 'py', source: 'test', version: '3.12' }),
    listTemplates: async () => [],
    listSandboxes: async () => { calls.push(['ls']); return kiri.map((item) => ({ ...item })); },
    restoreProject: async (configPath) => ({ configPath, projectId: 'duo', config: DUO, origin: { kind: 'file' } }),
    closeProject: async (configPath) => { calls.push(['close', configPath]); return true; },
    runLifecycle: async (request) => { calls.push([request.operation, request.services.join(), request.instance]); return { output: '' }; },
    probeSandbox: async () => ({ health: 'responding' }),
    openSandboxUrl: async (url) => { calls.push(['open', url]); return true; },
    ...overrides,
  };
}

async function settle() {
  for (let i = 0; i < 10; i += 1) await flush();
}

async function boot(kiri, overrides) {
  const desktop = bridge(kiri, overrides);
  const loaded = loadRenderer(desktop);
  await settle();
  await loaded.el('nav-sandboxes').click();
  return { desktop, ...loaded };
}

const q = (el, key) => el('sandbox-rows').querySelector(`[data-focus-key="${key}"]`);

test('a running service shows Open player as primary and no Start; a stopped one shows Start', async () => {
  const { el, desktop } = await boot([rec('nes', 'running', 50001), rec('snes', 'exited')]);
  assert.equal(q(el, fk('nes', 'up')), null, 'no Start on a running row');
  const open = q(el, fk('nes', 'open'));
  assert.match(open.className, /primary/);
  assert.match(open.textContent, /Open player/);
  const start = q(el, fk('snes', 'up'));
  assert.match(start.className, /primary/);
  assert.equal(q(el, fk('snes', 'stop')), null, 'no Stop on a stopped row');
  await open.click();
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'open'), [['open', 'http://127.0.0.1:50001/']]);
  assert.equal(el('up-all').disabled, false);
  assert.equal(el('stop-all').disabled, false);
});

test('Stop asks first; Cancel sends nothing, Confirm sends exactly that request', async () => {
  const { el, desktop } = await boot([rec('nes', 'running', 50001), rec('snes', 'running', 50002)]);
  await q(el, fk('nes', 'stop')).click();
  await settle();
  assert.equal(el('worlds-confirm').hidden, false);
  assert.equal(el('worlds-confirm-title').textContent, 'Stop nes #1 in console-duo?');
  assert.equal(el('worlds-confirm-ok').textContent, 'Stop');
  await el('worlds-confirm-cancel').click();
  await settle();
  assert.equal(el('worlds-confirm').hidden, true);
  assert.equal(desktop.calls.filter(([op]) => op === 'stop').length, 0);
  await q(el, fk('nes', 'stop')).click();
  await settle();
  await el('worlds-confirm-ok').click();
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'stop'), [['stop', 'nes', '1']]);
  assert.equal(el('up-all').disabled, true, 'every service running again per Kiri, so nothing to start');
});

test('Stop all and Remove all confirm with the service count before running', async () => {
  const { el, desktop } = await boot([rec('nes', 'running', 50001), rec('snes', 'exited')]);
  await el('stop-all').click();
  await settle();
  assert.match(el('worlds-confirm-body').textContent, /Stops all 1 service\(s\)/);
  await el('worlds-confirm-cancel').click();
  await el('down-all').click();
  await settle();
  assert.match(el('worlds-confirm-body').textContent, /containers of all 2 service\(s\)/);
  await el('worlds-confirm-ok').click();
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'down'), [['down', '', '1']]);
  assert.equal(desktop.calls.filter(([op]) => op === 'stop').length, 0);
});

test('count chips filter the list and show which filter is on', async () => {
  const { el } = await boot([rec('nes', 'running', 50001), rec('snes', 'exited')]);
  const chip = (key) => el('summary').querySelector(`[data-focus-key="filter|${key}"]`);
  assert.equal(chip('all').getAttribute('aria-pressed'), 'true');
  assert.equal(chip('error').disabled, true, 'an empty state cannot be chosen');
  await chip('running').click();
  await settle();
  assert.equal(chip('running').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(el('sandbox-rows').querySelectorAll('[data-key]').map((item) => item.dataset.name), ['nes']);
  await chip('running').click();
  await settle();
  assert.equal(chip('all').getAttribute('aria-pressed'), 'true', 'pressing the active chip clears it');
  assert.equal(el('sandbox-rows').querySelectorAll('[data-key]').length, 2);
});

test('while a call runs the row is busy, only Cancel (or a disabled label) is offered, then the Kiri result shows', async () => {
  let release;
  const { el } = await boot([rec('nes', 'exited'), rec('snes', 'exited')], {
    runLifecycle: (request) => (request.operation === 'up' ? new Promise((resolve) => { release = resolve; }) : Promise.resolve({ output: '' })),
  });
  q(el, fk('nes', 'up')).click();
  await settle();
  const busy = el('sandbox-rows').querySelectorAll('[data-key]').find((item) => item.dataset.name === 'nes');
  assert.equal(busy.getAttribute('aria-busy'), 'true');
  assert.equal(q(el, fk('nes', 'up')).textContent, 'Cancel');
  assert.equal(q(el, fk('nes', 'logs')), null);
  assert.equal(el('up-all').disabled, true, 'toolbar waits for the running call');
  const group = q(el, `${DUO_PATH}#1|group-up`);
  assert.equal(group.disabled, true);
  release({ output: '' });
  await settle();
  assert.equal(q(el, fk('nes', 'up')).textContent, 'Start', 'Kiri still reports exited, so Start is back');
  assert.match(el('sandbox-notice').textContent, /^Up finished for nes in console-duo #1 at/);
});

test('the Kiri line reports the real read time and Refresh re-reads the listing', async () => {
  const { el, desktop } = await boot([rec('nes', 'running', 50001)]);
  assert.equal(el('kiri-read').dataset.state, 'ok');
  assert.equal(el('kiri-read-text').textContent, 'Last read from Kiri just now');
  const before = desktop.calls.filter(([op]) => op === 'ls').length;
  await el('refresh-status').click();
  await settle();
  assert.equal(desktop.calls.filter(([op]) => op === 'ls').length, before + 1);
  assert.doesNotMatch(el('sandbox-notice').textContent, /Status read/, 'a successful read is reported on the Kiri line, not the notice');
});

test('project card shows a short path with the full path as tooltip, and Close confirms', async () => {
  const { el, desktop } = await boot([rec('nes', 'running', 50001)]);
  const card = el('sandbox-rows').querySelector('[data-project]');
  const pathText = card.querySelector('.path-text');
  assert.equal(pathText.textContent, '…/10-console-duo/gamecomposer.yml');
  assert.equal(pathText.getAttribute('title'), DUO_PATH);
  assert.equal(card.querySelector('.state-badge').dataset.status, 'running');
  await q(el, `${DUO_PATH}|close`).click();
  await settle();
  assert.equal(el('worlds-confirm-title').textContent, 'Close console-duo in Kitty?');
  await el('worlds-confirm-cancel').click();
  await settle();
  assert.equal(desktop.calls.filter(([op]) => op === 'close').length, 0);
});

test('detail panel offers the same state-aware actions as the selected row', async () => {
  const { el } = await boot([rec('nes', 'running', 50001), rec('snes', 'exited')]);
  const keys = el('detail-actions').querySelectorAll('[data-focus-key]').map((item) => item.dataset.focusKey);
  assert.ok(keys.includes(`detail:${fk('nes', 'open')}`));
  assert.ok(keys.includes(`detail:${fk('nes', 'stop')}`));
  assert.ok(!keys.includes(`detail:${fk('nes', 'up')}`));
  assert.match(el('detail-actions').textContent, /127\.0\.0\.1:50001/);
});
