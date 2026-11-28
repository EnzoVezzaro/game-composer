const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createContractAdapter } = require('../src/contract-adapter.cjs');

const root = path.resolve(__dirname, '../..');
const adapter = createContractAdapter({ projectRoot: root });

test('describes a manifest through the shared Python API', async () => {
  const config = await adapter.describeContract(path.join(root, 'gamecomposer.yml'));
  assert.equal(config.name, 'color-arcade');
  assert.ok(config.services.nes);
});

test('rejects operations outside the SDK lifecycle contract', async () => {
  await assert.rejects(adapter.runLifecycle({ operation: 'logs' }), /must be up, down, or status/);
});

test('surfaces Python API validation errors', async () => {
  await assert.rejects(
    adapter.describeContract(path.join(root, 'missing-gamecomposer.yml')),
    /No such file|cannot open/i,
  );
});
