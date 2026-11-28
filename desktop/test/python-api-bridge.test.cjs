const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { createPythonApiTransport } = require('../src/python-api-bridge.cjs');

const repositoryRoot = path.resolve(__dirname, '../..');
const configPath = path.join(repositoryRoot, 'gamecomposer.yml');

test('bridge runs the real Python API and returns its validated project configuration', async () => {
  const transport = createPythonApiTransport({ repositoryRoot });
  const output = await transport.invoke({ operation: 'config', configPath });
  const config = JSON.parse(output);

  assert.equal(typeof config.name, 'string');
  assert.ok(Object.keys(config.services).length > 0);
});

test('bridge reports Python API validation failures to its caller', async () => {
  const transport = createPythonApiTransport({ repositoryRoot });
  await assert.rejects(
    transport.invoke({ operation: 'unknown', configPath }),
    /Unknown action: unknown/,
  );
});
