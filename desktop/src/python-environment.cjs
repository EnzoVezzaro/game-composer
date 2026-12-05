const path = require('node:path');

function pythonEnvironment(repositoryRoot, env = process.env, overrides = {}) {
  return {
    ...env,
    ...overrides,
    PYTHONPATH: [repositoryRoot, env.PYTHONPATH].filter(Boolean).join(path.delimiter),
    // Python imports the bundled source from the signed app's Resources.
    PYTHONDONTWRITEBYTECODE: '1',
  };
}

module.exports = { pythonEnvironment };
