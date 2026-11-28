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

// ---------- Static markup checks ----------

test('every button has a type and an accessible name', () => {
  const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
  assert.ok(buttons.length >= 4, 'expected rail, run and clear buttons');
  for (const [, attrs, inner] of buttons) {
    assert.match(attrs, /type="button"/, `button missing type: ${attrs}`);
    const visibleText = inner.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
    assert.ok(/aria-label="[^"]+"/.test(attrs) || visibleText.length > 0, `button has no accessible name: ${attrs}`);
  }
});

test('markup has landmarks, skip link and live regions', () => {
  assert.match(html, /<a class="skip-link" href="#main-content">/);
  assert.match(html, /<main[^>]*id="main-content"/);
  assert.match(html, /<nav[^>]*aria-label="Workspace navigation"/);
  assert.match(html, /id="lifecycle-status"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="lifecycle-log"[^>]*role="log"/);
  assert.match(html, /id="lifecycle-error"[^>]*role="alert"[^>]*hidden/);
  assert.match(html, /<ol class="steps" id="lifecycle-steps" aria-label="Lifecycle phases">/);
});

test('every id the renderer looks up exists exactly once in the markup', () => {
  const ids = [...rendererSource.matchAll(/el\('([a-z-]+)'\)/g)].map((match) => match[1]);
  assert.ok(ids.length >= 10);
  for (const id of ids) {
    const count = html.split(`id="${id}"`).length - 1;
    assert.equal(count, 1, `id "${id}" appears ${count} times`);
  }
});

test('player surface is visible and honestly labelled unverified until launch', () => {
  assert.match(html, /id="player-surface"[^>]*aria-label="[^"]*Unverified until launch[^"]*"/);
  assert.match(html, />UNVERIFIED UNTIL LAUNCH</);
  assert.doesNotMatch(html, /id="player-surface"[^>]*hidden/);
});

test('markup contains no markdown artifacts and no inline scripts or handlers', () => {
  const text = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /\*\*|`|\]\(|^#{1,6}\s/m);
  assert.doesNotMatch(html, /<script>(?!<\/script>)/);
  assert.doesNotMatch(html, /\son[a-z]+="/i);
  assert.match(html, /Content-Security-Policy/);
});

test('renderer writes text only, never HTML strings', () => {
  assert.doesNotMatch(rendererSource, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

// ---------- Static style checks ----------

test('styles define visible focus states and a skip link reveal', () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid/);
  assert.match(css, /\.skip-link:focus\s*\{[^}]*top:/);
  assert.doesNotMatch(css, /outline:\s*(none|0)\s*!important/);
});

test('styles are responsive for narrow windows without a fixed min-width', () => {
  assert.doesNotMatch(css, /body\s*\{[^}]*min-width/);
  for (const width of [960, 850, 640]) {
    assert.match(css, new RegExp(`@media \\(max-width: ${width}px\\)`));
  }
  assert.match(css, /@media \(max-width: 850px\)[\s\S]*?\.card-body\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /@media \(max-width: 960px\)[\s\S]*?\.run-grid\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('styles cover every lifecycle state and step state', () => {
  for (const status of ['running', 'succeeded', 'error']) {
    assert.match(css, new RegExp(`\\.lifecycle\\[data-status="${status}"\\]`));
  }
  for (const step of ['active', 'done', 'failed']) assert.match(css, new RegExp(`\\.step-${step}`));
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none/);
});

// ---------- Pure lifecycle core ----------

test('formatTime renders HH:MM:SS and tolerates bad input', () => {
  assert.equal(core.formatTime(AT), '09:05:07');
  assert.equal(core.formatTime('not a date'), '--:--:--');
});

test('cleanMessage strips markdown artifacts', () => {
  const input = '## Failure\n**Config** not found at `/tmp/gamecomposer.yml`.\n- see [docs](https://x.test) for _details_';
  assert.equal(core.cleanMessage(input), 'Failure Config not found at /tmp/gamecomposer.yml. see docs for details');
  assert.equal(core.cleanMessage(undefined), '');
  assert.equal(core.cleanMessage('x'.repeat(2000)).length, 600);
  assert.equal(core.cleanMessage('snake_case_name stays'), 'snake_case_name stays');
});

test('describeError maps bridge codes to readable titles', () => {
  const error = Object.assign(new Error('Python API operation "up" exited with code 1: FileNotFoundError: **gamecomposer.yml**'), {
    code: 'PYTHON_API_CONFIG_NOT_FOUND',
  });
  const described = core.describeError(error);
  assert.equal(described.title, 'gamecomposer.yml was not found');
  assert.doesNotMatch(described.message, /\*\*/);
  assert.equal(described.code, 'PYTHON_API_CONFIG_NOT_FOUND');
  assert.deepEqual(core.describeError(undefined), { title: 'Lifecycle could not run', message: 'No error detail was reported.', code: null });
  for (const code of ['PYTHON_API_TIMEOUT', 'PYTHON_API_MODULE_UNAVAILABLE', 'PYTHON_API_LIFECYCLE_FAILED']) {
    assert.ok(core.ERROR_TITLES[code], code);
  }
});

test('initial state is idle with every phase pending', () => {
  const state = core.createInitialState();
  assert.equal(state.status, 'idle');
  assert.deepEqual(core.PHASES, ['parsing', 'up', 'status', 'logs', 'stop', 'down']);
  for (const phase of core.PHASES) assert.deepEqual(state.steps[phase], { state: 'pending', at: null });
  assert.equal(core.statusText(state), 'Idle: no lifecycle run yet');
  assert.ok(Object.isFrozen(state) && Object.isFrozen(state.steps));
});

test('reduce walks phases in order with timestamps and does not mutate', () => {
  const initial = core.createInitialState();
  let state = core.reduce(initial, { type: 'start', at: AT });
  assert.equal(initial.status, 'idle');
  assert.equal(state.status, 'running');
  assert.equal(core.statusText(state), 'Running: Waiting for runner · 09:05:07');

  state = core.reduce(state, { type: 'phase', phase: 'parsing', at: AT + 1000 });
  state = core.reduce(state, { type: 'phase', phase: 'up', at: AT + 2000, detail: '`web` service **started**' });
  assert.deepEqual(state.steps.parsing, { state: 'done', at: AT + 2000 });
  assert.deepEqual(state.steps.up, { state: 'active', at: AT + 2000 });
  assert.equal(core.statusText(state), 'Running: Start services · 09:05:09');
  assert.equal(state.log.at(-1).text, 'Start services: web service started');
  assert.equal(core.stepText('up', state.steps.up), 'Start services: in progress at 09:05:09');

  state = core.reduce(state, { type: 'success', at: AT + 3000, result: 'ok' });
  assert.equal(state.status, 'succeeded');
  assert.equal(state.steps.up.state, 'done');
  assert.equal(state.steps.status.state, 'pending');
  assert.equal(core.statusText(state), 'Finished · 09:05:10');
  assert.match(state.log.at(-1).text, /^Lifecycle finished\. Output: ok$/);
});

test('reduce marks the active phase failed and records a readable error', () => {
  let state = core.reduce(core.createInitialState(), { type: 'start', at: AT });
  state = core.reduce(state, { type: 'phase', phase: 'status', at: AT + 500 });
  const error = Object.assign(new Error('timed out after `30000` ms'), { code: 'PYTHON_API_TIMEOUT' });
  state = core.reduce(state, { type: 'failure', at: AT + 900, error });
  assert.equal(state.status, 'error');
  assert.equal(state.phase, 'error');
  assert.deepEqual(state.steps.status, { state: 'failed', at: AT + 900 });
  assert.equal(state.error.message, 'timed out after 30000 ms');
  assert.equal(core.statusText(state), 'Error: The run timed out · 09:05:07');
  assert.equal(state.log.at(-1).level, 'error');
});

test('reduce is honest when the runner reports no phases or unknown phases', () => {
  let state = core.reduce(core.createInitialState(), { type: 'start', at: AT });
  state = core.reduce(state, { type: 'phase', phase: 'deploy-to-moon', at: AT });
  assert.equal(state.log.at(-1).level, 'warn');
  assert.equal(state.phasesReported, false);
  state = core.reduce(state, { type: 'success', at: AT });
  assert.equal(state.log.at(-1).text, 'Lifecycle finished. The runner did not report individual phases.');
  for (const phase of core.PHASES) assert.equal(state.steps[phase].state, 'pending');
});

test('reduce ignores stray events and caps the log', () => {
  const idle = core.createInitialState();
  assert.equal(core.reduce(idle, { type: 'success', at: AT }), idle);
  assert.equal(core.reduce(idle, { type: 'phase', phase: 'up', at: AT }), idle);
  assert.equal(core.reduce(idle, { type: 'nope' }), idle);
  let state = core.reduce(idle, { type: 'start', at: AT });
  assert.equal(core.reduce(state, { type: 'start', at: AT }), state);
  for (let index = 0; index < core.MAX_LOG_ENTRIES + 20; index += 1) {
    state = core.reduce(state, { type: 'phase', phase: 'logs', at: AT + index });
  }
  assert.equal(state.log.length, core.MAX_LOG_ENTRIES);
  assert.equal(core.reduce(state, { type: 'clear-log' }).log.length, 0);
});

// ---------- DOM binding with a minimal mock document ----------

function mockElement(id) {
  const listeners = {};
  const attributes = {};
  return {
    id,
    hidden: false,
    disabled: false,
    textContent: '',
    dataset: {},
    children: [],
    scrollTop: 0,
    scrollHeight: 0,
    focused: 0,
    className: '',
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

function loadRenderer(desktop) {
  const elements = new Map();
  const document = {
    activeElement: null,
    getElementById(id) {
      if (!html.includes(`id="${id}"`)) return null;
      if (!elements.has(id)) elements.set(id, mockElement(id));
      return elements.get(id);
    },
    createElement(tag) { return mockElement(tag); },
  };
  const window = { document, gameComposerDesktop: desktop };
  vm.runInNewContext(rendererSource, { window, Date, Object, String, Number, Math, Boolean, Error });
  return elements;
}

test('renderer shows idle state on load and enables run only with a bridge', () => {
  const dom = loadRenderer({ contractStatus: 'UNVERIFIED', runLifecycle: async () => 'ok' });
  assert.equal(dom.get('lifecycle-status').textContent, 'Idle: no lifecycle run yet');
  assert.equal(dom.get('lifecycle-state').textContent, 'IDLE');
  assert.equal(dom.get('run-button').disabled, false);
  assert.equal(dom.get('lifecycle-error').hidden, true);
  assert.equal(dom.get('lifecycle-steps').children.length, 6);
  assert.equal(dom.get('lifecycle-log-empty').hidden, false);

  const missing = loadRenderer(undefined);
  assert.equal(missing.get('run-button').disabled, true);
  assert.equal(missing.get('adapter-message').textContent, 'Desktop bridge unavailable in this window');
});

test('renderer drives a failing run to a readable error state', async () => {
  const dom = loadRenderer({
    contractStatus: 'UNVERIFIED',
    runLifecycle: async ({ onPhase }) => {
      onPhase('parsing');
      throw new Error('Lifecycle runner is not connected to a **verified** SDK contract.');
    },
  });
  await dom.get('run-button').fire('click');
  assert.equal(dom.get('lifecycle').dataset.status, 'error');
  assert.equal(dom.get('lifecycle-state').textContent, 'ERROR');
  assert.equal(dom.get('lifecycle-error').hidden, false);
  assert.equal(dom.get('lifecycle-error-message').textContent, 'Lifecycle runner is not connected to a verified SDK contract.');
  assert.match(dom.get('lifecycle-status').textContent, /^Error: Lifecycle could not run · \d\d:\d\d:\d\d$/);
  assert.equal(dom.get('lifecycle').getAttribute('aria-busy'), 'false');
  assert.equal(dom.get('run-button').focused, 1);
  const failed = dom.get('lifecycle-steps').children.find((item) => item.dataset.phase === 'parsing');
  assert.match(failed.className, /step-failed/);
  assert.ok(dom.get('lifecycle-log').children.length >= 3);
  assert.equal(dom.get('clear-log').disabled, false);
  dom.get('clear-log').fire('click');
  assert.equal(dom.get('lifecycle-log').children.length, 0);
  assert.equal(dom.get('lifecycle-log-empty').hidden, false);
});
