const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createDesktopHandlers, LIFECYCLE_OPERATIONS } = require('../src/main.cjs');

function harness({ invoke = async ({ operation }) => operation === 'config' ? JSON.stringify({ name: 'fixture', services: {} }) : `${operation}: ready`, openPath = '/tmp/project/gamecomposer.yml' } = {}) {
  const handlers = new Map();
  const ipcMain = { handle: (name, callback) => handlers.set(name, callback) };
  const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [openPath] }) };
  const desktop = createDesktopHandlers({ ipcMain, dialog, repositoryRoot: path.resolve(__dirname, '../..'), transportFactory: () => ({ invoke }) });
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
  await assert.rejects(handlers.get('lifecycle:run')(event, 'status'), /Check that the project and Python API are available.*connection refused/);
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
