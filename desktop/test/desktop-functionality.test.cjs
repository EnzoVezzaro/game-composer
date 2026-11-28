const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createDesktopHandlers, LIFECYCLE_OPERATIONS } = require('../src/main.cjs');

function harness({ invoke = async ({ operation }) => operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : `${operation}: ready`, openPath = '/tmp/project/gamecomposer.yml' } = {}) {
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [openPath] }) };
  const pythonLocator = async () => ({ ok: true, executable: '/fake/python', source: 'test', version: '3.12.0' });
  const desktop = createDesktopHandlers({ ipcMain, dialog, repositoryRoot: path.resolve(__dirname, '../..'), transportFactory: () => ({ invoke }), pythonLocator });
  return { handlers, desktop, event: { sender: { once() {} } } };
}

test('all supported lifecycle operations reach the Python API bridge and return typed results', async () => {
  const calls = [];
  const { handlers, event } = harness({ invoke: async (request) => { calls.push(request); return request.operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : `${request.operation}: done\nsecond`; } });
  await handlers.get('project:open')();
  assert.deepEqual([...LIFECYCLE_OPERATIONS], ['up', 'status', 'logs', 'stop', 'down']);
  for (const operation of LIFECYCLE_OPERATIONS) {
    const result = await handlers.get('lifecycle:run')(event, operation);
    assert.deepEqual(result, { operation, ok: true, output: `${operation}: done\nsecond`, lines: [`${operation}: done`, 'second'] });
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
    ipcMain, dialog: {}, repositoryRoot: '/r', shell: { openExternal: async (url) => opened.push(url) },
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
