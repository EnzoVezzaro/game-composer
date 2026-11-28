// UX state coverage for the services-first desktop layout: static markup and styles,
// the pure state core, and the DOM binding driven through a mock document.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
const rendererSource = fs.readFileSync(path.join(SRC, 'renderer.js'), 'utf8');
const core = require('../src/renderer.js');

const AT = new Date(2026, 10, 28, 9, 5, 7).getTime();

const OPEN_RESULT = Object.freeze({
  configPath: '/projects/arcade/gamecomposer.yml',
  projectDirectory: '/projects/arcade',
  config: {
    name: 'color-arcade',
    services: {
      nes: {
        console: { platform: 'nes', model: 'NES-compatible' },
        game: { title: '8-Bit Table Tennis' },
        resources: { cpus: 1, memory: '256MiB' },
        network: { mode: 'bridge' },
        outputs: { video: 'browser-local', port: 8080 },
      },
      snes: {
        console: { platform: 'snes' },
        game: { title: '**Homebrew** demo' },
        resources: { cpus: 0.5, memory: '1Gi' },
        network: { mode: 'none' },
        outputs: { video: 'none' },
      },
    },
  },
});

function opened(at = AT) {
  let state = core.reduce(core.createInitialState(), { type: 'project-opening', at });
  state = core.reduce(state, { type: 'project-opened', at, result: OPEN_RESULT });
  return state;
}

// ---------- Static markup ----------

test('markup leads with one primary action and a grouped lifecycle toolbar', () => {
  assert.match(html, /<button class="btn btn-primary" id="open-project" type="button">/);
  assert.equal((html.match(/btn-primary/g) || []).length, 1, 'exactly one primary button in markup');
  const group = /<div class="action-group" role="group" aria-label="Lifecycle actions">([\s\S]*?)<\/div>/.exec(html);
  assert.ok(group, 'lifecycle actions are grouped');
  for (const id of ['run-button', 'action-status', 'action-logs', 'action-stop', 'action-down']) {
    assert.match(group[1], new RegExp(`id="${id}" type="button" disabled`), `${id} starts disabled`);
  }
  assert.match(html, /id="action-down"[^>]*>Down</);
  assert.match(html, /class="btn btn-danger" id="action-down"/);
});

test('markup has a services table, honest empty state and project error region', () => {
  assert.match(html, /<table class="services" aria-labelledby="project-heading">/);
  for (const column of ['Service', 'Game', 'Console', 'CPU', 'Memory', 'Network', 'Port', 'State']) {
    assert.match(html, new RegExp(`<th scope="col"[^>]*>${column}</th>`));
  }
  assert.match(html, /id="services-table-wrap" hidden/);
  assert.match(html, /id="services-empty"/);
  assert.match(html, /id="project-error" role="alert" hidden/);
  assert.match(html, /id="services-panel"[^>]*aria-busy="false"/);
});

test('markup has a progress indicator hidden until a run starts', () => {
  assert.match(html, /id="lifecycle-progress" role="progressbar" aria-label="Lifecycle progress"[^>]*hidden/);
});

test('decorative hero, fake code preview and filler footer are gone', () => {
  for (const removed of ['orbit', 'code-preview', 'code-dot', 'footer-note', 'starts here', 'EARLY ACCESS']) {
    assert.doesNotMatch(html, new RegExp(removed), `${removed} should be removed`);
    assert.doesNotMatch(css, new RegExp(`\\.${removed.replace(/\s/g, '-')}\\b`), `${removed} styles should be removed`);
  }
  assert.match(html, />UNVERIFIED UNTIL LAUNCH</);
  assert.match(html, /CONTRACT <b>UNVERIFIED<\/b>/);
});

// ---------- Static styles ----------

test('styles stack the services table into labelled cards at 640px', () => {
  const narrow = css.slice(css.indexOf('@media (max-width: 640px)'));
  assert.match(narrow, /\.services td::before\s*\{[^}]*content:\s*attr\(data-label\)/);
  assert.match(narrow, /\.services thead\s*\{[^}]*position:\s*absolute/);
  assert.match(narrow, /\.action-group\s*\{[^}]*grid-template-columns:\s*repeat\(5/);
  assert.match(css, /\.table-wrap\s*\{[^}]*overflow-x:\s*auto/);
});

test('styles cover every service, player and progress state and respect reduced motion', () => {
  for (const key of ['up', 'busy', 'stopped', 'down']) assert.match(css, new RegExp(`\\.svc-${key}\\b`));
  assert.match(css, /\.player-surface\[data-state="expected"\]/);
  assert.match(css, /\.btn\[aria-busy="true"\]/);
  assert.match(css, /\.btn:disabled\s*\{[^}]*cursor:\s*not-allowed/);
  assert.match(css, /@keyframes progress-slide/);
  const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(reduced);
  assert.match(reduced[1], /animation:\s*none !important/);
  assert.match(reduced[1], /\.progress-bar\s*\{[^}]*width:\s*100%/);
});

// ---------- Pure core ----------

test('parseMemory and formatMemory handle common units and junk', () => {
  assert.equal(core.parseMemory('256MiB'), 256);
  assert.equal(core.parseMemory('1Gi'), 1024);
  assert.equal(core.parseMemory('512M'), 512);
  assert.equal(core.parseMemory('2048Ki'), 2);
  assert.equal(core.parseMemory('lots'), null);
  assert.equal(core.parseMemory(undefined), null);
  assert.equal(core.formatMemory(256), '256 MiB');
  assert.equal(core.formatMemory(1280), '1.3 GiB');
  assert.equal(core.formatMemory(null), '—');
});

test('summarizeProject lists services with declared resources and totals', () => {
  const project = core.summarizeProject(OPEN_RESULT);
  assert.equal(project.name, 'color-arcade');
  assert.equal(project.configPath, '/projects/arcade/gamecomposer.yml');
  assert.deepEqual(project.services.map((service) => service.id), ['nes', 'snes']);
  assert.deepEqual(project.services[0], {
    id: 'nes', game: '8-Bit Table Tennis', console: 'NES', cpus: 1, memoryMiB: 256, network: 'bridge', port: 8080,
  });
  assert.equal(project.services[1].game, 'Homebrew demo', 'markdown stripped from manifest text');
  assert.equal(project.services[1].port, null);
  assert.deepEqual(project.totals, { services: 2, cpus: 1.5, memoryMiB: 1280 });
  assert.equal(core.summaryText(project), '2 services · 1.5 CPU · 1.3 GiB requested');
  assert.ok(Object.isFrozen(project) && Object.isFrozen(project.services[0]));
});

test('summarizeProject tolerates missing or malformed config', () => {
  const empty = core.summarizeProject({ configPath: '/x/demo.yml', config: { services: null } });
  assert.equal(empty.name, 'demo.yml');
  assert.equal(empty.services.length, 0);
  assert.equal(core.summaryText(empty), 'No services declared');
  const junk = core.summarizeProject({ config: { services: { broken: 'oops' } } });
  assert.deepEqual(junk.services[0], { id: 'broken', game: '—', console: '—', cpus: null, memoryMiB: null, network: '—', port: null });
  assert.equal(core.summarizeProject(null).name, 'Untitled project');
  assert.equal(core.summaryText(null), 'No services');
});

test('opening a project moves through opening to open and marks parsing done', () => {
  const opening = core.reduce(core.createInitialState(), { type: 'project-opening', at: AT });
  assert.equal(opening.projectStatus, 'opening');
  assert.equal(core.reduce(opening, { type: 'start', operation: 'up', at: AT }), opening, 'no run while opening');
  const state = core.reduce(opening, { type: 'project-opened', at: AT, result: OPEN_RESULT });
  assert.equal(state.projectStatus, 'open');
  assert.equal(state.project.name, 'color-arcade');
  assert.deepEqual(state.steps.parsing, { state: 'done', at: AT });
  assert.equal(core.statusText(state), 'Ready: contract parsed · 09:05:07');
  assert.match(state.log.at(-1).text, /^Opened color-arcade: 2 services/);
});

test('a failed or cancelled open keeps the previous project and records the error', () => {
  const failedFresh = core.reduce(
    core.reduce(core.createInitialState(), { type: 'project-opening', at: AT }),
    { type: 'project-failed', at: AT, error: new Error('The project manifest is **invalid**.') },
  );
  assert.equal(failedFresh.projectStatus, 'error');
  assert.equal(failedFresh.projectError.title, 'Project could not be opened');
  assert.equal(failedFresh.projectError.message, 'The project manifest is invalid.');
  assert.equal(failedFresh.log.at(-1).level, 'error');

  const reopened = core.reduce(opened(), { type: 'project-opening', at: AT });
  const failed = core.reduce(reopened, { type: 'project-failed', at: AT, error: 'nope' });
  assert.equal(failed.projectStatus, 'open');
  assert.equal(failed.project.name, 'color-arcade');
  const cancelled = core.reduce(reopened, { type: 'project-cancelled', at: AT });
  assert.equal(cancelled.projectStatus, 'open');
  assert.equal(cancelled.projectError, null);
  assert.equal(core.reduce(core.createInitialState(), { type: 'project-cancelled', at: AT }).projectStatus, 'none');
});

test('project events are ignored while a lifecycle run is active', () => {
  const running = core.reduce(opened(), { type: 'start', operation: 'up', at: AT });
  assert.equal(core.reduce(running, { type: 'project-opening', at: AT }), running);
});

test('a named operation shows its phase while waiting and logs typed output on success', () => {
  let state = core.reduce(opened(), { type: 'start', operation: 'up', at: AT + 1000 });
  assert.equal(state.operation, 'up');
  assert.equal(core.statusText(state), 'Running: Start services (waiting for runner) · 09:05:08');
  assert.deepEqual(core.serviceStateView(state), { key: 'busy', label: 'Starting…' });
  state = core.reduce(state, { type: 'phase', phase: 'up', detail: 'running', at: AT + 2000 });
  assert.equal(core.statusText(state), 'Running: Start services · 09:05:09');
  state = core.reduce(state, {
    type: 'success',
    at: AT + 3000,
    result: { operation: 'up', ok: true, output: 'nes: started\nsnes: started', lines: ['nes: started', '', 'snes: `started`'] },
  });
  assert.equal(state.status, 'succeeded');
  assert.equal(state.serviceState, 'up');
  assert.equal(core.statusText(state), 'Finished: Start services · 09:05:10');
  const tail = state.log.slice(-3).map((entry) => [entry.level, entry.text]);
  assert.deepEqual(tail, [['info', 'Start services finished.'], ['output', 'nes: started'], ['output', 'snes: started']]);
  assert.deepEqual(core.serviceStateView(state), { key: 'up', label: 'Up requested' });
  assert.equal(state.steps.parsing.state, 'done', 'earlier phase results stay visible');
});

test('output is capped and empty output is stated', () => {
  const lines = Array.from({ length: core.MAX_OUTPUT_LINES + 5 }, (_, index) => `line ${index}`);
  let state = core.reduce(opened(), { type: 'start', operation: 'logs', at: AT });
  state = core.reduce(state, { type: 'success', at: AT, result: { lines } });
  assert.equal(state.log.filter((entry) => entry.level === 'output').length, core.MAX_OUTPUT_LINES + 1);
  assert.equal(state.log.at(-1).text, '… 5 more lines not shown.');
  assert.match(state.log.at(-2 - core.MAX_OUTPUT_LINES).text, /did not report individual phases/);
  assert.equal(state.serviceState, 'none', 'logs does not change service state');

  let quiet = core.reduce(opened(), { type: 'start', operation: 'status', at: AT });
  quiet = core.reduce(quiet, { type: 'success', at: AT, result: { operation: 'status', ok: true, output: '', lines: [] } });
  assert.equal(quiet.log.at(-1).text, 'No output.');
});

test('stop and down update service state; failures leave it unchanged', () => {
  const run = (state, operation, outcome) => {
    const started = core.reduce(state, { type: 'start', operation, at: AT });
    return core.reduce(started, outcome === 'ok'
      ? { type: 'success', at: AT, result: { lines: [] } }
      : { type: 'failure', at: AT, error: new Error('boom') });
  };
  let state = run(opened(), 'up', 'ok');
  state = run(state, 'stop', 'ok');
  assert.equal(state.serviceState, 'stopped');
  state = run(state, 'down', 'fail');
  assert.equal(state.status, 'error');
  assert.equal(state.serviceState, 'stopped');
  state = run(state, 'down', 'ok');
  assert.deepEqual(core.serviceStateView(state), { key: 'down', label: 'Torn down' });
  assert.equal(state.error, null, 'a new run clears the previous error');
});

test('actionHint names the next step for every state', () => {
  const env = { bridge: true, canOpen: true };
  assert.match(core.actionHint(core.createInitialState(), { bridge: false, canOpen: false }), /bridge did not load/);
  assert.equal(core.actionHint(core.createInitialState(), env), 'Open a project to enable lifecycle actions.');
  assert.match(core.actionHint(core.reduce(core.createInitialState(), { type: 'project-opening', at: AT }), env), /^Opening project/);
  const ready = opened();
  assert.match(core.actionHint(ready, env), /Up starts the services/);
  assert.match(core.actionHint(core.reduce(ready, { type: 'start', operation: 'stop', at: AT }), env), /^Stop services is running/);
  const up = core.reduce(core.reduce(ready, { type: 'start', operation: 'up', at: AT }), { type: 'success', at: AT, result: { lines: [] } });
  assert.match(core.actionHint(up, env), /Use Status or Logs/);
  const none = core.reduce(core.reduce(core.createInitialState(), { type: 'project-opening', at: AT }), {
    type: 'project-opened', at: AT, result: { config: { name: 'empty', services: {} } },
  });
  assert.match(core.actionHint(none, env), /declares no services/);
});

test('playerView only expects a port after Up and never claims verification', () => {
  const idle = core.playerView(opened());
  assert.equal(idle.key, 'empty');
  assert.match(idle.label, /Unverified until launch/);
  const up = core.reduce(core.reduce(opened(), { type: 'start', operation: 'up', at: AT }), { type: 'success', at: AT, result: { lines: [] } });
  const view = core.playerView(up);
  assert.equal(view.key, 'expected');
  assert.match(view.caption, /local port 8080/);
  assert.match(view.caption, /unverified until launch/);
  assert.match(view.label, /Unverified until launch/);
});

// ---------- DOM binding ----------

function mockElement(tag) {
  const listeners = {};
  const attributes = {};
  return {
    tag,
    hidden: false,
    disabled: false,
    textContent: '',
    className: '',
    dataset: {},
    children: [],
    scrollTop: 0,
    scrollHeight: 0,
    focused: 0,
    setAttribute(name, value) { attributes[name] = String(value); },
    getAttribute(name) { return attributes[name]; },
    addEventListener(type, handler) { listeners[type] = handler; },
    fire(type, event = {}) { return listeners[type] && listeners[type](event); },
    replaceChildren(...nodes) { this.children = nodes; },
    append(...nodes) { this.children.push(...nodes); },
    querySelectorAll() { return []; },
    focus() { this.focused += 1; },
  };
}

function textOf(node) {
  return node.textContent || node.children.map(textOf).join(' ');
}

function loadRenderer(desktop) {
  const elements = new Map();
  const document = {
    activeElement: null,
    getElementById(id) {
      if (!html.includes(`id="${id}"`)) return null;
      if (!elements.has(id)) elements.set(id, mockElement(id));
      return elements.get(id);
    },
    createElement: mockElement,
  };
  vm.runInNewContext(rendererSource, { window: { document, gameComposerDesktop: desktop } });
  return (id) => elements.get(id);
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const LIFECYCLE_IDS = ['run-button', 'action-status', 'action-logs', 'action-stop', 'action-down'];

test('empty state: Open is the primary action and lifecycle actions wait for a project', () => {
  const $ = loadRenderer({ contractStatus: 'UNVERIFIED', runLifecycle: async () => ({}), openProject: async () => null });
  assert.equal($('open-project').className, 'btn btn-primary');
  assert.equal($('open-project').disabled, false);
  assert.equal($('run-button').className, 'btn');
  for (const id of LIFECYCLE_IDS) assert.equal($(id).disabled, true, `${id} disabled`);
  assert.equal($('run-hint').textContent, 'Open a project to enable lifecycle actions.');
  assert.equal($('page-title').textContent, 'No project open');
  assert.equal($('services-empty').hidden, false);
  assert.equal($('services-table-wrap').hidden, true);
  assert.equal($('services-summary').textContent, 'No services');
  assert.equal($('connection-label').textContent, 'BRIDGE READY');
  assert.equal($('adapter-message').textContent, 'Contract unverified: waiting for a project');
  assert.equal($('lifecycle-progress').hidden, true);
});

test('no bridge: everything is disabled and the connection says so', () => {
  const $ = loadRenderer(undefined);
  assert.equal($('connection').dataset.state, 'offline');
  assert.equal($('connection-label').textContent, 'BRIDGE UNAVAILABLE');
  assert.equal($('open-project').disabled, true);
  for (const id of LIFECYCLE_IDS) assert.equal($(id).disabled, true);
  assert.match($('run-hint').textContent, /bridge did not load/);
});

test('loading then open: services table renders and Up becomes primary', async () => {
  const pending = deferred();
  const $ = loadRenderer({ contractStatus: 'UNVERIFIED', runLifecycle: async () => ({}), openProject: () => pending.promise });
  const click = $('open-project').fire('click');
  assert.equal($('services-panel').getAttribute('aria-busy'), 'true');
  assert.equal($('services-panel').dataset.project, 'opening');
  assert.equal($('services-summary').textContent, 'Opening…');
  assert.equal($('services-empty-title').textContent, 'Opening project…');
  assert.equal($('open-project').disabled, true);
  pending.resolve(OPEN_RESULT);
  await click;

  assert.equal($('services-panel').getAttribute('aria-busy'), 'false');
  assert.equal($('page-title').textContent, 'color-arcade');
  assert.equal($('project-crumb').textContent, 'color-arcade');
  assert.equal($('project-path').textContent, '/projects/arcade/gamecomposer.yml');
  assert.equal($('services-table-wrap').hidden, false);
  assert.equal($('services-empty').hidden, true);
  assert.equal($('services-summary').textContent, '2 services · 1.5 CPU · 1.3 GiB requested');
  const rows = $('services-body').children;
  assert.equal(rows.length, 2);
  const cells = rows[0].children;
  assert.equal(cells[0].tag, 'th');
  assert.equal(cells[0].getAttribute('scope'), 'row');
  assert.deepEqual(cells.slice(1, 7).map((node) => node.dataset.label), ['Game', 'Console', 'CPU', 'Memory', 'Network', 'Port']);
  assert.deepEqual(cells.slice(0, 7).map(textOf), ['nes', '8-Bit Table Tennis', 'NES', '1', '256 MiB', 'bridge', '8080']);
  assert.equal(textOf(cells[7]), 'Not started');
  assert.equal($('open-project').className, 'btn');
  assert.equal($('run-button').className, 'btn btn-primary');
  for (const id of LIFECYCLE_IDS) assert.equal($(id).disabled, false);
  assert.equal($('run-button').focused, 1, 'focus moves to the next action');
  assert.equal($('lifecycle-status').textContent.startsWith('Ready: contract parsed'), true);
  const parsing = $('lifecycle-steps').children.find((item) => item.dataset.phase === 'parsing');
  assert.match(parsing.className, /step-done/);
});

test('open failure: the error is shown in the project area and Open stays primary', async () => {
  const $ = loadRenderer({
    contractStatus: 'UNVERIFIED',
    runLifecycle: async () => ({}),
    openProject: async () => { throw new Error('The project manifest is invalid. Details: `services` must be a **mapping**'); },
  });
  await $('open-project').fire('click');
  assert.equal($('project-error').hidden, false);
  assert.equal($('project-error-title').textContent, 'Project could not be opened');
  assert.equal($('project-error-message').textContent, 'The project manifest is invalid. Details: services must be a mapping');
  assert.equal($('open-project').className, 'btn btn-primary');
  assert.equal($('open-project').focused, 1);
  assert.equal($('run-button').disabled, true);
  assert.equal($('lifecycle-error').hidden, true, 'lifecycle error panel is reserved for runs');
});

test('running: progress is visible, actions lock and onPhase drives the steps', async () => {
  const pending = deferred();
  const calls = [];
  const $ = loadRenderer({
    contractStatus: 'UNVERIFIED',
    openProject: async () => OPEN_RESULT,
    runLifecycle: (request) => { calls.push(request); return pending.promise; },
  });
  await $('open-project').fire('click');
  const click = $('run-button').fire('click');
  assert.equal(calls[0].operation, 'up');
  assert.equal(typeof calls[0].onPhase, 'function');

  assert.equal($('lifecycle').dataset.status, 'running');
  assert.equal($('lifecycle').getAttribute('aria-busy'), 'true');
  assert.equal($('lifecycle-progress').hidden, false);
  assert.match($('lifecycle-progress').getAttribute('aria-valuetext'), /^Running: Start services \(waiting for runner\)/);
  for (const id of LIFECYCLE_IDS) assert.equal($(id).disabled, true);
  assert.equal($('open-project').disabled, true);
  assert.equal($('run-button').getAttribute('aria-busy'), 'true');
  assert.equal($('action-stop').getAttribute('aria-busy'), 'false');
  assert.equal(textOf($('services-body').children[0].children[7]), 'Starting…');
  assert.match($('run-hint').textContent, /Start services is running/);

  calls[0].onPhase('up', 'running');
  assert.match($('lifecycle-status').textContent, /^Running: Start services · \d\d:\d\d:\d\d$/);
  const up = $('lifecycle-steps').children.find((item) => item.dataset.phase === 'up');
  assert.match(up.className, /step-active/);
  assert.equal(up.getAttribute('aria-current'), 'step');

  pending.resolve({ operation: 'up', ok: true, output: 'nes: started', lines: ['nes: started'] });
  await click;
  assert.equal($('lifecycle-progress').hidden, true);
  assert.equal($('lifecycle-state').textContent, 'SUCCEEDED');
  assert.equal(textOf($('services-body').children[0].children[7]), 'Up requested');
  const last = $('lifecycle-log').children.at(-1);
  assert.equal(last.className, 'log-entry log-output');
  assert.equal(textOf(last.children[1]), 'nes: started');
  assert.equal($('player-surface').dataset.state, 'expected');
  assert.match($('player-surface').getAttribute('aria-label'), /Unverified until launch: expected on local port 8080/);
  assert.match($('player-caption').textContent, /local port 8080/);
  assert.equal($('run-button').focused, 2);
  for (const id of LIFECYCLE_IDS) assert.equal($(id).disabled, false);
});

test('each lifecycle button sends its own operation and errors land in the error panel', async () => {
  const calls = [];
  const $ = loadRenderer({
    contractStatus: 'UNVERIFIED',
    openProject: async () => OPEN_RESULT,
    runLifecycle: async ({ operation }) => {
      calls.push(operation);
      if (operation === 'down') throw Object.assign(new Error('down timed out after `30000` ms'), { code: 'PYTHON_API_TIMEOUT' });
      return { operation, ok: true, output: '', lines: [] };
    },
  });
  await $('open-project').fire('click');
  for (const id of ['action-status', 'action-logs', 'action-stop', 'action-down']) await $(id).fire('click');
  assert.deepEqual(calls, ['status', 'logs', 'stop', 'down']);
  assert.equal($('lifecycle-error').hidden, false);
  assert.equal($('lifecycle-error-title').textContent, 'The run timed out');
  assert.equal($('lifecycle-error-message').textContent, 'down timed out after 30000 ms');
  assert.equal($('lifecycle-error-code').textContent, 'Code PYTHON_API_TIMEOUT');
  assert.equal(textOf($('services-body').children[0].children[7]), 'Stopped', 'failed down leaves stop result');
  assert.equal($('action-down').focused, 1);
});

test('cancelled open dialog returns to the empty state without an error', async () => {
  const $ = loadRenderer({ contractStatus: 'UNVERIFIED', runLifecycle: async () => ({}), openProject: async () => null });
  await $('open-project').fire('click');
  assert.equal($('services-panel').dataset.project, 'none');
  assert.equal($('project-error').hidden, true);
  assert.equal($('services-empty-title').textContent, 'No project open');
  assert.equal($('open-project').focused, 1);
});
