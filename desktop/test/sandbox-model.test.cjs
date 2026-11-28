const assert = require('node:assert/strict');
const test = require('node:test');
const model = require('../src/sandbox-model.js');

const AT = new Date(2026, 10, 28, 9, 5, 7).getTime();
const DUO = {
  name: 'console-duo',
  services: {
    nes: {
      console: { platform: 'nes', model: 'NES-compatible' },
      emulator: { source: { url: 'https://unpkg.com/jsnes@2.1.0/dist/jsnes.min.js', sha256: 'x' } },
      game: { title: '8-Bit Table Tennis' },
      resources: { cpus: 1, memory: '256MiB' },
      outputs: { video: 'browser-local', audio: 'browser-local', port: 8080 },
      network: { mode: 'bridge' },
      controls: { gamepads: 1 },
      lifecycle: { restart: 'never' },
      storage: { saves: './data/nes/saves' },
    },
    snes: {
      depends_on: ['nes'],
      console: { platform: 'snes' },
      emulator: { source: { path: './assets/loader.js' } },
      game: { title: 'Pocket Bugs' },
      resources: { cpus: 2, memory: '512MiB' },
      outputs: { port: 8088 },
    },
  },
};

test('rows come from manifest services, in order, with resources and ports', () => {
  const state = model.createSandboxState(DUO);
  assert.deepEqual([...state.order], ['nes', 'snes']);
  const nes = state.rows.nes.spec;
  assert.equal(nes.platform, 'NES');
  assert.equal(nes.model, 'NES-compatible');
  assert.equal(nes.emulator, 'unpkg.com · jsnes.min.js');
  assert.equal(model.resourcesLabel(nes), '1 CPU · 256MiB');
  assert.equal(nes.port, 8080);
  const snes = state.rows.snes.spec;
  assert.equal(snes.emulator, 'local · ./assets/loader.js');
  assert.deepEqual([...snes.dependsOn], ['nes']);
  assert.equal(snes.network, '—');
});

test('every row starts unknown: nothing is claimed before a real status result', () => {
  const state = model.createSandboxState(DUO);
  for (const name of state.order) {
    assert.equal(state.rows[name].status, 'unknown');
    assert.equal(state.rows[name].url, null);
  }
  assert.deepEqual({ ...model.summarize(state) }, { total: 2, unknown: 2, starting: 0, running: 0, stopped: 0, error: 0 });
  assert.equal(model.createSandboxState(null).order.length, 0);
});

test('runtime states map onto the five statuses', () => {
  const cases = {
    running: 'running', restarting: 'starting', created: 'stopped', exited: 'stopped',
    paused: 'stopped', absent: 'stopped', dead: 'error', weird: 'unknown', '': 'unknown',
  };
  for (const [raw, status] of Object.entries(cases)) assert.equal(model.mapRuntimeState(raw).status, status, raw);
  assert.equal(model.mapRuntimeState('absent').detail, 'Not created yet');
});

test('status output parsing keeps the URL only when it is an http(s) URL', () => {
  const parsed = model.parseStatusOutput('nes: running http://127.0.0.1:49153/\nsnes: absent\ngarbage line\nx: running not-a-url');
  assert.deepEqual({ ...parsed.nes }, { state: 'running', url: 'http://127.0.0.1:49153/' });
  assert.deepEqual({ ...parsed.snes }, { state: 'absent', url: null });
  assert.equal(parsed.x.url, null);
});

test('a status result sets status, URL and summary counts', () => {
  let state = model.createSandboxState(DUO);
  state = model.reduceSandboxes(state, { type: 'action-start', operation: 'status', names: [], at: AT });
  assert.equal(state.rows.nes.pending, 'status');
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'status', names: [], output: 'nes: running http://127.0.0.1:49153/\nsnes: exited', at: AT });
  assert.equal(state.rows.nes.status, 'running');
  assert.equal(state.rows.nes.url, 'http://127.0.0.1:49153/');
  assert.equal(state.rows.snes.status, 'stopped');
  assert.equal(state.rows.nes.pending, null);
  assert.equal(state.checkedAt, AT);
  assert.deepEqual({ ...model.summarize(state) }, { total: 2, unknown: 0, starting: 0, running: 1, stopped: 1, error: 0 });
});

test('up is "starting" until a status check proves running', () => {
  let state = model.createSandboxState(DUO);
  state = model.reduceSandboxes(state, { type: 'action-start', operation: 'up', names: ['nes'], at: AT });
  assert.equal(state.rows.nes.status, 'starting');
  assert.equal(state.rows.snes.status, 'unknown');
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'up', names: ['nes'], output: 'nes: http://127.0.0.1:1/', at: AT + 1 });
  assert.equal(state.rows.nes.status, 'starting');
  assert.equal(state.rows.nes.lastAction, 'up');
  assert.equal(state.rows.nes.lastActionAt, AT + 1);
  assert.equal(state.rows.nes.url, null);
});

test('a failed up/stop/down is an error; a failed status is unknown, never running', () => {
  const error = { title: 'Kiri is not available', message: 'Kiri CLI is required.', next: 'Install Kiri.' };
  let state = model.reduceSandboxes(model.createSandboxState(DUO), { type: 'action-failure', operation: 'up', names: ['nes'], error, at: AT });
  assert.equal(state.rows.nes.status, 'error');
  assert.equal(state.rows.nes.error, error);
  state = model.reduceSandboxes(state, { type: 'action-failure', operation: 'status', names: [], error, at: AT });
  assert.equal(state.rows.nes.status, 'unknown');
  assert.equal(state.rows.nes.detail, 'Status unavailable');
});

test('stop and down mark stopped and clear the URL; down notes data is kept', () => {
  let state = model.reduceSandboxes(model.createSandboxState(DUO), { type: 'action-success', operation: 'status', names: [], output: 'nes: running http://127.0.0.1:2/', at: AT });
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'stop', names: ['nes'], output: 'nes: stopped', at: AT });
  assert.equal(state.rows.nes.status, 'stopped');
  assert.equal(state.rows.nes.url, null);
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'down', names: [], output: '', at: AT });
  assert.match(state.rows.snes.detail, /saves and user data kept/);
});

test('logs are split per sandbox, capped, and quiet refreshes do not touch last action', () => {
  let state = model.createSandboxState(DUO);
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', names: [], output: '--- nes ---\na\nb\n--- snes ---\nc', at: AT });
  assert.equal(state.rows.nes.logs, 'a\nb');
  assert.equal(state.rows.snes.logs, 'c');
  assert.equal(state.rows.nes.lastAction, 'logs');
  const same = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', names: ['nes'], output: '--- nes ---\na\nb', quiet: true, at: AT + 9 });
  assert.equal(same, state);
  const grown = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', names: ['nes'], output: '--- nes ---\na\nb\nc', quiet: true, at: AT + 9 });
  assert.equal(grown.rows.nes.logs, 'a\nb\nc');
  assert.equal(grown.rows.nes.lastActionAt, AT);
  const big = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', names: ['nes'], output: `--- nes ---\n${'x'.repeat(30_000)}`, at: AT });
  assert.equal(big.rows.nes.logs.length, 20_000);
});

test('health applies only to running rows; unknown events and names are ignored; state is not mutated', () => {
  const initial = model.createSandboxState(DUO);
  assert.equal(model.reduceSandboxes(initial, { type: 'health', name: 'nes', health: 'responding' }).rows.nes.health, 'not checked');
  assert.equal(model.reduceSandboxes(initial, { type: 'nope' }), initial);
  assert.equal(model.reduceSandboxes(initial, { type: 'action-start', operation: 'restart' }), initial);
  const next = model.reduceSandboxes(initial, { type: 'action-start', operation: 'logs', names: ['ghost', 'nes'], at: AT });
  assert.equal(initial.rows.nes.pending, null);
  assert.equal(next.rows.nes.pending, 'logs');
  assert.equal(model.isBusy(next), true);
  assert.ok(Object.isFrozen(next.rows.nes));
});
