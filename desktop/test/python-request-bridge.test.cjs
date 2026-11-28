// python-request-bridge.cjs — sibling of python-api-bridge for `gamecomposer.api.request_json`.
// Prepared for wiring after item 173; not connected in main.cjs yet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createPythonRequestTransport } = require('../src/python-request-bridge.cjs');

function fakeSpawn({ stdout = '', stderr = '', code = 0 } = {}, capture = {}) {
  return (executable, args, options) => {
    capture.executable = executable; capture.args = args; capture.options = options;
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stdout.setEncoding = function () { return this; };
    child.stderr = new EventEmitter(); child.stderr.setEncoding = function () { return this; };
    child.kill = () => {};
    queueMicrotask(() => {
      if (stdout) child.stdout.emit('data', stdout);
      if (stderr) child.stderr.emit('data', stderr);
      child.emit('close', code);
    });
    return child;
  };
}

test('requires repositoryRoot; rejects empty operation', async () => {
  assert.throws(() => createPythonRequestTransport({}), TypeError);
  const t = createPythonRequestTransport({ repositoryRoot: '/repo', spawnProcess: fakeSpawn({ stdout: '{"ok":true}' }) });
  await assert.rejects(t.invoke(''), TypeError);
});

test('invokes request_json(operation, payload-json) in repo with PYTHONPATH; parses envelope', async () => {
  const capture = {};
  const t = createPythonRequestTransport({ repositoryRoot: '/repo', pythonExecutable: '/venv/bin/python', spawnProcess: fakeSpawn({ stdout: '{"ok":true,"data":1}' }, capture) });
  const result = await t.invoke('manifest.parse', { text: 'name: x' });
  assert.deepEqual(result, { ok: true, data: 1 });
  assert.equal(capture.executable, '/venv/bin/python');
  assert.equal(capture.args[0], '-c');
  assert.ok(capture.args[1].includes('request_json'));
  assert.equal(capture.args[2], 'manifest.parse');
  assert.deepEqual(JSON.parse(capture.args[3]), { text: 'name: x' });
  assert.equal(capture.options.cwd, '/repo');
  assert.ok(capture.options.env.PYTHONPATH.includes('/repo'));
});

test('non-zero exit rejects with stderr; invalid JSON rejects', async () => {
  const fail = createPythonRequestTransport({ repositoryRoot: '/repo', spawnProcess: fakeSpawn({ stderr: 'boom', code: 1 }) });
  await assert.rejects(fail.invoke('sandbox.list'), /boom/);
  const bad = createPythonRequestTransport({ repositoryRoot: '/repo', spawnProcess: fakeSpawn({ stdout: 'not json' }) });
  await assert.rejects(bad.invoke('sandbox.list'), /invalid JSON/);
});
