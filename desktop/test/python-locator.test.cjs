const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { locatePython, candidateList, installCommand, supportedVersion } = require('../src/python-locator.cjs');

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

// Packaged Kitty.app: no repository .venv, a Kitty environment in the home folder,
// Homebrew Pythons after PATH, and an install command that never touches the bundle.
const HOME = '/Users/kit';
const KITTY_PY = path.join(HOME, '.kitty', 'python', 'bin', 'python');
const BUNDLE = '/Applications/Kitty.app/Contents/Resources/repo';

test('packaged candidates: Kitty environment replaces the repo .venv, Homebrew follows PATH', () => {
  const list = candidateList({ repositoryRoot: BUNDLE, env: {}, platform: 'darwin', packaged: true, home: HOME });
  assert.deepEqual(list.map((c) => c.executable), [KITTY_PY, 'python3', 'python', '/opt/homebrew/bin/python3', '/usr/local/bin/python3']);
  assert.ok(!list.some((c) => c.executable.startsWith(BUNDLE)), 'no interpreter is expected inside the app bundle');
});

test('packaged install command installs only the dependencies into ~/.kitty/python', () => {
  const plain = installCommand({ repositoryRoot: BUNDLE, hasUv: false, packaged: true, home: HOME, platform: 'darwin' });
  assert.equal(plain, `python3 -m venv "${HOME}/.kitty/python" && "${KITTY_PY}" -m pip install "PyYAML>=6,<7" "jsonschema>=4.18,<5"`);
  const uv = installCommand({ repositoryRoot: BUNDLE, hasUv: true, packaged: true, home: HOME, platform: 'darwin' });
  assert.match(uv, /^uv venv --python ">=3.10" "\/Users\/kit\/\.kitty\/python" && uv pip install --python /);
  assert.ok(!plain.includes(BUNDLE) && !uv.includes(BUNDLE));
});

test('packaged: Homebrew python3 is found when Finder PATH only has the 3.9 system python', async () => {
  const { probe, calls } = probeFrom({
    python3: { ok: true, version: '3.9.6', missing: ['gamecomposer'] },
    '/opt/homebrew/bin/python3': { ok: true, version: '3.13.1', missing: [] },
  });
  const exists = (file) => file === '/opt/homebrew/bin/python3';
  const result = await locatePython({ repositoryRoot: BUNDLE, env: {}, platform: 'darwin', probe, exists, uvAvailable: () => false, packaged: true, home: HOME });
  assert.deepEqual({ ...result }, { ok: true, executable: '/opt/homebrew/bin/python3', source: 'Homebrew', version: '3.13.1' });
  assert.deepEqual(calls, ['python3', 'python', '/opt/homebrew/bin/python3']);
});

test('packaged: a Python missing PyYAML reports the ~/.kitty/python command', async () => {
  const { probe } = probeFrom({ python3: { ok: true, version: '3.12.4', missing: ['yaml', 'jsonschema'] } });
  const result = await locatePython({ repositoryRoot: BUNDLE, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => false, packaged: true, home: HOME });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'missing-deps');
  assert.match(result.message, /missing PyYAML, jsonschema/);
  assert.match(result.command, /\.kitty\/python/);
  assert.ok(result.command.startsWith('python3 -m venv '));
});

test('packaged: the venv command starts from the detected 3.10+ Python, not the 3.9 stub', async () => {
  const { probe } = probeFrom({
    python3: { ok: true, version: '3.9.6', missing: ['gamecomposer', 'jsonschema'] },
    '/opt/homebrew/bin/python3': { ok: true, version: '3.14.0', missing: ['jsonschema'] },
  });
  const exists = (file) => file === '/opt/homebrew/bin/python3';
  const result = await locatePython({ repositoryRoot: BUNDLE, env: {}, platform: 'darwin', probe, exists, uvAvailable: () => false, packaged: true, home: HOME });
  assert.equal(result.executable, '/opt/homebrew/bin/python3');
  assert.equal(result.command, `"/opt/homebrew/bin/python3" -m venv "${HOME}/.kitty/python" && "${KITTY_PY}" -m pip install "PyYAML>=6,<7" "jsonschema>=4.18,<5"`);
  assert.match(result.message, /"\/opt\/homebrew\/bin\/python3" -m venv/);
});

test('Python older than 3.10 is never selected', async () => {
  const { probe } = probeFrom({ python3: { ok: true, version: '3.9.6', missing: [] } });
  const result = await locatePython({ repositoryRoot: ROOT, env: {}, platform: 'darwin', probe, exists: () => false, uvAvailable: () => false });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no-python');
  assert.match(result.message, /3\.10\+/);
});

test('supportedVersion compares major and minor numerically', () => {
  assert.equal(supportedVersion('3.10.0'), true);
  assert.equal(supportedVersion('3.9.18'), false);
  assert.equal(supportedVersion('4.0'), true);
  assert.equal(supportedVersion(''), false);
});
