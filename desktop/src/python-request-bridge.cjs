const path = require('node:path');
const { spawn } = require('node:child_process');
const REQUEST_CALL = [
  'import sys',
  'from gamecomposer.api import request_json',
  'print(request_json(sys.argv[1], sys.argv[2]))',
].join('\n');

function createPythonRequestTransport({ repositoryRoot, pythonExecutable = process.env.GAMECOMPOSER_PYTHON || 'python3', spawnProcess = spawn, extraEnv = {} }) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  return Object.freeze({ invoke(operation, payload = {}) {
    if (typeof operation !== 'string' || !operation) return Promise.reject(new TypeError('operation is required'));
    return new Promise((resolve, reject) => {
      const child = spawnProcess(pythonExecutable, ['-c', REQUEST_CALL, operation, JSON.stringify(payload)], {
        cwd: repositoryRoot, env: { ...process.env, ...extraEnv, PYTHONPATH: [repositoryRoot, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = ''; let stderr = '';
      child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; if (Buffer.byteLength(stdout) > 4 * 1024 * 1024) child.kill('SIGTERM'); });
      child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
      child.once('error', reject);
      child.once('close', code => {
        if (code !== 0) return reject(new Error(stderr.trim() || `Python API exited with code ${code}`));
        try { resolve(JSON.parse(stdout.trim())); } catch (error) { reject(new Error(`Python API returned invalid JSON: ${error.message}`)); }
      });
    });
  } });
}
module.exports = { createPythonRequestTransport };
