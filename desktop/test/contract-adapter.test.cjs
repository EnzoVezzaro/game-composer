const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createPythonApiTransport } = require('../src/python-api-bridge.cjs');

const repositoryRoot = path.resolve(__dirname, '../..');
const transport = createPythonApiTransport({ repositoryRoot });

test('desktop bridge describes a manifest through the shared Python API', async () => {
  const raw = await transport.invoke({
    operation: 'config',
    configPath: path.join(repositoryRoot, 'gamecomposer.yml'),
  });
  const config = JSON.parse(raw);
  assert.equal(config.name, 'color-arcade');
  assert.ok(config.services.nes);
});

test('desktop bridge rejects operations outside the lifecycle API', async () => {
  await assert.rejects(
    transport.invoke({ operation: 'invalid-action', configPath: path.join(repositoryRoot, 'gamecomposer.yml') }),
    /Unknown action: invalid-action/,
  );
});

test('desktop bridge surfaces manifest validation failures', async () => {
  await assert.rejects(
    transport.invoke({ operation: 'config', configPath: path.join(repositoryRoot, 'missing-gamecomposer.yml') }),
    /No such file|cannot open/i,
  );
});
