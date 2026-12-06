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
  assert.match(html, /id="worlds-confirm"[^>]*hidden/);
  assert.match(html, /role="alertdialog"[^>]*aria-modal="true"[^>]*aria-labelledby="worlds-confirm-title"/);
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
  assert.match(html, /<img class="brand-badge__word" src="\.\.\/assets\/brand\/logo\/kitty-wordmark\.png" alt="Kitty"/);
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
  assert.match(css, /\.world-list \{[^}]*container-type: inline-size/);
  assert.match(css, /@container worlds \(max-width: 620px\)/);
  assert.match(css, /::selection \{[^}]*background: var\(--selection\)/);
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

test('a refused asset download points to the source, even when Kiri is ready', () => {
  const error = core.describeError(new Error('up failed: could not download asset https://example.test/core.js: Connection refused'));
  assert.equal(error.title, 'Could not download a required asset');
  assert.match(error.next, /source URL.*Retry/);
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
    snes: { console: { platform: 'snes' }, game: { title: 'Kit’s Rooftop Run' }, resources: { cpus: 1, memory: '512MiB' }, outputs: { port: 8088 } },
  },
};
const NES = { name: 'nes-url-homebrew', services: { nes: DUO.services.nes } };
const PATHS = {
  '10-console-duo': '/repo/templates/10-console-duo/gamecomposer.yml',
  '01-nes-url-homebrew': '/repo/templates/01-nes-url-homebrew/gamecomposer.yml',
};
const IDS = { '10-console-duo': 'duo000000000', '01-nes-url-homebrew': 'nes000000000' };
const DUO_PATH = PATHS['10-console-duo'];
const NES_PATH = PATHS['01-nes-url-homebrew'];
const fk = (configPath, instance, service, action) => `${configPath}#${instance}#${service}|${action}`;

function record(id, instance, service, state = 'running', port = 49153) {
  const manifest = Object.keys(IDS).find((key) => IDS[key] === id);
  return {
    container: `gc-${id}${instance === '1' ? '' : `_${instance}`}-${service}`, project: id, instance, service,
    manifest: manifest ? PATHS[manifest] : null, state, running: state === 'running',
    url: state === 'running' ? `http://127.0.0.1:${port}/` : null,
  };
}

// A fake desktop bridge whose Kiri listing is the `kiri` array.
function bridge(overrides = {}) {
  const calls = [];
  const kiri = [];
  const desktop = {
    calls,
    kiri,
    checkRuntime: async () => ({ ok: true, executable: '/repo/.venv/bin/python', source: 'repository .venv', version: '3.12.9' }),
    listTemplates: async () => TEMPLATES,
    openTemplate: async (id) => {
      calls.push(['open', id]);
      return { configPath: PATHS[id], projectId: IDS[id], config: id === '10-console-duo' ? DUO : NES, origin: { kind: 'template', id } };
    },
    openProject: async () => null,
    listSandboxes: async () => { calls.push(['ls']); return kiri.map((item) => ({ ...item })); },
    restoreProject: async (configPath) => {
      calls.push(['restore', configPath]);
      const id = Object.keys(PATHS).find((key) => PATHS[key] === configPath);
      return { configPath, projectId: IDS[id], config: id === '10-console-duo' ? DUO : NES, origin: { kind: 'template', id } };
    },
    closeProject: async (configPath) => { calls.push(['close', configPath]); return true; },
    runLifecycle: async (request) => { calls.push([request.operation, request.services, request.configPath, request.instance ?? (request.newInstance ? 'new' : undefined)]); return { output: '' }; },
    probeSandbox: async () => ({ health: 'responding' }),
    openSandboxUrl: async () => true,
    ...overrides,
  };
  return desktop;
}

async function settle() {
  for (let i = 0; i < 10; i += 1) await flush();
}

async function openTemplate(el, index) {
  await el('nav-project').click();
  await el('template-list').querySelectorAll('.template')[index].click();
  await settle();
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
  assert.deepEqual(desktop.calls.filter(([op]) => op !== 'ls'), [['open', '10-console-duo']]);
  assert.ok(desktop.calls.some(([op]) => op === 'ls'), 'opening reads the instance list from Kiri');
  assert.equal(el('view-sandboxes').hidden, false);
  assert.equal(el('view-project').hidden, true);
  assert.equal(el('project-name').textContent, 'console-duo');
});

test('sandbox list renders one row per service with real status, resources and summary counts', async () => {
  const { el } = loadRenderer(bridge());
  await settle();
  await openTemplate(el, 1);
  const rows = el('sandbox-rows').querySelectorAll('[data-key]');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].dataset.name, 'nes');
  const pills = el('sandbox-rows').querySelectorAll('.pill');
  assert.deepEqual(pills.map((pill) => pill.dataset.status), ['stopped', 'stopped']);
  assert.match(rows[0].textContent, /1 CPU · 256MiB/);
  assert.match(rows[0].textContent, /Not created yet/);
  assert.match(rows[0].textContent, /container :8080/);
  const summary = el('summary').querySelectorAll('.summary-item');
  assert.equal(summary.find((item) => item.dataset.status === 'stopped').textContent, '2Stopped');
  assert.equal(el('detail-title').textContent, 'nes #1');
  assert.equal(el('nav-sandbox-count').textContent, '2');
});

test('several projects stay open together, grouped by project, each instance with its own URL', async () => {
  const desktop = bridge();
  const { el } = loadRenderer(desktop);
  await settle();
  desktop.kiri.push(
    record('nes000000000', '1', 'nes', 'running', 50001),
    record('nes000000000', '2', 'nes', 'running', 50002),
    record('duo000000000', '1', 'nes', 'running', 50003),
    record('duo000000000', '1', 'snes', 'running', 50004),
  );
  await openTemplate(el, 1);
  await openTemplate(el, 0);
  const projects = el('sandbox-rows').querySelectorAll('[data-project]');
  assert.deepEqual(projects.map((row) => row.dataset.project), [DUO_PATH, NES_PATH]);
  const groups = el('sandbox-rows').querySelectorAll('[data-group]');
  assert.equal(groups.length, 3);
  const links = ['50001', '50002', '50003', '50004'].map((port) => el('sandbox-rows').querySelectorAll('.link').find((link) => link.textContent.includes(port)));
  assert.ok(links.every(Boolean), 'every instance shows its own player URL');
  assert.equal(el('project-name').textContent, '2 projects');
  assert.equal(el('nav-sandbox-count').textContent, '4');
  const templates = el('template-list').querySelectorAll('.template');
  assert.ok(templates.every((button) => button.getAttribute('aria-current') === 'true'), 'both templates are marked open');
});

test('New instance asks for a fresh instance of that project only', async () => {
  const desktop = bridge();
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 0);
  await el('sandbox-rows').querySelector(`[data-focus-key="${NES_PATH}|new"]`).click();
  await settle();
  assert.equal(JSON.stringify(desktop.calls.filter(([op]) => op === 'up')), JSON.stringify([['up', [], NES_PATH, 'new']]));
});

test('row and instance actions carry their project and instance, so Down on #2 never touches #1', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('nes000000000', '1', 'nes', 'running', 50001), record('nes000000000', '2', 'nes', 'running', 50002));
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 0);
  await el('sandbox-rows').querySelector(`[data-focus-key="${fk(NES_PATH, '2', 'nes', 'down')}"]`).click();
  await settle();
  assert.equal(desktop.calls.filter(([op]) => op === 'down').length, 0, 'Down waits for confirmation');
  assert.match(el('worlds-confirm-body').textContent, /removes the containers of nes #2 in nes-url-homebrew/);
  await el('worlds-confirm-ok').click();
  await settle();
  await el('sandbox-rows').querySelector(`[data-focus-key="${NES_PATH}#1|group-stop"]`).click();
  await settle();
  await el('worlds-confirm-ok').click();
  await settle();
  const actions = desktop.calls.filter(([op]) => op === 'down' || op === 'stop');
  assert.equal(JSON.stringify(actions), JSON.stringify([['down', ['nes'], NES_PATH, '2'], ['stop', [], NES_PATH, '1']]));
});

test('toolbar Up all sends one request per instance of every open project', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('nes000000000', '1', 'nes'), record('nes000000000', '2', 'nes'));
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 1);
  await openTemplate(el, 0);
  await el('up-all').click();
  await settle();
  const ups = desktop.calls.filter(([op]) => op === 'up').map(([, , path, instance]) => `${path === NES_PATH ? 'nes' : 'duo'}#${instance}`);
  assert.deepEqual(ups.sort(), ['duo#1', 'nes#1', 'nes#2']);
  assert.match(el('sandbox-notice').textContent, /^Up finished for 3 instances at \d\d:\d\d:\d\d\.$/);
  assert.equal(el('sandboxes-sub').textContent, '2 projects · 2 instances');
});

test('after a restart the app reopens every project that still has sandboxes in Kiri', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('nes000000000', '1', 'nes'), record('nes000000000', '2', 'nes'), record('fff000000000', '1', 'nes'));
  const { el } = loadRenderer(desktop);
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'restore'), [['restore', NES_PATH]]);
  await el('nav-sandboxes').click();
  assert.equal(el('sandbox-layout').hidden, false);
  assert.equal(el('sandbox-rows').querySelectorAll('[data-group]').length, 2);
  assert.equal(el('sandbox-others').hidden, false, 'a sandbox from an unknown project is listed read-only');
  assert.match(el('sandbox-others-list').textContent, /gc-fff000000000-nes/);
  assert.equal(el('sandbox-others-list').querySelectorAll('BUTTON').length, 0, 'no actions on sandboxes this app does not own');
});

test('a missing manifest stays listed with recovery instructions while valid projects reopen', async () => {
  const desktop = bridge();
  const stale = { ...record('duo000000000', '1', 'nes'), manifestMissing: true };
  desktop.kiri.push(stale, record('nes000000000', '1', 'nes'));
  const { el } = loadRenderer(desktop);
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'restore'), [['restore', NES_PATH]]);
  assert.equal(el('project-error').hidden, true);

  await el('nav-sandboxes').click();
  const other = el('sandbox-others-list');
  assert.match(other.textContent, /gc-duo000000000-nes/);
  assert.ok(other.textContent.includes(DUO_PATH));
  assert.match(other.textContent, /Manifest missing/);
  assert.equal(other.querySelectorAll('BUTTON').length, 0);
  assert.equal(el('missing-manifest-help').hidden, false);

  delete stale.manifestMissing;
  await el('refresh-status').click();
  await settle();
  assert.equal(el('missing-manifest-help').hidden, true);
  assert.equal(other.querySelectorAll('BUTTON').length, 1);
  await other.querySelector('BUTTON').click();
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'restore'), [['restore', NES_PATH], ['restore', DUO_PATH]]);
  assert.equal(el('sandbox-others').hidden, true);
  assert.ok(desktop.calls.every(([op]) => op === 'ls' || op === 'restore'));
});

test('a manifest removed after listing shows a dismissible recovery and refreshes the stale row', async () => {
  const stale = record('duo000000000', '1', 'nes', 'exited');
  const desktop = bridge({
    restoreProject: async () => {
      if (stale.manifestMissing) throw new Error('[PROJECT_MANIFEST_MISSING] The manifest no longer exists');
      throw new Error('Invalid YAML manifest');
    },
  });
  desktop.kiri.push(stale);
  const { el } = loadRenderer(desktop);
  await settle();
  await el('nav-sandboxes').click();
  stale.manifestMissing = true;
  await el('sandbox-others-list').querySelector('BUTTON').click();
  await settle();
  assert.equal(el('view-project').hidden, false);
  assert.equal(el('project-error').hidden, false);
  assert.equal(el('project-error-title').textContent, 'Project manifest missing');
  assert.match(el('project-error-next').textContent, /Open file in Studio/);
  assert.equal(el('project-error-recovery').hidden, false);
  assert.equal(el('sandbox-others-list').querySelectorAll('BUTTON').length, 0);
  await el('dismiss-project-error').click();
  assert.equal(el('project-error').hidden, true);
});

test('a project opened during Kiri restore is not overwritten by the older restore snapshot', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('nes000000000', '1', 'nes'));
  const restoreStarted = new Promise((resolve) => { desktop.onRestoreStarted = resolve; });
  let finishRestore;
  const restoreGate = new Promise((resolve) => { finishRestore = resolve; });
  const restore = desktop.restoreProject;
  desktop.restoreProject = async (configPath) => {
    desktop.onRestoreStarted();
    await restoreGate;
    return restore(configPath);
  };

  const { el } = loadRenderer(desktop);
  await restoreStarted;
  await openTemplate(el, 1);
  finishRestore();
  await settle();

  assert.equal(el('project-name').textContent, '2 projects');
  assert.deepEqual([...el('sandbox-rows').querySelectorAll('[data-project]')].map((item) => item.dataset.project), [DUO_PATH, NES_PATH]);
});

test('a project closed during Kiri restore is not resurrected by the older restore snapshot', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('nes000000000', '1', 'nes'));
  const restoreStarted = new Promise((resolve) => { desktop.onRestoreStarted = resolve; });
  let finishRestore;
  const restoreGate = new Promise((resolve) => { finishRestore = resolve; });
  const restore = desktop.restoreProject;
  desktop.restoreProject = async (configPath) => {
    desktop.onRestoreStarted();
    await restoreGate;
    return restore(configPath);
  };

  const { el } = loadRenderer(desktop);
  await restoreStarted;
  await openTemplate(el, 1);
  await el('sandbox-rows').querySelector(`[data-focus-key="${DUO_PATH}|close"]`).click();
  await el('worlds-confirm-ok').click();
  await settle();
  finishRestore();
  await settle();

  assert.equal(el('sandbox-rows').querySelectorAll('[data-project]').length, 1);
  assert.deepEqual([...el('sandbox-rows').querySelectorAll('[data-project]')].map((item) => item.dataset.project), [NES_PATH]);
});

test('Close hides a project here without stopping its sandboxes', async () => {
  const desktop = bridge();
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 0);
  await el('sandbox-rows').querySelector(`[data-focus-key="${NES_PATH}|close"]`).click();
  await settle();
  assert.equal(el('worlds-confirm').hidden, false);
  assert.match(el('worlds-confirm-body').textContent, /keep running in Kiri/);
  await el('worlds-confirm-ok').click();
  await settle();
  assert.deepEqual(desktop.calls.filter(([op]) => op === 'close'), [['close', NES_PATH]]);
  assert.equal(desktop.calls.filter(([op]) => ['stop', 'down'].includes(op)).length, 0);
  assert.equal(el('sandbox-empty').hidden, false);
  assert.match(el('sandbox-notice').textContent, /keep running in Kiri/);
});

test('a failed row Up shows the Kiri error, marks only that row as error, and Up stays usable', async () => {
  const desktop = bridge({
    runLifecycle: async (request) => {
      if (request.operation === 'up') throw new Error(`Error invoking remote method 'lifecycle:run': Error: [PYTHON_API_OPERATION_FAILED] up failed: RuntimeError_: Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.`);
      return { output: '' };
    },
  });
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 1);
  await el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'nes', 'up')}"]`).click();
  await settle();
  assert.equal(el('sandbox-error').hidden, false);
  assert.equal(el('sandbox-error-title').textContent, 'Up: Kiri is not available');
  assert.match(el('sandbox-error-next').textContent, /Install and start Kiri/);
  const pills = el('sandbox-rows').querySelectorAll('.pill').map((pill) => pill.dataset.status);
  assert.deepEqual(pills, ['error', 'stopped']);
  assert.equal(el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'nes', 'up')}"]`).disabled, false);
  assert.match(el('sandbox-notice').textContent, /Up failed for nes in console-duo #1 at \d\d:\d\d:\d\d\./);
});

test('running status with a URL shows the link and probes health', async () => {
  const desktop = bridge();
  desktop.kiri.push(record('duo000000000', '1', 'nes', 'running', 49153), record('duo000000000', '1', 'snes', 'exited'));
  const { el } = loadRenderer(desktop);
  await settle();
  await el('nav-sandboxes').click();
  const link = el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'nes', 'url')}"]`);
  assert.equal(link.textContent, '127.0.0.1:49153/');
  const rows = el('sandbox-rows').querySelectorAll('[data-key]');
  assert.match(rows[0].textContent, /responding/);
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
  assert.equal(el('up-all').disabled, true);
  assert.equal(el('refresh-status').disabled, false, 'Refresh status still reads Kiri with no project open');
  assert.equal(el('nav-sandboxes').getAttribute('aria-current'), 'page');
});

test('a pending row action turns into Cancel, which cancels that exact request', async () => {
  let release;
  const cancelled = [];
  const desktop = bridge({
    runLifecycle: (request) => (request.operation === 'up'
      ? new Promise((resolve, reject) => { release = reject; })
      : Promise.resolve({ output: '' })),
    cancelLifecycle: async (request) => { cancelled.push(request); release(new Error('[PYTHON_API_ABORTED] up cancelled by the user. Press Refresh status to see the current state.')); return true; },
  });
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 1);
  el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'nes', 'up')}"]`).click();
  await settle();
  const cancel = el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'nes', 'up')}"]`);
  assert.equal(cancel.textContent, 'Cancel');
  assert.equal(cancel.disabled, false);
  const nesBusy = el('sandbox-rows').querySelectorAll('[data-key]').find((row) => row.dataset.key === `${DUO_PATH}#1#nes`);
  assert.equal(nesBusy.getAttribute('aria-busy'), 'true');
  assert.equal(nesBusy.querySelectorAll('BUTTON').filter((item) => item.dataset.focusKey && item.dataset.focusKey.endsWith('|logs')).length, 0, 'no other action while up runs');
  assert.match(nesBusy.textContent, /Starting…/);
  assert.equal(el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'snes', 'up')}"]`).disabled, false, 'other rows stay usable');
  await cancel.click();
  await settle();
  assert.equal(JSON.stringify(cancelled), JSON.stringify([{ operation: 'up', configPath: DUO_PATH, services: ['nes'], instance: '1' }]));
  assert.equal(el('sandbox-error-title').textContent, 'Up: Cancelled');
  const pills = el('sandbox-rows').querySelectorAll('.pill').map((pill) => pill.dataset.status);
  assert.deepEqual(pills, ['stopped', 'stopped'], 'a cancelled up never claims running or error; Kiri is re-read');
  const nesRow = el('sandbox-rows').querySelectorAll('[data-key]').find((row) => row.dataset.key === `${DUO_PATH}#1#nes`);
  assert.match(nesRow.textContent, /Cancelled/);
});

test('Retry re-runs the failed action for the same sandbox and instance', async () => {
  const calls = [];
  let fail = true;
  const desktop = bridge({
    runLifecycle: async (request) => {
      calls.push([request.operation, request.services.join(), request.instance]);
      if (request.operation === 'stop' && fail) { fail = false; throw new Error('stop failed: Kiri command timed out: stop --time'); }
      return { output: '' };
    },
  });
  desktop.kiri.push(record('duo000000000', '1', 'snes', 'running', 50004));
  const { el } = loadRenderer(desktop);
  await settle();
  await openTemplate(el, 1);
  await el('sandbox-rows').querySelector(`[data-focus-key="${fk(DUO_PATH, '1', 'snes', 'stop')}"]`).click();
  await settle();
  await el('worlds-confirm-ok').click();
  await settle();
  assert.equal(el('sandbox-error').hidden, false);
  assert.equal(el('sandbox-error-title').textContent, 'Stop: Kiri is not responding');
  await el('retry-action').click();
  await settle();
  assert.deepEqual(calls.filter(([op]) => op === 'stop'), [['stop', 'snes', '1'], ['stop', 'snes', '1']]);
  assert.equal(el('sandbox-error').hidden, true);
});
