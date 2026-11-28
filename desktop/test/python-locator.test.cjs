const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { locatePython, candidateList, installCommand } = require('../src/python-locator.cjs');

const ROOT = '/repo';
const VENV = path.join(ROOT, '.venv', 'bin', 'python');

function probeFrom(table) {
  const calls = [];
  const probe = async (executable) => {
    calls.push(executable);
    return table[executable] ?? { ok: false, reason: 'not found' };
  };
  return { probe, calls };
}

test('candidates: GAMECOMPOSER_PYTHON, then repo .venv, then python3 and python', () => {
  const list = candidateList({ repositoryRoot: ROOT, env: { GAMECOMPOSER_PYTHON: '/opt/py' }, platform: 'darwin' });
  assert.deepEqual(list.map((c) => c.executable), ['/opt/py', VENV, 'python3', 'python']);
  const win = candidateList({ repositoryRoot: ROOT, env: {}, platform: 'win32' });
  assert.deepEqual(win.map((c) => c.executable), [path.join(ROOT, '.venv', 'Scripts', 'python.exe'), 'python']);
});

test('the repository .venv wins over system python3 when it has every module', async () => {
  const { probe, calls } = probeFrom({
    [VENV]: { ok: true, version: '3.12.9', missing: [] },
    python3: { ok: true, version: '3.13.0', missing: ['jsonschema'] },
  });
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => true, uvAvailable: () => true });
  assert.deepEqual({ ...result }, { ok: true, executable: VENV, source: 'repository .venv', version: '3.12.9' });
  assert.deepEqual(calls, [VENV]);
});

test('a missing .venv is skipped without probing it', async () => {
  const { probe, calls } = probeFrom({ python3: { ok: true, version: '3.12.1', missing: [] } });
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => false });
  assert.equal(result.executable, 'python3');
  assert.deepEqual(calls, ['python3']);
});

test('GAMECOMPOSER_PYTHON is used first when it is complete', async () => {
  const { probe } = probeFrom({ '/opt/py': { ok: true, version: '3.11.4', missing: [] } });
  const result = await locatePython({ repositoryRoot: ROOT, env: { GAMECOMPOSER_PYTHON: '/opt/py' }, platform: 'linux', probe, exists: () => true, uvAvailable: () => false });
  assert.equal(result.source, 'GAMECOMPOSER_PYTHON');
});

test('missing deps produce one message with the exact install command (uv available)', async () => {
  const { probe } = probeFrom({ python3: { ok: true, version: '3.14.0', missing: ['jsonschema'] }, python: { ok: false } });
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => true });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'missing-deps');
  assert.equal(result.executable, 'python3');
  assert.deepEqual([...result.missing], ['jsonschema']);
  assert.equal(result.command, 'cd "/repo" && uv venv && uv pip install -e .');
  assert.equal(result.message, 'Python at python3 is missing jsonschema. Run this once, then press Check again: cd "/repo" && uv venv && uv pip install -e .');
});

test('without uv the install command uses venv + pip', () => {
  assert.equal(installCommand({ repositoryRoot: ROOT, hasUv: false }), 'cd "/repo" && python3 -m venv .venv && .venv/bin/python -m pip install -e .');
});

test('module names map to package names in the message', async () => {
  const { probe } = probeFrom({ python3: { ok: true, version: '3.10.0', missing: ['yaml', 'gamecomposer'] } });
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => true });
  assert.match(result.message, /is missing PyYAML, game-composer\./);
});

test('no interpreter at all is reported as no-python with the install command', async () => {
  const { probe } = probeFrom({});
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => true });
  assert.equal(result.reason, 'no-python');
  assert.match(result.message, /^No Python 3\.10\+ interpreter was found\. Install Python, then run: cd "\/repo" && uv venv/);
});

test('real discovery finds an interpreter that can import the package from this repository', async (t) => {
  const result = await locatePython({ repositoryRoot: path.resolve(__dirname, '../..') });
  if (!result.ok) return t.skip(`no usable Python on this machine. ${result.message}`);
  assert.match(result.version, /^3\.\d+/);
});
