const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const test = require('node:test');
const { createPythonApiTransport, parsePythonError, ERROR_CODES, MAX_REQUEST_TIMEOUT_MS } = require('../src/python-api-bridge.cjs');

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.signals = [];
  child.kill = (signal) => { child.signals.push(signal); return true; };
  return child;
}

test('bridge returns stdout from a successful lifecycle operation', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({
    repositoryRoot: '/repo',
    extraEnv: { PYTHONDONTWRITEBYTECODE: '', KITTY_TEST_OVERRIDE: 'kept' },
    spawnProcess: (_executable, _args, { env }) => {
      assert.equal(env.PYTHONDONTWRITEBYTECODE, '1');
      assert.equal(env.KITTY_TEST_OVERRIDE, 'kept');
      return child;
    },
  });
  const result = transport.invoke({ operation: 'config', configPath: '/project/gamecomposer.yml' });
  child.stdout.end(' {"name":"demo"}\n');
  child.emit('close', 0, null);
  assert.equal(await result, '{"name":"demo"}');
});

test('bridge reports lifecycle exit code and Python error detail', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', spawnProcess: () => child });
  const result = transport.invoke({ operation: 'unknown' });
  child.stderr.end('ValueError: Unknown action: unknown\n');
  child.emit('close', 1, null);
  await assert.rejects(result, (error) => {
    assert.equal(error.code, 'PYTHON_API_UNKNOWN_OPERATION');
    assert.equal(error.exitCode, 1);
    assert.equal(error.pythonErrorType, 'ValueError');
    assert.match(error.message, /operation "unknown" exited with code 1: ValueError: Unknown action: unknown/);
    return true;
  });
});

test('bridge identifies executable startup failures', async () => {
  const transport = createPythonApiTransport({
    repositoryRoot: '/repo',
    pythonExecutable: 'missing-python',
    spawnProcess: () => { const error = new Error('not found'); error.code = 'ENOENT'; throw error; },
  });
  await assert.rejects(transport.invoke({ operation: 'config' }), (error) => {
    assert.equal(error.code, 'ENOENT');
    assert.match(error.message, /Unable to start Python API executable "missing-python": not found/);
    return true;
  });
});

test('bridge identifies caller cancellation separately from lifecycle failure', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', spawnProcess: () => child });
  const result = transport.invoke({ operation: 'config' });
  const abort = new Error('The operation was aborted');
  abort.name = 'AbortError';
  child.emit('error', abort);
  await assert.rejects(result, (error) => {
    assert.equal(error.code, 'PYTHON_API_ABORTED');
    assert.match(error.message, /request was cancelled \(config\)/);
    return true;
  });
});

test('bridge kills and rejects requests that exceed the bounded timeout', async () => {
  const child = fakeChild();
  let killed = false;
  child.kill = () => { killed = true; return true; };
  const transport = createPythonApiTransport({
    repositoryRoot: '/repo',
    requestTimeoutMs: 5,
    spawnProcess: () => child,
  });
  await assert.rejects(transport.invoke({ operation: 'config' }), (error) => {
    assert.equal(error.code, 'PYTHON_API_TIMEOUT');
    assert.match(error.message, /timed out after 5 ms/);
    return true;
  });
  assert.equal(killed, true);
});

test('bridge rejects timeout settings above its hard maximum', () => {
  assert.throws(
    () => createPythonApiTransport({ repositoryRoot: '/repo', requestTimeoutMs: MAX_REQUEST_TIMEOUT_MS + 1 }),
    /requestTimeoutMs must be an integer/,
  );
});

function failWith(stderr, exitCode = 1) {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', spawnProcess: () => child });
  const result = transport.invoke({ operation: 'build' });
  child.stderr.end(stderr);
  child.emit('close', exitCode, null);
  return result;
}

for (const [stderr, code] of [
  ["Traceback (most recent call last):\n  File \"<string>\", line 3\nModuleNotFoundError: No module named 'gamecomposer'\n", ERROR_CODES.MODULE_UNAVAILABLE],
  ['FileNotFoundError: [Errno 2] No such file: gamecomposer.yml\n', ERROR_CODES.CONFIG_NOT_FOUND],
  ['PermissionError: [Errno 13] Permission denied\n', ERROR_CODES.PERMISSION_DENIED],
  ['ValueError: invalid engine "x"\n', ERROR_CODES.INVALID_REQUEST],
  ['RuntimeError: build step failed\n', ERROR_CODES.OPERATION_FAILED],
  ['RuntimeError_: build step failed\n', ERROR_CODES.OPERATION_FAILED],
]) {
  test(`bridge maps Python ${stderr.trim().split('\n').pop().split(':')[0]} to ${code}`, async () => {
    await assert.rejects(failWith(stderr), (error) => {
      assert.equal(error.code, code);
      assert.equal(error.operation, 'build');
      return true;
    });
  });
}

test('bridge keeps the generic lifecycle code for unparseable or non-1 exits', async () => {
  await assert.rejects(failWith('Segmentation fault\n', 1), { code: ERROR_CODES.LIFECYCLE_FAILED });
  await assert.rejects(failWith('ValueError: looks parsed\n', 2), (error) => {
    assert.equal(error.code, ERROR_CODES.LIFECYCLE_FAILED);
    assert.equal(error.exitCode, 2);
    return true;
  });
});

test('bridge reports signal termination distinctly', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', spawnProcess: () => child });
  const result = transport.invoke({ operation: 'run' });
  child.emit('close', null, 'SIGKILL');
  await assert.rejects(result, (error) => {
    assert.equal(error.code, ERROR_CODES.TERMINATED);
    assert.equal(error.signal, 'SIGKILL');
    assert.match(error.message, /terminated by signal SIGKILL/);
    return true;
  });
});

test('parsePythonError takes the last exception line and strips module prefixes', () => {
  assert.deepEqual(parsePythonError('noise\ngamecomposer.errors.ConfigError: bad\n'), { type: 'ConfigError', message: 'bad' });
  assert.equal(parsePythonError('plain text only'), null);
});

test('timeout sends SIGTERM then escalates to SIGKILL after the grace period', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', requestTimeoutMs: 5, killGraceMs: 5, spawnProcess: () => child });
  await assert.rejects(transport.invoke({ operation: 'run' }), { code: ERROR_CODES.TIMEOUT, timeoutMs: 5 });
  assert.deepEqual(child.signals, ['SIGTERM']);
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
});

test('no SIGKILL escalation once the child closes after SIGTERM', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', requestTimeoutMs: 5, killGraceMs: 20, spawnProcess: () => child });
  await assert.rejects(transport.invoke({ operation: 'run' }), { code: ERROR_CODES.TIMEOUT });
  child.emit('close', null, 'SIGTERM');
  await new Promise((resolve) => { setTimeout(resolve, 40); });
  assert.deepEqual(child.signals, ['SIGTERM']);
});

test('per-request timeout may shorten but never exceed the transport bound', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', requestTimeoutMs: 1000, spawnProcess: () => child });
  await assert.rejects(transport.invoke({ operation: 'run', timeoutMs: 5 }), (error) => {
    assert.equal(error.code, ERROR_CODES.TIMEOUT);
    assert.match(error.message, /timed out after 5 ms/);
    return true;
  });
  await assert.rejects(transport.invoke({ operation: 'run', timeoutMs: 1001 }), /request.timeoutMs must be an integer from 1 to 1000/);
  await assert.rejects(transport.invoke({ operation: 'run', timeoutMs: 0 }), RangeError);
});

test('bridge bounds captured output and stops the child', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', maxOutputBytes: 8, spawnProcess: () => child });
  const result = transport.invoke({ operation: 'logs' });
  child.stdout.write('0123456789');
  await assert.rejects(result, { code: ERROR_CODES.OUTPUT_LIMIT });
  assert.deepEqual(child.signals, ['SIGTERM']);
  child.emit('close', null, 'SIGTERM');
});

test('bridge reports async spawn errors with the executable name', async () => {
  const child = fakeChild();
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', pythonExecutable: 'py-x', spawnProcess: () => child });
  const result = transport.invoke({ operation: 'config' });
  const error = new Error('spawn py-x ENOENT');
  error.code = 'ENOENT';
  child.emit('error', error);
  await assert.rejects(result, (wrapped) => {
    assert.equal(wrapped.code, 'ENOENT');
    assert.match(wrapped.message, /Unable to run Python API executable "py-x"/);
    return true;
  });
});

test('bridge rejects missing operation and invalid transport options', async () => {
  const transport = createPythonApiTransport({ repositoryRoot: '/repo', spawnProcess: () => fakeChild() });
  await assert.rejects(transport.invoke({}), TypeError);
  assert.throws(() => createPythonApiTransport({}), /repositoryRoot is required/);
  assert.throws(() => createPythonApiTransport({ repositoryRoot: '/r', killGraceMs: 0 }), /killGraceMs/);
  assert.throws(() => createPythonApiTransport({ repositoryRoot: '/r', maxOutputBytes: 0 }), /maxOutputBytes/);
});

test('bridge passes instance options as one JSON argument before the service names', async () => {
  const spawned = [];
  const transport = createPythonApiTransport({
    repositoryRoot: '/repo',
    spawnProcess: (_exe, args, options) => { const child = fakeChild(); spawned.push({ args, options, child }); return child; },
  });
  const finish = (index) => { spawned[index].child.stdout.end('ok'); spawned[index].child.emit('close', 0, null); };
  const one = transport.invoke({ operation: 'down', configPath: '/p/gamecomposer.yml', instance: '2', services: ['nes'] });
  finish(0);
  await one;
  assert.deepEqual(spawned[0].args.slice(2), ['/p/gamecomposer.yml', 'down', '{"instance":"2"}', 'nes']);
  const two = transport.invoke({ operation: 'up', configPath: '/p/gamecomposer.yml', newInstance: true });
  finish(1);
  await two;
  assert.deepEqual(spawned[1].args.slice(2), ['/p/gamecomposer.yml', 'up', '{"newInstance":true}']);
  const three = transport.invoke({ operation: 'ls' });
  finish(2);
  await three;
  assert.deepEqual(spawned[2].args.slice(2), ['', 'ls', '{}']);
  assert.equal(spawned[2].options.cwd, '/repo');
  await assert.rejects(transport.invoke({ operation: 'up', configPath: '/p/x.yml', instance: 'Bad-Id' }), /Instance ids/);
  assert.equal(spawned.length, 3);
});
