const { spawn } = require('node:child_process');
const path = require('node:path');

const OPERATIONS = new Set(['up', 'down', 'status']);
const PYTHON_BRIDGE = String.raw`
import json, sys
from pathlib import Path
from gamecomposer.api import execute
request = json.load(sys.stdin)
operation = request["operation"]
config_path = Path(request["configPath"]).resolve()
if operation == "config":
    result = execute(config_path, "config")
else:
    result = execute(config_path, operation)
sys.stdout.write(str(result))
`;

function createContractAdapter({ projectRoot, python = process.env.GAME_COMPOSER_PYTHON || 'python3' }) {
  const root = path.resolve(projectRoot);
  return Object.freeze({
    async describeContract(configPath) {
      const raw = await invokePython({ operation: 'config', configPath }, root, python);
      return JSON.parse(raw);
    },
    async runLifecycle(request) {
      if (!request || !OPERATIONS.has(request.operation)) {
        throw new TypeError('Lifecycle operation must be up, down, or status.');
      }
      if (request.signal?.aborted) throw new Error('Lifecycle operation cancelled.');
      const configPath = request.configPath || path.join(request.projectDirectory || root, 'gamecomposer.yml');
      return invokePython({ operation: request.operation, configPath }, root, python, request.signal);
    },
  });
}

function invokePython(request, projectRoot, python, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ['-c', PYTHON_BRIDGE], {
      cwd: projectRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
      signal,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || `Game Composer Python API exited with code ${code}.`));
    });
    child.stdin.end(JSON.stringify(request));
  });
}

module.exports = { createContractAdapter, invokePython };
