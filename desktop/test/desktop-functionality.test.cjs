const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createDesktopHandlers, LIFECYCLE_OPERATIONS } = require('../src/main.cjs');

function harness({ invoke = async ({ operation }) => operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : `${operation}: ready`, openPath = '/tmp/project/gamecomposer.yml', ...options } = {}) {
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [openPath] }) };
  const pythonLocator = async () => ({ ok: true, executable: '/fake/python', source: 'test', version: '3.12.0' });
  const desktop = createDesktopHandlers({ ipcMain, dialog, repositoryRoot: path.resolve(__dirname, '../..'), transportFactory: () => ({ invoke }), pythonLocator, ...options });
  return { handlers, desktop, event: { sender: { once() {} } } };
}

test('all supported lifecycle operations reach the Python API bridge and return typed results', async () => {
  const calls = [];
  const { handlers, event } = harness({ invoke: async (request) => { calls.push(request); return request.operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : `${request.operation}: done\nsecond`; } });
  await handlers.get('project:open')();
  assert.deepEqual([...LIFECYCLE_OPERATIONS], ['up', 'status', 'logs', 'stop', 'down']);
  for (const operation of LIFECYCLE_OPERATIONS) {
    const result = await handlers.get('lifecycle:run')(event, operation);
    assert.deepEqual(result, { operation, ok: true, output: `${operation}: done\nsecond`, lines: [`${operation}: done`, 'second'], configPath: '/tmp/project/gamecomposer.yml', instance: '1' });
  }
  assert.deepEqual(calls.map(({ operation }) => operation), ['config', 'up', 'status', 'logs', 'stop', 'down']);
  assert.equal(calls[1].configPath, '/tmp/project/gamecomposer.yml');
});

test('lifecycle validation and missing project return actionable errors', async () => {
  const { handlers, event } = harness();
  await assert.rejects(handlers.get('lifecycle:run')(event, 'restart'), /Choose up, status, logs, stop, or down/);
  await assert.rejects(handlers.get('lifecycle:run')(event, 'up'), /Open a valid gamecomposer.yml/);
});

test('bridge errors are surfaced with recovery guidance and operation detail', async () => {
  const { handlers, event } = harness({ invoke: async ({ operation }) => { if (operation === 'config') return JSON.stringify({ name: 'fixture', services: {} }); throw new Error('connection refused'); } });
  await handlers.get('project:open')();
  await assert.rejects(handlers.get('lifecycle:run')(event, 'status'), /status failed: .*connection refused/);
});

test('invalid manifest is reported as an actionable project error', async () => {
  const { handlers } = harness({ invoke: async () => { throw new Error('Invalid YAML manifest: expected mapping'); } });
  await assert.rejects(handlers.get('project:open')(), /manifest is invalid.*Correct the reported manifest issue/);
});

test('a successful create reply registers the written manifest before its first Up', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-create-reply-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const manifestPath = path.join(directory, 'gamecomposer.yml');
  const executable = path.join(directory, 'python');
  const reply = path.join(directory, 'reply.json');
  fs.writeFileSync(executable, '#!/bin/sh\ncat "$(dirname "$0")/reply.json"\n', { mode: 0o700 });
  const handlers = new Map();
  createDesktopHandlers({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
    dialog: {},
    repositoryRoot: path.resolve(__dirname, '../..'),
    pythonLocator: async () => ({ ok: true, executable }),
    transportFactory: () => ({ invoke: async ({ operation }) => (
      operation === 'config' ? JSON.stringify({ name: 'created', services: { nes: {} } }) : 'started'
    ) }),
  });
  const call = () => handlers.get('registry:request')({}, { operation: 'sandbox.createFromTemplateSource', payload: { start: false } });
  const failure = { ok: false, error: { message: 'invalid template' } };
  fs.writeFileSync(reply, JSON.stringify(failure));
  assert.deepEqual(await call(), failure);

  fs.writeFileSync(reply, JSON.stringify({ ok: true, data: { id: 'created', manifestPath } }));
  const created = await call();
  assert.equal(created.data.configPath, manifestPath);
  assert.equal(created.data.config.name, 'created');
  const result = await handlers.get('lifecycle:run')({}, { operation: 'up', configPath: manifestPath, services: ['nes'] });
  assert.equal(result.output, 'started');
});

test('active operations are aborted when desktop lifecycle cleanup runs', async () => {
  let signal;
  let release;
  const { handlers, desktop, event } = harness({ invoke: (request) => request.operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : (signal = request.signal, new Promise((resolve) => { release = resolve; })) });
  await handlers.get('project:open')();
  const pending = handlers.get('lifecycle:run')(event, 'up');
  await new Promise((resolve) => setImmediate(resolve));
  desktop.abortAll();
  assert.equal(signal.aborted, true);
  release('late result');
  await assert.rejects(pending, /desktop window closed/i);
});

test('templates are listed and opened by id only, and per-sandbox actions pass service names', async () => {
  const calls = [];
  const { handlers, event } = harness({ invoke: async (request) => { calls.push(request); return request.operation === 'config' ? JSON.stringify({ name: 'duo', services: { nes: {}, snes: {} } }) : 'nes: absent'; } });
  const templates = await handlers.get('templates:list')();
  assert.equal(templates.length, 10);
  assert.ok(templates.every((t) => !('configPath' in t)), 'renderer never receives filesystem paths for templates');
  const project = await handlers.get('project:openTemplate')(event, '10-console-duo');
  assert.match(project.configPath, /templates\/10-console-duo\/gamecomposer\.yml$/);
  assert.equal(project.origin.id, '10-console-duo');
  await assert.rejects(handlers.get('project:openTemplate')(event, '../../secrets'), /Choose a template from the list/);
  await handlers.get('lifecycle:run')(event, { operation: 'stop', services: ['snes'] });
  assert.deepEqual(calls.at(-1).services, ['snes']);
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'up', services: ['ghost'] }), /Unknown sandbox: ghost/);
});

test('packaged Mac templates use a persistent writable copy for lifecycle and restore', { skip: process.platform !== 'darwin' }, async (t) => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-template-'));
  t.after(() => fs.rmSync(userDataPath, { recursive: true, force: true }));
  const id = '02-nes-local-homebrew';
  const source = path.resolve(__dirname, '../../templates', id, 'gamecomposer.yml');
  const copy = path.join(userDataPath, 'templates', id, 'gamecomposer.yml');
  const calls = [];
  const { handlers, event } = harness({
    userDataPath, appInfo: { packaged: true }, openPath: source,
    invoke: async (request) => {
      calls.push(request);
      if (request.operation === 'config') return JSON.stringify({ name: 'fixture', services: { nes: {} } });
      if (request.operation === 'ls') return JSON.stringify([{ manifest: copy, service: 'nes' }]);
      return 'started';
    },
  });
  const open = () => handlers.get('project:openTemplate')(event, id);
  const [first, second] = await Promise.all([open(), open()]);
  assert.equal(first.configPath, copy);
  assert.equal(second.projectId, first.projectId);
  assert.deepEqual(fs.readFileSync(copy), fs.readFileSync(source));
  const asset = 'assets/void-lancer-v1.0.0.nes';
  assert.deepEqual(fs.readFileSync(path.join(path.dirname(copy), asset)), fs.readFileSync(path.join(path.dirname(source), asset)));
  const saves = path.join(path.dirname(copy), 'data', 'saves');
  fs.mkdirSync(saves, { recursive: true });
  fs.writeFileSync(path.join(saves, 'test-save'), 'saved');
  await open();
  assert.equal(fs.readFileSync(path.join(saves, 'test-save'), 'utf8'), 'saved');
  await handlers.get('lifecycle:run')(event, { operation: 'up', configPath: copy });
  assert.equal(calls.at(-1).projectDirectory, path.dirname(copy));
  await handlers.get('sandboxes:list')();
  assert.deepEqual((await handlers.get('project:restore')(event, copy)).origin, first.origin);
  await handlers.get('project:open')();
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'up', configPath: source }), /inside Kitty\.app/);
  assert.equal(calls.at(-1).operation, 'config');
});

test('a missing-deps interpreter blocks opening with the install message and code', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  const pythonLocator = async () => ({ ok: false, reason: 'missing-deps', message: 'Python at python3 is missing jsonschema. Run this once, then press Check again: cd "/r" && uv venv && uv pip install -e .' });
  createDesktopHandlers({ ipcMain, dialog: {}, repositoryRoot: path.resolve(__dirname, '../..'), pythonLocator, transportFactory: () => { throw new Error('must not spawn'); } });
  const runtime = await handlers.get('runtime:check')();
  assert.equal(runtime.reason, 'missing-deps');
  await assert.rejects(handlers.get('project:openTemplate')({}, '01-nes-url-homebrew'), /^Error: \[PYTHON_API_MODULE_UNAVAILABLE\] Opening template failed: Python at python3 is missing jsonschema.*uv pip install -e \.$/);
});

test('player URLs open and are probed only on loopback', async () => {
  const opened = [];
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  createDesktopHandlers({
    ipcMain, dialog: {}, repositoryRoot: '/r', openPlayerWindow: async (url) => opened.push(url),
    fetchImpl: async () => ({ ok: true, status: 200 }), pythonLocator: async () => ({ ok: true }),
  });
  assert.equal(await handlers.get('sandbox:openUrl')({}, 'http://127.0.0.1:49153/'), true);
  assert.equal(await handlers.get('sandbox:openUrl')({}, 'https://evil.example/'), false);
  assert.equal(await handlers.get('sandbox:openUrl')({}, 'file:///etc/passwd'), false);
  assert.deepEqual(opened, ['http://127.0.0.1:49153/']);
  assert.deepEqual(await handlers.get('sandbox:probe')({}, 'http://localhost:8080/'), { health: 'responding' });
  assert.deepEqual(await handlers.get('sandbox:probe')({}, 'http://10.0.0.1/'), { health: 'not checked' });
});

test('lifecycle:cancel aborts the matching in-flight request with a cancelled message', async () => {
  let release;
  const { handlers, event } = harness({ invoke: (request) => request.operation === 'config'
    ? JSON.stringify({ name: 'duo', services: { nes: {}, snes: {} } })
    : new Promise((resolve) => { release = resolve; }) });
  await handlers.get('project:open')();
  const pending = handlers.get('lifecycle:run')(event, { operation: 'up', services: ['nes'] });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('lifecycle:cancel')(event, { operation: 'up', services: ['snes'] }), false);
  assert.equal(await handlers.get('lifecycle:cancel')(event, { operation: 'up', services: ['nes'] }), true);
  release('late');
  await assert.rejects(pending, /up cancelled by the user/);
  assert.equal(await handlers.get('lifecycle:cancel')(event, { operation: 'reboot' }), false);
});

// ---------- Multiple projects and instances ----------

function multiHarness(invoke) {
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  let next = [];
  const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [next.shift()] }) };
  const pythonLocator = async () => ({ ok: true, executable: '/fake/python', source: 'test', version: '3.12.0' });
  const desktop = createDesktopHandlers({ ipcMain, dialog, repositoryRoot: path.resolve(__dirname, '../..'), transportFactory: () => ({ invoke }), pythonLocator });
  const open = async (configPath) => { next.push(configPath); return handlers.get('project:open')(); };
  return { handlers, desktop, open, event: { sender: { id: 7, once() {} } } };
}

const SVC = (request) => (request.operation === 'config' ? JSON.stringify({ name: path.basename(path.dirname(request.configPath)), services: { nes: {}, snes: {} } }) : null);

test('several projects stay open; every request names its project and instance', async () => {
  const calls = [];
  const { handlers, open, event } = multiHarness(async (request) => { calls.push(request); return SVC(request) ?? 'ok'; });
  const a = await open('/tmp/a/gamecomposer.yml');
  await open('/tmp/b/gamecomposer.yml');
  assert.match(a.projectId, /^[0-9a-f]{12}$/);
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'up' }), /Several projects are open/);
  await handlers.get('lifecycle:run')(event, { operation: 'down', configPath: '/tmp/b/gamecomposer.yml', instance: '3', services: ['nes'] });
  const last = calls.at(-1);
  assert.equal(last.configPath, '/tmp/b/gamecomposer.yml');
  assert.equal(last.instance, '3');
  assert.deepEqual(last.services, ['nes']);
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/zzz/gamecomposer.yml' }), /not open in this window/);
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/a/gamecomposer.yml', instance: '../x' }), /Instance ids/);
  await assert.rejects(handlers.get('lifecycle:run')(event, { operation: 'down', configPath: '/tmp/a/gamecomposer.yml', newInstance: true }), /only be started with up/);
});

test('up with newInstance forwards it and reports the allocated id', async () => {
  const calls = [];
  const { handlers, open, event } = multiHarness(async (request) => { calls.push(request); return SVC(request) ?? 'instance: 4\nnes: started http://127.0.0.1:5000/'; });
  await open('/tmp/a/gamecomposer.yml');
  const result = await handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/a/gamecomposer.yml', newInstance: true });
  assert.equal(calls.at(-1).newInstance, true);
  assert.equal(calls.at(-1).instance, undefined);
  assert.equal(result.instance, '4');
});

test('the same operation on the same service in two instances or projects never cancels the other', async () => {
  const pending = [];
  const { handlers, open, event } = multiHarness((request) => SVC(request) ?? new Promise((resolve) => pending.push({ request, resolve })));
  await open('/tmp/a/gamecomposer.yml');
  await open('/tmp/b/gamecomposer.yml');
  const runs = [
    handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/a/gamecomposer.yml', instance: '1', services: ['nes'] }),
    handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/a/gamecomposer.yml', instance: '2', services: ['nes'] }),
    handlers.get('lifecycle:run')(event, { operation: 'up', configPath: '/tmp/b/gamecomposer.yml', services: ['nes'] }),
  ];
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(pending.length, 3);
  assert.ok(pending.every(({ request }) => !request.signal.aborted), 'starting one did not abort the others');
  assert.equal(await handlers.get('lifecycle:cancel')(event, { operation: 'up', configPath: '/tmp/a/gamecomposer.yml', instance: '2', services: ['nes'] }), true);
  assert.deepEqual(pending.map(({ request }) => request.signal.aborted), [false, true, false]);
  pending.forEach(({ resolve }) => resolve('done'));
  const results = await Promise.allSettled(runs);
  assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
});

test('sandboxes:list reads Kiri, and only listed manifests can be restored', async () => {
  const manifest = path.resolve(__dirname, '../../templates/01-nes-url-homebrew/gamecomposer.yml');
  const records = [{ container: 'gc-x-nes', project: 'x', instance: '1', service: 'nes', manifest, state: 'running' }];
  const calls = [];
  const { handlers, event } = multiHarness(async (request) => {
    calls.push(request.operation);
    if (request.operation === 'ls') return JSON.stringify(records);
    return JSON.stringify({ name: 'nes-url-homebrew', services: { nes: {} } });
  });
  await assert.rejects(handlers.get('project:restore')(event, manifest), /Only projects that own a listed sandbox/);
  assert.deepEqual(await handlers.get('sandboxes:list')(), records);
  const project = await handlers.get('project:restore')(event, manifest);
  assert.equal(project.origin.id, '01-nes-url-homebrew');
  await assert.rejects(handlers.get('project:restore')(event, '/etc/passwd'), /Only projects that own a listed sandbox/);
  assert.equal(await handlers.get('project:close')(event, manifest), true);
  await assert.rejects(handlers.get('lifecycle:run')(event, 'status'), /Open a valid gamecomposer.yml/);
});

test('only missing manifests are flagged, and a returned manifest can be restored', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-stale-manifest-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const missing = path.join(directory, 'gamecomposer.yml');
  const invalid = path.join(directory, 'invalid.yml');
  fs.writeFileSync(invalid, 'broken: [');
  // A non-directory parent is an example of a stat failure other than ENOENT.
  const blocked = path.join(invalid, 'gamecomposer.yml');
  const records = [missing, invalid, blocked].map((manifest) => ({ manifest, service: 'nes', instance: '1' }));
  const calls = [];
  const { handlers, event } = multiHarness(async (request) => {
    calls.push(request.operation);
    if (request.operation === 'ls') return JSON.stringify(records);
    if (request.configPath === invalid) throw new Error('Invalid YAML manifest');
    if (request.configPath === blocked) {
      throw Object.assign(new Error('Cannot access this path'), { code: 'PYTHON_API_PERMISSION_DENIED' });
    }
    return SVC(request);
  });

  assert.deepEqual(await handlers.get('sandboxes:list')(), [{ ...records[0], manifestMissing: true }, ...records.slice(1)]);
  await assert.rejects(handlers.get('project:restore')(event, missing), /\[PROJECT_MANIFEST_MISSING\].*no longer exists/);
  assert.deepEqual(calls, ['ls'], 'a known missing path needs no manifest load');
  await assert.rejects(handlers.get('project:restore')(event, invalid), /manifest is invalid/);
  await assert.rejects(handlers.get('project:restore')(event, blocked), /\[PYTHON_API_PERMISSION_DENIED\]/);
  assert.equal(fs.readFileSync(invalid, 'utf8'), 'broken: [');

  fs.writeFileSync(missing, 'restored fixture');
  assert.deepEqual(await handlers.get('sandboxes:list')(), records);
  assert.equal((await handlers.get('project:restore')(event, missing)).configPath, missing);

  fs.renameSync(missing, missing + '.moved');
  await assert.rejects(handlers.get('project:restore')(event, missing), /\[PROJECT_MANIFEST_MISSING\]/);
  assert.equal(fs.readFileSync(missing + '.moved', 'utf8'), 'restored fixture');
  assert.ok(calls.every((operation) => operation === 'ls' || operation === 'config'));
});

test('tray lifecycle targets only the listed manifest instance and service', async () => {
  const manifest = path.resolve(__dirname, '../../templates/01-nes-url-homebrew/gamecomposer.yml');
  const calls = [];
  const { handlers, desktop } = multiHarness(async (request) => {
    calls.push(request);
    if (request.operation === 'ls') return JSON.stringify([{ manifest, instance: '2', service: 'nes' }]);
    return SVC(request) ?? 'ok';
  });
  await handlers.get('sandboxes:list')();
  await desktop.trayLifecycle({ operation: 'stop', configPath: manifest, instance: '2', service: 'nes' });
  const stop = calls.findLast((call) => call.operation === 'stop');
  assert.equal(stop.operation, 'stop');
  assert.equal(stop.configPath, manifest);
  assert.equal(stop.instance, '2');
  assert.deepEqual(stop.services, ['nes']);
  await assert.rejects(desktop.trayLifecycle({ operation: 'stop', configPath: '/tmp/other.yml', instance: '2', service: 'nes' }), /no longer in Kiri/);
  await assert.rejects(desktop.trayLifecycle({ operation: 'down', configPath: manifest, instance: '1', service: 'nes' }), /no longer in Kiri/);
  await assert.rejects(desktop.trayLifecycle({ operation: 'down', configPath: manifest, instance: '2', service: 'snes' }), /no longer in Kiri/);
});

test('projectIdFor matches the Python runtime id for the same manifest', async () => {
  const { projectIdFor } = require('../src/main.cjs');
  const { execFileSync } = require('node:child_process');
  const { locatePython } = require('../src/python-locator.cjs');
  const python = await locatePython({ repositoryRoot: path.resolve(__dirname, '../..') });
  const manifest = path.resolve(__dirname, '../../templates/01-nes-url-homebrew/gamecomposer.yml');
  if (!python.ok) return;
  const expected = execFileSync(python.executable, ['-c', 'import sys; from pathlib import Path; from gamecomposer.runtime import _project_id; print(_project_id(Path(sys.argv[1])))', manifest], {
    env: { ...process.env, PYTHONPATH: path.resolve(__dirname, '../..') }, encoding: 'utf8',
  }).trim();
  assert.equal(projectIdFor(manifest), expected);
});

test('each lifecycle request removes its window-destroyed listener when it settles', async () => {
  const { EventEmitter } = require('node:events');
  const sender = new EventEmitter();
  sender.id = 3;
  const { handlers, open } = multiHarness(async (request) => SVC(request) ?? 'ok');
  await open('/tmp/a/gamecomposer.yml');
  for (let i = 0; i < 15; i += 1) {
    await handlers.get('lifecycle:run')({ sender }, { operation: 'logs', configPath: '/tmp/a/gamecomposer.yml', services: ['nes'] });
  }
  assert.equal(sender.listenerCount('destroyed'), 0);
});

// ---------- Settings: effective values + Re-detect ----------

function settingsHandlers(overrides = {}) {
  const os = require('node:os');
  const fsx = require('node:fs');
  const handlers = new Map();
  const counts = { python: 0, kiri: 0, facts: 0 };
  const locatorArgs = [];
  const userDataPath = fsx.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-'));
  createDesktopHandlers({
    ipcMain: { handle: (name, callback) => handlers.set(name, callback) }, dialog: {}, repositoryRoot: '/repo', userDataPath,
    pythonLocator: async (args) => { counts.python += 1; locatorArgs.push(args); return { ok: true, executable: '/repo/.venv/bin/python', source: 'repository .venv', version: '3.12.9' }; },
    kiriLocator: async (args) => { counts.kiri += 1; return { ok: true, executable: args.override || '/h/.kiri/bin/kiri', source: args.override ? 'override' : '~/.kiri/bin', version: '0.2.2', socket: '/h/.kiri/run/docker.sock', socketSource: '~/.kiri/run' }; },
    pythonFactsProbe: async () => { counts.facts += 1; return { ok: true, registryUrl: 'https://r/abc/index.json', defaultRegistryUrl: 'https://r/abc/index.json', cacheDir: '/cache', dataDir: '/data' }; },
    revisionProbe: async () => '1ab358e',
    appInfo: { name: 'Kitty', version: '0.1.0', electron: '38.0.0', chrome: '140' },
    ...overrides,
  });
  return { handlers, counts, locatorArgs, userDataPath };
}

test('settings:effective returns stored overrides plus every detected fact', async () => {
  const { handlers } = settingsHandlers();
  const { settings, detected } = await handlers.get('settings:effective')({}, {});
  assert.equal(settings.runtime.kiriPath, '');
  assert.equal(detected.python.executable, '/repo/.venv/bin/python');
  assert.equal(detected.python.version, '3.12.9');
  assert.equal(detected.kiri.executable, '/h/.kiri/bin/kiri');
  assert.equal(detected.kiri.version, '0.2.2');
  assert.equal(detected.kiri.socket, '/h/.kiri/run/docker.sock');
  assert.equal(detected.registry.url, 'https://r/abc/index.json');
  assert.equal(detected.registry.cacheDir, '/cache');
  assert.equal(detected.library.dataFolder, '/data');
  assert.deepEqual([detected.app.version, detected.app.revision, detected.app.electron], ['0.1.0', '1ab358e', '38.0.0']);
});

test('settings:effective caches; force (Re-detect) re-runs Python, Kiri and folder probes and refreshes runtime:check', async () => {
  const { handlers, counts } = settingsHandlers();
  await handlers.get('settings:effective')({}, {});
  await handlers.get('settings:effective')({}, {});
  assert.deepEqual(counts, { python: 1, kiri: 1, facts: 1 });
  await handlers.get('settings:effective')({}, { force: true });
  assert.deepEqual(counts, { python: 2, kiri: 2, facts: 2 });
  // The top-bar chip reads runtime:check, which now returns the fresh result without probing again.
  const runtime = await handlers.get('runtime:check')({}, {});
  assert.equal(runtime.version, '3.12.9');
  assert.equal(counts.python, 2);
});

test('saved overrides reach detection: Python override goes to the locator, Kiri override to the Kiri probe', async () => {
  const { handlers, locatorArgs } = settingsHandlers();
  const current = (await handlers.get('settings:effective')({}, {})).settings;
  await handlers.get('settings:save')({}, { ...current, runtime: { ...current.runtime, pythonPath: '/opt/py', kiriPath: '/opt/kiri' } });
  const { settings, detected } = await handlers.get('settings:effective')({}, { force: true });
  assert.equal(settings.runtime.pythonPath, '/opt/py');
  assert.equal(locatorArgs.at(-1).override, '/opt/py');
  assert.equal(detected.kiri.source, 'override');
  assert.equal(detected.kiri.executable, '/opt/kiri');
});

test('a failing probe becomes an honest reason, never a thrown Settings view', async () => {
  const { handlers } = settingsHandlers({
    pythonLocator: async () => ({ ok: false, reason: 'no-python', message: 'No Python 3.10+ interpreter was found.' }),
    kiriLocator: async () => { throw new Error('spawn EACCES'); },
  });
  const { detected } = await handlers.get('settings:effective')({}, {});
  assert.equal(detected.python.reason, 'no-python');
  assert.equal(detected.kiri.ok, false);
  assert.match(detected.kiri.detail, /EACCES/);
  assert.equal(detected.registry.reason, 'no-python');
  assert.equal(detected.library.reason, 'no-python');
});

test('settings:openDataFolder opens only the effective data folder via shell.openPath', async () => {
  const os = require('node:os');
  const fsx = require('node:fs');
  const folder = fsx.mkdtempSync(path.join(os.tmpdir(), 'gc-data-'));
  const opened = [];
  const { handlers } = settingsHandlers({
    shell: { openPath: async (p) => { opened.push(p); return ''; } },
    pythonFactsProbe: async () => ({ ok: true, registryUrl: 'https://r/i.json', cacheDir: '/c', dataDir: folder }),
  });
  const result = await handlers.get('settings:openDataFolder')({}, '/etc');
  assert.deepEqual(result, { ok: true, path: folder, message: '' });
  assert.deepEqual(opened, [folder]);
});
