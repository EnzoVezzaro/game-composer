const { contextBridge } = require('electron');
const { createContractAdapter } = require('./contract-adapter.cjs');

// The host injects the eventual contract object and lifecycle runner here.
// Both are absent in this scaffold until their owning packages are available.
const adapter = createContractAdapter(undefined, undefined);

contextBridge.exposeInMainWorld('gameComposerDesktop', {
  contractStatus: 'UNVERIFIED',
  describeContract: () => adapter.describeContract(),
  runLifecycle: (...args) => adapter.runLifecycle(...args),
});
