function createContractAdapter(contractObject, lifecycleRunner) {
  return Object.freeze({
    describeContract() {
      return contractObject;
    },

    async runLifecycle(...args) {
      if (typeof lifecycleRunner !== 'function') {
        throw new Error('Lifecycle runner is not connected to a verified SDK contract.');
      }

      return lifecycleRunner(contractObject, ...args);
    },
  });
}

module.exports = { createContractAdapter };
