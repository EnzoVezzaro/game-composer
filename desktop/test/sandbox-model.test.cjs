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
      game: { title: 'Kit’s Rooftop Run' },
      resources: { cpus: 2, memory: '512MiB' },
      outputs: { port: 8088 },
    },
  },
};

const DUO_PATH = '/repo/templates/10-console-duo/gamecomposer.yml';
const NES_PATH = '/repo/templates/01-nes-url-homebrew/gamecomposer.yml';
const NES_ONLY = { name: 'nes-url-homebrew', services: { nes: DUO.services.nes } };
const PROJECTS = [
  { configPath: DUO_PATH, projectId: 'duo000000000', config: DUO },
  { configPath: NES_PATH, projectId: 'nes000000000', config: NES_ONLY },
];
const key = model.rowKey;

function rec(project, instance, service, state = 'running', port = 49000) {
  const manifest = project === 'duo000000000' ? DUO_PATH : project === 'nes000000000' ? NES_PATH : null;
  return {
    container: `gc-${project}${instance === '1' ? '' : `_${instance}`}-${service}`, project, instance, service, manifest,
    state, running: state === 'running', url: state === 'running' ? `http://127.0.0.1:${port}/` : null,
  };
}

test('rows come from manifest services, in order, with resources and ports', () => {
  const state = model.buildSandboxState(PROJECTS, []);
  assert.deepEqual([...state.order], [key(DUO_PATH, '1', 'nes'), key(DUO_PATH, '1', 'snes'), key(NES_PATH, '1', 'nes')]);
  const nes = state.rows[key(DUO_PATH, '1', 'nes')].spec;
  assert.equal(nes.platform, 'NES');
  assert.equal(nes.model, 'NES-compatible');
  assert.equal(nes.emulator, 'unpkg.com · jsnes.min.js');
  assert.equal(model.resourcesLabel(nes), '1 CPU · 256MiB');
  assert.equal(nes.port, 8080);
  const snes = state.rows[key(DUO_PATH, '1', 'snes')].spec;
  assert.deepEqual([...snes.dependsOn], ['nes']);
  assert.equal(snes.emulator, 'local · ./assets/loader.js');
});

test('a project with no containers shows one placeholder instance, not created', () => {
  const state = model.buildSandboxState(PROJECTS, []);
  assert.deepEqual(state.groups.map((g) => [g.configPath, g.instance, g.placeholder]), [[DUO_PATH, '1', true], [NES_PATH, '1', true]]);
  for (const k of state.order) {
    assert.equal(state.rows[k].status, 'stopped');
    assert.equal(state.rows[k].detail, 'Not created yet');
    assert.equal(state.rows[k].container, null);
  }
  assert.equal(model.createSandboxState().order.length, 0);
});

test('the Kiri listing makes one group per instance, across projects, with its own URL', () => {
  const records = [
    rec('nes000000000', '1', 'nes', 'running', 50001),
    rec('nes000000000', '2', 'nes', 'running', 50002),
    rec('duo000000000', '1', 'nes', 'running', 50003),
    rec('duo000000000', '1', 'snes', 'exited'),
    rec('nes000000000', '10', 'nes', 'running', 50010),
  ];
  const state = model.buildSandboxState(PROJECTS, records, undefined, AT);
  assert.deepEqual(state.groups.map((g) => `${g.configPath === NES_PATH ? 'nes' : 'duo'}#${g.instance}`), ['duo#1', 'nes#1', 'nes#2', 'nes#10']);
  assert.equal(state.rows[key(NES_PATH, '2', 'nes')].url, 'http://127.0.0.1:50002/');
  assert.equal(state.rows[key(NES_PATH, '1', 'nes')].url, 'http://127.0.0.1:50001/');
  assert.equal(state.rows[key(DUO_PATH, '1', 'snes')].status, 'stopped');
  assert.equal(state.rows[key(DUO_PATH, '1', 'snes')].url, null);
  assert.equal(state.checkedAt, AT);
  const counts = model.summarize(state);
  assert.equal(counts.total, 5);
  assert.equal(counts.running, 4);
  assert.equal(counts.stopped, 1);
});

test('records for projects not open here are kept as read-only others', () => {
  const stranger = rec('fff000000000', '1', 'nes');
  const state = model.buildSandboxState(PROJECTS, [stranger, rec('nes000000000', '1', 'nes')]);
  assert.equal(state.others.length, 1);
  assert.equal(state.others[0].container, 'gc-fff000000000-nes');
});

test('a listing matches a project by manifest label even when the id differs (symlinked path)', () => {
  const record = { ...rec('nes000000000', '3', 'nes'), project: 'other0000000' };
  const state = model.buildSandboxState(PROJECTS, [record]);
  assert.ok(state.rows[key(NES_PATH, '3', 'nes')]);
  assert.equal(state.others.length, 0);
});

test('a refresh keeps logs, pending and last action per row and does not leak to other instances', () => {
  const records = [rec('nes000000000', '1', 'nes'), rec('nes000000000', '2', 'nes', 'running', 50002)];
  let state = model.buildSandboxState(PROJECTS, records);
  const one = key(NES_PATH, '1', 'nes');
  const two = key(NES_PATH, '2', 'nes');
  state = model.reduceSandboxes(state, { type: 'action-start', operation: 'down', keys: [two], at: AT });
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', keys: [one], output: '--- nes ---\nhello one', at: AT });
  state = model.reduceSandboxes(state, { type: 'listing', projects: PROJECTS, records, at: AT + 1 });
  assert.equal(state.rows[two].pending, 'down');
  assert.equal(state.rows[one].pending, null);
  assert.equal(state.rows[one].logs, 'hello one');
  assert.equal(state.rows[two].logs, '');
  assert.equal(state.rows[one].lastAction, 'logs');
  assert.equal(state.rows[two].lastAction, null);
});

test('an instance removed in Kiri disappears from the list; the others stay', () => {
  let state = model.buildSandboxState(PROJECTS, [rec('nes000000000', '1', 'nes'), rec('nes000000000', '2', 'nes')]);
  state = model.reduceSandboxes(state, { type: 'listing', projects: PROJECTS, records: [rec('nes000000000', '1', 'nes')], at: AT });
  assert.equal(state.rows[key(NES_PATH, '2', 'nes')], undefined);
  assert.equal(state.rows[key(NES_PATH, '1', 'nes')].status, 'running');
});

test('while up is in flight a row that is not running yet stays starting', () => {
  let state = model.buildSandboxState(PROJECTS, []);
  const k = key(DUO_PATH, '1', 'nes');
  state = model.reduceSandboxes(state, { type: 'action-start', operation: 'up', keys: [k], at: AT });
  assert.equal(state.rows[k].status, 'starting');
  state = model.reduceSandboxes(state, { type: 'listing', projects: PROJECTS, records: [], at: AT });
  assert.equal(state.rows[k].status, 'starting');
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'up', keys: [k], output: 'nes: started', at: AT });
  assert.equal(state.rows[k].status, 'starting');
  state = model.reduceSandboxes(state, { type: 'listing', projects: PROJECTS, records: [rec('duo000000000', '1', 'nes')], at: AT });
  assert.equal(state.rows[k].status, 'running');
});

test('a failed up/stop/down is an error; a failed status is unknown, never running', () => {
  let state = model.buildSandboxState(PROJECTS, []);
  const nes = key(DUO_PATH, '1', 'nes');
  const snes = key(DUO_PATH, '1', 'snes');
  const error = { title: 'Kiri is not available', next: 'Install Kiri', message: 'x' };
  state = model.reduceSandboxes(state, { type: 'action-failure', operation: 'up', keys: [nes], error, at: AT });
  assert.equal(state.rows[nes].status, 'error');
  assert.equal(state.rows[snes].status, 'stopped');
  state = model.reduceSandboxes(state, { type: 'action-failure', operation: 'status', keys: [snes], error, at: AT });
  assert.equal(state.rows[snes].status, 'unknown');
  // a failed row keeps its error across a listing that still has no container
  state = model.reduceSandboxes(state, { type: 'listing', projects: PROJECTS, records: [], at: AT });
  assert.equal(state.rows[nes].status, 'error');
});

test('stop and down mark stopped and clear the URL; down notes data is kept', () => {
  let state = model.buildSandboxState(PROJECTS, [rec('nes000000000', '1', 'nes')]);
  const k = key(NES_PATH, '1', 'nes');
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'down', keys: [k], output: '', at: AT });
  assert.equal(state.rows[k].status, 'stopped');
  assert.equal(state.rows[k].url, null);
  assert.match(state.rows[k].detail, /saves and user data kept/);
});

test('logs are split per sandbox, capped, and quiet refreshes do not touch last action', () => {
  let state = model.buildSandboxState(PROJECTS, []);
  const nes = key(DUO_PATH, '1', 'nes');
  const snes = key(DUO_PATH, '1', 'snes');
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', keys: [snes], output: '--- snes ---\nsnes line', at: AT });
  assert.equal(state.rows[snes].logs, 'snes line');
  assert.equal(state.rows[nes].logs, '');
  const big = `--- snes ---\n${'x'.repeat(30_000)}`;
  state = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', keys: [snes], output: big, quiet: true, at: AT + 5 });
  assert.equal(state.rows[snes].logs.length, 20_000);
  assert.equal(state.rows[snes].lastActionAt, AT);
  const same = model.reduceSandboxes(state, { type: 'action-success', operation: 'logs', keys: [snes], output: big, quiet: true, at: AT + 9 });
  assert.equal(same, state);
});

test('health applies only to running rows; unknown events and keys are ignored; state is not mutated', () => {
  const state = model.buildSandboxState(PROJECTS, [rec('nes000000000', '1', 'nes')]);
  const running = key(NES_PATH, '1', 'nes');
  const stopped = key(DUO_PATH, '1', 'nes');
  const next = model.reduceSandboxes(state, { type: 'health', key: running, health: 'responding' });
  assert.equal(next.rows[running].health, 'responding');
  assert.equal(state.rows[running].health, 'not checked');
  assert.equal(model.reduceSandboxes(next, { type: 'health', key: stopped, health: 'responding' }).rows[stopped].health, 'not checked');
  assert.equal(model.reduceSandboxes(next, { type: 'nope' }), next);
  assert.equal(model.reduceSandboxes(next, { type: 'action-start', operation: 'reboot', keys: [running] }), next);
  assert.ok(Object.isFrozen(next.rows[running]));
});

test('isBusy and groupFor are scoped to the given rows', () => {
  let state = model.buildSandboxState(PROJECTS, [rec('nes000000000', '1', 'nes'), rec('nes000000000', '2', 'nes')]);
  const one = key(NES_PATH, '1', 'nes');
  const two = key(NES_PATH, '2', 'nes');
  state = model.reduceSandboxes(state, { type: 'action-start', operation: 'stop', keys: [one], at: AT });
  assert.equal(model.isBusy(state, [one]), true);
  assert.equal(model.isBusy(state, [two]), false);
  assert.equal(model.groupFor(state, two).instance, '2');
});

test('instance ids sort numerically, then by name', () => {
  assert.deepEqual(['10', 'b', '2', '1', 'a'].sort(model.compareInstances), ['1', '2', '10', 'a', 'b']);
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
