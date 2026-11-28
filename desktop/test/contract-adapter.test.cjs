const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createPythonApiTransport } = require('../src/python-api-bridge.cjs');
const { locatePython } = require('../src/python-locator.cjs');

const repositoryRoot = path.resolve(__dirname, '../..');
// Same discovery the app uses, so the suite passes without GAMECOMPOSER_PYTHON.
// Without a usable interpreter these tests skip and print the install command instead of failing.
let transport;
let skipReason = null;
test.before(async () => {
  const python = await locatePython({ repositoryRoot });
  if (!python.ok) {
    skipReason = `no usable Python for the bridge tests. ${python.message}`;
    return;
  }
  transport = createPythonApiTransport({ repositoryRoot, pythonExecutable: python.executable });
});

test('desktop bridge describes a manifest through the shared Python API', async (t) => {
  if (skipReason) return t.skip(skipReason);
  const raw = await transport.invoke({
    operation: 'config',
    configPath: path.join(repositoryRoot, 'gamecomposer.yml'),
  });
  const config = JSON.parse(raw);
  assert.equal(config.name, 'color-arcade');
  assert.ok(config.services.nes);
});

test('desktop bridge rejects operations outside the lifecycle API', async (t) => {
  if (skipReason) return t.skip(skipReason);
  await assert.rejects(
    transport.invoke({ operation: 'invalid-action', configPath: path.join(repositoryRoot, 'gamecomposer.yml') }),
    /Unknown action: invalid-action/,
  );
});

test('desktop bridge surfaces manifest validation failures', async (t) => {
  if (skipReason) return t.skip(skipReason);
  await assert.rejects(
    transport.invoke({ operation: 'config', configPath: path.join(repositoryRoot, 'missing-gamecomposer.yml') }),
    /No such file|cannot open/i,
  );
});

test('desktop bridge passes service names through to the shared Python API', async (t) => {
  if (skipReason) return t.skip(skipReason);
  const raw = await transport.invoke({
    operation: 'config',
    configPath: path.join(repositoryRoot, 'templates/10-console-duo/gamecomposer.yml'),
    services: ['nes'],
  });
  assert.deepEqual(Object.keys(JSON.parse(raw).services), ['nes']);
  await assert.rejects(
    transport.invoke({ operation: 'config', configPath: path.join(repositoryRoot, 'gamecomposer.yml'), services: ['--flag'] }),
    /Service names must be manifest service ids/,
  );
});
