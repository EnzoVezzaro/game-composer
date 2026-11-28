const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const core = require('../src/ui-core.js');
const { loadRenderer, flush } = require('./helpers/mock-dom.cjs');

const SRC = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
const rendererSource = fs.readFileSync(path.join(SRC, 'renderer.js'), 'utf8');
const AT = new Date(2026, 10, 28, 9, 5, 7).getTime();

// ---------- Static markup and style checks ----------

test('every button has a type and an accessible name', () => {
  const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
  assert.ok(buttons.length >= 10);
  for (const [, attrs, inner] of buttons) {
    assert.match(attrs, /type="button"/, `button missing type: ${attrs}`);
    const visibleText = inner.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();
    assert.ok(/aria-label="[^"]+"/.test(attrs) || visibleText.length > 0, `button has no accessible name: ${attrs}`);
  }
});

test('markup has landmarks, skip link, live regions and alerts', () => {
  assert.match(html, /<a class="skip-link" href="#main-content">/);
  assert.match(html, /<main[^>]*id="main-content"/);
  assert.match(html, /<nav[^>]*aria-label="Main"/);
  assert.match(html, /id="sandbox-notice"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="project-status"[^>]*role="status"/);
  for (const id of ['runtime-banner', 'project-error', 'sandbox-error']) {
    assert.match(html, new RegExp(`id="${id}"[^>]*role="alert"[^>]*hidden`));
  }
  assert.match(html, /id="detail-log"[^>]*role="log"[^>]*aria-live="off"/);
  assert.match(html, /<th scope="col">Status<\/th>/);
});

test('every id the renderer looks up exists exactly once in the markup', () => {
  const ids = [...rendererSource.matchAll(/el\('([a-z-]+)'\)/g)].map((match) => match[1]);
  assert.ok(ids.length >= 40);
  for (const id of ids) {
    const count = html.split(`id="${id}"`).length - 1;
    assert.equal(count, 1, `id "${id}" appears ${count} times`);
  }
});

test('brand mark is wired into the header and the favicon', () => {
  assert.match(html, /<img class="rail-mark" src="\.\.\/assets\/brand\/mark-dark\.svg" alt="Game Composer"/);
  assert.match(html, /rel="icon" href="\.\.\/assets\/brand\/png\/icon-32\.png"/);
  for (const file of ['mark-light.svg', 'mark-dark.svg', 'lockup-light.svg', 'lockup-dark.svg', 'png/icon-16.png', 'png/icon-1024.png']) {
    assert.ok(fs.existsSync(path.join(SRC, '..', 'assets', 'brand', file)), file);
  }
});

test('markup has no inline scripts or handlers and keeps the CSP; renderer never writes HTML', () => {
  assert.doesNotMatch(html, /<script>(?!<\/script>)/);
  assert.doesNotMatch(html, /\son[a-z]+="/i);
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(rendererSource, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('styles: visible focus, responsive card layout at narrow widths, reduced motion', () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid/);
  assert.match(css, /\.skip-link:focus\s*\{[^}]*top:/);
  assert.doesNotMatch(css, /(^|\n)body\s*\{[^}]*min-width/);
  assert.match(css, /@media \(max-width: 860px\)[\s\S]*?\.sandbox-table thead \{ display: none; \}/);
  assert.match(css, /td\[data-label\]::before\s*\{[^}]*content: attr\(data-label\)/);
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*?\.rail \{[^}]*flex-direction: row/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const status of ['unknown', 'starting', 'running', 'stopped', 'error']) {
    assert.match(css, new RegExp(`\\[data-status="${status}"\\] \\{ --status-color`));
  }
});

// ---------- ui-core ----------

test('formatTime and cleanMessage', () => {
  assert.equal(core.formatTime(AT), '09:05:07');
  assert.equal(core.formatTime(null), '--:--:--');
  assert.equal(core.cleanMessage('## Failure\n**Config** at `/tmp/x.yml`'), 'Failure Config at /tmp/x.yml');
  assert.equal(core.cleanMessage(`Error invoking remote method 'lifecycle:run': Error: [X_Y] up failed`), '[X_Y] up failed');
  assert.equal(core.cleanMessage('snake_case_name stays'), 'snake_case_name stays');
  assert.equal(core.cleanMessage('x'.repeat(2000)).length, 600);
});

test('describeError turns the Kiri-missing runtime error into a title and next step', () => {
  const ipc = `Error invoking remote method 'lifecycle:run': Error: [PYTHON_API_OPERATION_FAILED] up failed: Python API operation "up" exited with code 1: RuntimeError_: Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.`;
  const described = core.describeError(new Error(ipc));
  assert.equal(described.title, 'Kiri is not available');
  assert.match(described.next, /Refresh status/);
  assert.equal(described.code, 'PYTHON_API_OPERATION_FAILED');
  assert.equal(described.message, 'up failed: Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.');
});

test('describeError hints: missing container, missing deps, unknown code fallback', () => {
  assert.equal(core.describeError(new Error('logs failed: Error response from daemon: No such container: gc-1-nes')).title, 'This sandbox has no container yet');
  assert.equal(core.describeError(new Error('ManifestError: jsonschema is required to validate manifests')).title, 'Python packages are missing');
  const coded = core.describeError(Object.assign(new Error('boom'), { code: 'PYTHON_API_TIMEOUT' }));
  assert.equal(coded.title, 'The action timed out');
  assert.deepEqual({ ...core.describeError(undefined) }, {
    title: 'The action could not run', message: 'No error detail was reported.', next: 'Read the detail below, fix the cause, then try again.', code: null, cancelled: false,
  });
});

// ---------- Renderer (mock DOM) ----------

const TEMPLATES = [
  { id: '01-nes-url-homebrew', number: '01', title: 'NES URL Homebrew', description: 'NES from URL', platforms: ['NES'] },
  { id: '10-console-duo', number: '10', title: 'Console Duo', description: 'Two sandboxes', platforms: ['NES', 'SNES'] },
];
const DUO = {
  name: 'console-duo',
  services: {
    nes: { console: { platform: 'nes' }, game: { title: 'Table Tennis' }, resources: { cpus: 1, memory: '256MiB' }, outputs: { port: 8080 } },
    snes: { console: { platform: 'snes' }, game: { title: 'Pocket Bugs' }, resources: { cpus: 1, memory: '512MiB' }, outputs: { port: 8088 } },
  },
};

function bridge(overrides = {}) {
  const calls = [];
  return {
    calls,
    checkRuntime: async () => ({ ok: true, executable: '/repo/.venv/bin/python', source: 'repository .venv', version: '3.12.9' }),
    listTemplates: async () => TEMPLATES,
    openTemplate: async (id) => { calls.push(['open', id]); return { configPath: '/repo/templates/10-console-duo/gamecomposer.yml', config: DUO, origin: { kind: 'template', id } }; },
    openProject: async () => null,
    runLifecycle: async (request) => { calls.push([request.operation, request.services]); return { output: 'nes: absent\nsnes: absent' }; },
    probeSandbox: async () => ({ health: 'responding' }),
    openSandboxUrl: async () => true,
    ...overrides,
  };
}

async function settle() {
  for (let i = 0; i < 6; i += 1) await flush();
}

test('template list renders every template with title and description, and opens the chosen one', async () => {
  const desktop = bridge();
  const { el } = loadRenderer(desktop);
  await settle();
  const buttons = el('template-list').querySelectorAll('.template');
  assert.equal(buttons.length, 2);
  assert.match(buttons[1].textContent, /Console Duo/);
  assert.match(buttons[1].textContent, /Two sandboxes/);
  assert.equal(el('runtime-chip').dataset.state, 'ok');
  assert.equal(el('runtime-chip-text').textContent, 'Python 3.12.9 · repository .venv');
  await buttons[1].click();
  await settle();
  assert.equal(JSON.stringify(desktop.calls.slice(0, 2)), JSON.stringify([['open', '10-console-duo'], ['status', []]]));
  assert.equal(el('view-sandboxes').hidden, false);
  assert.equal(el('view-project').hidden, true);
  assert.equal(el('project-name').textContent, 'console-duo');
});

test('sandbox list renders one row per service with real status, resources and summary counts', async () => {
  const { el } = loadRenderer(bridge());
  await settle();
  await el('template-list').querySelectorAll('.template')[1].click();
  await settle();
  const rows = el('sandbox-rows').querySelectorAll('TR');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].dataset.name, 'nes');
  const pills = el('sandbox-rows').querySelectorAll('.pill');
  assert.deepEqual(pills.map((pill) => pill.dataset.status), ['stopped', 'stopped']);
  assert.match(rows[0].textContent, /1 CPU · 256MiB/);
  assert.match(rows[0].textContent, /Not created yet/);
  const summary = el('summary').querySelectorAll('.summary-item');
  const stopped = summary.find((item) => item.dataset.status === 'stopped');
  assert.equal(stopped.textContent, '2Stopped');
  assert.equal(el('detail-title').textContent, 'nes');
  assert.equal(el('nav-sandbox-count').textContent, '2');
});

test('a failed row Up shows the Kiri error, marks only that row as error, and Up stays usable', async () => {
  const desktop = bridge({
    runLifecycle: async (request) => {
      if (request.operation === 'up') throw new Error(`Error invoking remote method 'lifecycle:run': Error: [PYTHON_API_OPERATION_FAILED] up failed: RuntimeError_: Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.`);
      return { output: 'nes: absent\nsnes: absent' };
    },
  });
  const { el } = loadRenderer(desktop);
  await settle();
  await el('template-list').querySelectorAll('.template')[1].click();
  await settle();
  const up = el('sandbox-rows').querySelector('[data-focus-key="nes:up"]');
  await up.click();
  await settle();
  assert.equal(el('sandbox-error').hidden, false);
  assert.equal(el('sandbox-error-title').textContent, 'Up: Kiri is not available');
  assert.match(el('sandbox-error-next').textContent, /Install and start Kiri/);
  const pills = el('sandbox-rows').querySelectorAll('.pill').map((pill) => pill.dataset.status);
  assert.deepEqual(pills, ['error', 'stopped']);
  assert.equal(el('sandbox-rows').querySelector('[data-focus-key="nes:up"]').disabled, false);
  assert.match(el('sandbox-notice').textContent, /^Up failed for nes at \d\d:\d\d:\d\d\.$/);
});

test('running status with a URL shows the link and probes health', async () => {
  const desktop = bridge({ runLifecycle: async () => ({ output: 'nes: running http://127.0.0.1:49153/\nsnes: exited' }) });
  const { el } = loadRenderer(desktop);
  await settle();
  await el('template-list').querySelectorAll('.template')[1].click();
  await settle();
  const link = el('sandbox-rows').querySelector('[data-focus-key="nes:url"]');
  assert.equal(link.textContent, '127.0.0.1:49153/');
  assert.match(el('sandbox-rows').querySelectorAll('TR')[0].textContent, /responding/);
  assert.equal(el('log-note').textContent, 'Following logs every 4 s while running.');
});

test('missing Python deps show one banner with the exact command and block opening projects', async () => {
  const command = 'cd "/repo" && uv venv && uv pip install -e .';
  const { el } = loadRenderer(bridge({
    checkRuntime: async () => ({ ok: false, reason: 'missing-deps', executable: 'python3', missing: ['jsonschema'], command, message: 'x' }),
  }));
  await settle();
  assert.equal(el('runtime-banner').hidden, false);
  assert.equal(el('runtime-banner-title').textContent, 'Python packages are missing');
  assert.equal(el('runtime-banner-message').textContent, 'python3 cannot import jsonschema. Run this command once in a terminal, then press Check again.');
  assert.equal(el('runtime-command').textContent, command);
  assert.equal(el('runtime-chip').dataset.state, 'error');
  assert.equal(el('open-file').disabled, true);
  assert.ok(el('template-list').querySelectorAll('.template').every((button) => button.disabled));
  assert.equal(el('project-error').hidden, true);
});

test('without the desktop bridge the window says so and disables opening', () => {
  const { el } = loadRenderer(undefined);
  assert.match(el('project-status').textContent, /desktop bridge did not load/);
  assert.equal(el('open-file').disabled, true);
});

test('sandboxes view without a project shows the empty state', async () => {
  const { el } = loadRenderer(bridge());
  await settle();
  await el('nav-sandboxes').click();
  assert.equal(el('view-sandboxes').hidden, false);
  assert.equal(el('sandbox-empty').hidden, false);
  assert.equal(el('sandbox-layout').hidden, true);
  assert.equal(el('refresh-status').disabled, true);
  assert.equal(el('nav-sandboxes').getAttribute('aria-current'), 'page');
});

test('a pending row action turns into Cancel, which cancels that exact request', async () => {
  let release;
  const cancelled = [];
  const desktop = bridge({
    runLifecycle: (request) => (request.operation === 'up'
      ? new Promise((resolve, reject) => { release = reject; })
      : Promise.resolve({ output: 'nes: absent\nsnes: absent' })),
    cancelLifecycle: async (request) => { cancelled.push(request); release(new Error('[PYTHON_API_ABORTED] up cancelled by the user. Press Refresh status to see the current state.')); return true; },
  });
  const { el } = loadRenderer(desktop);
  await settle();
  await el('template-list').querySelectorAll('.template')[1].click();
  await settle();
  el('sandbox-rows').querySelector('[data-focus-key="nes:up"]').click();
  await settle();
  const cancel = el('sandbox-rows').querySelector('[data-focus-key="nes:up"]');
  assert.equal(cancel.textContent, 'Cancel');
  assert.equal(cancel.disabled, false);
  assert.equal(el('sandbox-rows').querySelector('[data-focus-key="nes:stop"]').disabled, true);
  await cancel.click();
  await settle();
  assert.equal(JSON.stringify(cancelled), JSON.stringify([{ operation: 'up', services: ['nes'] }]));
  assert.equal(el('sandbox-error-title').textContent, 'Up: Cancelled');
  const pills = el('sandbox-rows').querySelectorAll('.pill').map((pill) => pill.dataset.status);
  assert.deepEqual(pills, ['unknown', 'stopped'], 'a cancelled up never claims running or error');
});

test('Retry re-runs the failed action for the same sandboxes', async () => {
  const calls = [];
  let fail = true;
  const desktop = bridge({
    runLifecycle: async (request) => {
      calls.push([request.operation, request.services.join()]);
      if (request.operation === 'stop' && fail) { fail = false; throw new Error('stop failed: Kiri command timed out: stop --time'); }
      return { output: 'nes: absent\nsnes: absent' };
    },
  });
  const { el } = loadRenderer(desktop);
  await settle();
  await el('template-list').querySelectorAll('.template')[1].click();
  await settle();
  await el('sandbox-rows').querySelector('[data-focus-key="snes:stop"]').click();
  await settle();
  assert.equal(el('sandbox-error').hidden, false);
  assert.equal(el('sandbox-error-title').textContent, 'Stop: Kiri is not responding');
  await el('retry-action').click();
  await settle();
  assert.deepEqual(calls.filter(([op]) => op === 'stop'), [['stop', 'snes'], ['stop', 'snes']]);
  assert.equal(el('sandbox-error').hidden, true);
});
