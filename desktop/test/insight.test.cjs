const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {
  createInsight, createHostSampler, locateKiri, runKiri, classify, parsePlayerUrl, parseMemUsage, parseLabels, MANAGED_LABEL,
} = require('../src/insight.cjs');
const { NOW, ID_A, ID_B, ID_C, ID_D, fakeKiri, fakeHost } = require('./helpers/kiri-fixture.cjs');

const make = (options = {}) => {
  const kiri = fakeKiri(options);
  const insight = createInsight({ kiriPath: '/bin/kiri', run: kiri.run, now: () => NOW, hostSampler: fakeHost() });
  return { insight, calls: kiri.calls };
};

test('snapshot reads real sandbox state, stats and engine info from Kiri', async () => {
  const { insight, calls } = make();
  const snap = await insight.snapshot();
  assert.deepEqual(snap.engine, { reachable: true, error: null, version: '0.2.2', apiVersion: '27.5.1', cpuCount: 2, memoryTotalBytes: 8 * 1024 ** 3 });
  assert.deepEqual(snap.totals, { running: 2, stopped: 1, error: 1, other: 0 });
  assert.deepEqual(snap.sandboxes.map((s) => s.status), ['running', 'running', 'error', 'stopped']);
  const [a] = snap.sandboxes;
  assert.equal(a.id, ID_A);
  assert.equal(a.name, 'nes-url-homebrew');
  assert.equal(a.template, '01-nes-url-homebrew');
  assert.equal(a.service, 'nes');
  assert.equal(a.url, 'http://127.0.0.1:51310/');
  assert.equal(a.uptimeMs, 6 * 60 * 1000);
  assert.equal(a.cpuPercent, 1.5);
  assert.equal(a.memoryBytes, 12 * 1024 ** 2);
  assert.equal(a.memoryLimitBytes, 256 * 1024 ** 2);
  assert.equal(snap.sandboxMemoryBytes, 12 * 1024 ** 2 + 1024 ** 3);
  // Only managed containers are listed, and stats are only asked for running ones.
  const ps = calls.find((args) => args[0] === 'ps');
  assert.ok(ps.includes(`label=${MANAGED_LABEL}`));
  const stats = calls.find((args) => args[0] === 'stats');
  assert.deepEqual(stats.slice(4).sort(), [ID_A, ID_B].sort());
});

test('stopped and errored sandboxes never report running-only fields', async () => {
  const { insight } = make();
  const snap = await insight.snapshot();
  const stopped = snap.sandboxes.find((s) => s.id === ID_C);
  const failed = snap.sandboxes.find((s) => s.id === ID_D);
  for (const sandbox of [stopped, failed]) {
    assert.equal(sandbox.url, null);
    assert.equal(sandbox.uptimeMs, null);
    assert.equal(sandbox.cpuPercent, null);
    assert.equal(sandbox.memoryBytes, null);
  }
  assert.equal(failed.error, 'exited with code 2');
  assert.deepEqual(snap.recentErrors, [{ source: 'gba-demo', message: 'exited with code 2', at: Date.parse('2026-11-28T18:05:00Z') }]);
});

test('a container without a name label is named by its container name', async () => {
  const { containers } = require('./helpers/kiri-fixture.cjs');
  const legacy = containers.map((c) => {
    const { ['gamecomposer.name']: _drop, ...rest } = c.labels;
    return { ...c, labels: rest };
  });
  const { insight } = make({ list: legacy });
  const snap = await insight.snapshot();
  assert.deepEqual(snap.sandboxes.filter((s) => s.status === 'running').map((s) => s.name).sort(), ['gc-60bfb2764493-nes', 'gc-60bfb2764493_2-nes']);
});

test('missing stats become null (shown as n/a), never invented', async () => {
  const { insight } = make({ statsFail: true });
  const snap = await insight.snapshot();
  const running = snap.sandboxes.filter((s) => s.status === 'running');
  assert.equal(running.length, 2);
  for (const sandbox of running) {
    assert.equal(sandbox.cpuPercent, null);
    assert.equal(sandbox.memoryBytes, null);
  }
  assert.equal(snap.sandboxMemoryBytes, null);
});

test('an unreachable engine reports no sandboxes and records the error with time', async () => {
  const { insight } = make({ failWith: 'Cannot connect to the Kiri daemon' });
  const snap = await insight.snapshot();
  assert.equal(snap.engine.reachable, false);
  assert.match(snap.engine.error, /Cannot connect/);
  assert.deepEqual(snap.sandboxes, []);
  assert.deepEqual(snap.totals, { running: 0, stopped: 0, error: 0, other: 0 });
  assert.equal(snap.recentErrors.length, 1);
  assert.equal(snap.recentErrors[0].source, 'Kiri engine');
  assert.equal(snap.recentErrors[0].at, NOW);
});

test('a missing Kiri binary is reported as unreachable, not as an exception', async () => {
  const insight = createInsight({ kiriPath: null, now: () => NOW, hostSampler: fakeHost() });
  const snap = await insight.snapshot();
  assert.equal(snap.engine.reachable, false);
  assert.match(snap.engine.error, /Kiri CLI was not found/);
});

test('stop, down and logs touch only the one container id they are given', async () => {
  const { insight, calls } = make();
  await insight.stop(ID_A);
  await insight.down(ID_B);
  await insight.logs(ID_C);
  assert.deepEqual(calls, [['stop', ID_A], ['stop', ID_B], ['rm', ID_B], ['logs', '--tail', '200', ID_C]]);
  assert.throws(() => insight.stop('gc-nes; rm -rf /'), /container id/);
  assert.throws(() => insight.stop(''), /container id/);
});

test('classify maps Kiri states; SIGTERM/SIGKILL exits are a normal stop', () => {
  assert.equal(classify({ Status: 'running', Running: true }), 'running');
  assert.equal(classify({ Status: 'exited', ExitCode: 0 }), 'stopped');
  assert.equal(classify({ Status: 'exited', ExitCode: 143 }), 'stopped');
  assert.equal(classify({ Status: 'exited', ExitCode: 137 }), 'stopped');
  assert.equal(classify({ Status: 'exited', ExitCode: 1 }), 'error');
  assert.equal(classify({ Status: 'exited', ExitCode: 0, OOMKilled: true }), 'error');
  assert.equal(classify({ Status: 'dead' }), 'error');
  assert.equal(classify({ Status: 'created' }), 'created');
  assert.equal(classify({ Status: 'restarting', Restarting: true }), 'restarting');
  assert.equal(classify(undefined), 'unknown');
});

test('parsers handle Kiri ps/stats strings', () => {
  assert.equal(parsePlayerUrl('127.0.0.1:51382->8084/tcp'), 'http://127.0.0.1:51382/');
  assert.equal(parsePlayerUrl('0.0.0.0:9000->80/tcp, :::9000->80/tcp'), 'http://127.0.0.1:9000/');
  assert.equal(parsePlayerUrl(''), null);
  assert.deepEqual(parseMemUsage('12.5MiB / 512MiB'), { used: Math.round(12.5 * 1024 ** 2), limit: 512 * 1024 ** 2 });
  assert.deepEqual(parseMemUsage('--'), { used: null, limit: null });
  assert.deepEqual(parseLabels('a=1,b=x=y'), { a: '1', b: 'x=y' });
});

test('host sampler reports CPU from deltas and real memory', () => {
  let times = { user: 100, nice: 0, sys: 0, idle: 100, irq: 0 };
  const fakeOs = { cpus: () => [{ times }], totalmem: () => 1000, freemem: () => 250 };
  const sample = createHostSampler({ osModule: fakeOs, platform: 'darwin' });
  const first = sample();
  assert.equal(first.cpuPercent, null);
  assert.equal(first.memoryIncludesCache, true);
  assert.equal(createHostSampler({ osModule: fakeOs, platform: 'linux' })().memoryIncludesCache, false);
  times = { user: 150, nice: 0, sys: 0, idle: 150, irq: 0 }; // +50 busy, +50 idle
  const second = sample();
  assert.equal(second.cpuPercent, 50);
  assert.equal(second.memoryUsedBytes, 750);
  assert.equal(second.memoryTotalBytes, 1000);
});

test('locateKiri honours GAMECOMPOSER_KIRI, then PATH, then known install paths', () => {
  assert.equal(locateKiri({ env: { GAMECOMPOSER_KIRI: '/custom/kiri' } }), '/custom/kiri');
  const onPath = path.join('/opt/bin', 'kiri');
  assert.equal(locateKiri({ env: { PATH: '/opt/bin' }, exists: (p) => p === onPath }), onPath);
  assert.equal(locateKiri({ env: { PATH: '' }, home: '/h', exists: (p) => p === '/h/.kiri/bin/kiri' }), '/h/.kiri/bin/kiri');
  assert.equal(locateKiri({ env: {}, exists: () => false }), null);
});

test('runKiri passes a timeout and wraps CLI failures', async () => {
  let options;
  const ok = await runKiri('/bin/kiri', ['ps'], { timeoutMs: 1234, exec: (bin, args, opts, cb) => { options = opts; cb(null, 'out', ''); } });
  assert.equal(ok, 'out');
  assert.equal(options.timeout, 1234);
  await assert.rejects(
    runKiri('/bin/kiri', ['ps'], { exec: (bin, args, opts, cb) => cb(Object.assign(new Error('boom'), { code: 1 }), '', 'daemon down') }),
    (error) => error.code === 'KIRI_FAILED' && /kiri ps failed: daemon down/.test(error.message),
  );
  await assert.rejects(
    runKiri('/nope/kiri', ['ps'], { exec: (bin, args, opts, cb) => cb(Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }), '', '') }),
    (error) => error.code === 'KIRI_NOT_FOUND',
  );
});
