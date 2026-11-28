// runtime-facts.cjs: Kiri path/version/socket and Python-side folders the
// Settings view shows when no override is set.
const test = require('node:test');
const assert = require('node:assert/strict');
const facts = require('../src/runtime-facts.cjs');

const VERSION_JSON = JSON.stringify({ Client: { Version: '29.7.2' }, Server: { Version: '27.5.1', Components: [{ Name: 'Engine', Version: '27.5.1' }, { Name: 'Kiri', Version: '0.2.2' }] } });

test('parseKiriVersion reads the Kiri server component, tolerates junk', () => {
  assert.deepEqual(facts.parseKiriVersion(VERSION_JSON), { version: '0.2.2', engine: '27.5.1', server: true });
  assert.deepEqual(facts.parseKiriVersion('not json'), { version: '', engine: '', server: false });
});

test('candidate order mirrors gamecomposer/runtime.py _kiri()', () => {
  const list = facts.kiriCandidates({ env: { PATH: '/a:/b' }, home: '/h', platform: 'darwin' });
  assert.deepEqual(list.map((c) => c.executable), ['/a/kiri', '/b/kiri', '/h/.kiri/bin/kiri', '/Applications/Kiri.app/Contents/MacOS/kiri', '/usr/local/bin/kiri', '/usr/bin/kiri']);
});

test('locateKiri: found on ~/.kiri/bin with version and default socket', async () => {
  const calls = [];
  const kiri = await facts.locateKiri({
    env: { PATH: '/nope' }, home: '/h', platform: 'darwin',
    exists: (file) => file === '/h/.kiri/bin/kiri',
    isSocket: (file) => file === '/h/.kiri/run/docker.sock',
    runner: async (exe, args) => { calls.push([exe, ...args]); return { ok: true, stdout: VERSION_JSON, stderr: '' }; },
  });
  assert.equal(kiri.ok, true);
  assert.equal(kiri.executable, '/h/.kiri/bin/kiri');
  assert.equal(kiri.source, '~/.kiri/bin');
  assert.equal(kiri.version, '0.2.2');
  assert.equal(kiri.socket, '/h/.kiri/run/docker.sock');
  assert.equal(kiri.socketSource, '~/.kiri/run');
  assert.deepEqual(calls[0], ['/h/.kiri/bin/kiri', 'version', '--format', '{{json .}}']);
});

test('locateKiri: DOCKER_HOST socket, override path, missing and silent daemon', async () => {
  const fromHost = await facts.locateKiri({ env: { PATH: '/bin', DOCKER_HOST: 'unix:///tmp/k.sock' }, home: '/h', exists: (f) => f === '/bin/kiri', isSocket: () => true, runner: async () => ({ ok: true, stdout: VERSION_JSON, stderr: '' }) });
  assert.equal(fromHost.socket, '/tmp/k.sock');
  assert.equal(fromHost.socketSource, 'DOCKER_HOST');

  let env = null;
  const override = await facts.locateKiri({ override: '/opt/kiri', socketOverride: '/s.sock', env: {}, home: '/h', exists: (f) => f === '/opt/kiri', isSocket: () => false, runner: async (_e, _a, o) => { env = o.env; return { ok: true, stdout: VERSION_JSON, stderr: '' }; } });
  assert.equal(override.source, 'override');
  assert.equal(override.socketSource, 'override');
  assert.equal(env.DOCKER_HOST, 'unix:///s.sock');

  const missing = await facts.locateKiri({ env: { PATH: '' }, home: '/h', exists: () => false, isSocket: () => false, runner: async () => assert.fail('must not run') });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'not-found');
  const badOverride = await facts.locateKiri({ override: '/gone', env: {}, home: '/h', exists: () => false, isSocket: () => false });
  assert.equal(badOverride.reason, 'override-missing');

  const silent = await facts.locateKiri({ env: { PATH: '/bin' }, home: '/h', exists: (f) => f === '/bin/kiri', isSocket: () => false, runner: async () => ({ ok: false, stdout: '', stderr: 'Cannot connect to the Kiri daemon\nmore' }) });
  assert.equal(silent.ok, false);
  assert.equal(silent.reason, 'no-daemon');
  assert.equal(silent.executable, '/bin/kiri');
  assert.equal(silent.detail, 'Cannot connect to the Kiri daemon');
});

test('pythonFacts parses the probe and reports failures', async () => {
  let seen = null;
  const ok = await facts.pythonFacts({ executable: '/py', repositoryRoot: '/repo', env: { PYTHONPATH: '/x' }, runner: async (exe, args, o) => { seen = { exe, args, o }; return { ok: true, stdout: '{"registryUrl":"https://r/index.json","defaultRegistryUrl":"https://r/index.json","cacheDir":"/c","dataDir":"/d"}\n', stderr: '' }; } });
  assert.equal(ok.ok, true);
  assert.equal(ok.dataDir, '/d');
  assert.equal(seen.exe, '/py');
  assert.match(seen.o.env.PYTHONPATH, /^\/repo/);
  const bad = await facts.pythonFacts({ executable: '/py', repositoryRoot: '/repo', runner: async () => ({ ok: false, stdout: '', stderr: 'ModuleNotFoundError: yaml' }) });
  assert.deepEqual({ ok: bad.ok, reason: bad.reason, detail: bad.detail }, { ok: false, reason: 'probe-failed', detail: 'ModuleNotFoundError: yaml' });
  assert.equal((await facts.pythonFacts({})).reason, 'no-python');
});
