const path = require('node:path');
const { spawn } = require('node:child_process');

const PYTHON_API_CALL = [
  'import sys',
  'from gamecomposer.api import execute',
  'try:',
  '    print(execute(sys.argv[1], sys.argv[2]))',
  'except Exception as error:',
  '    print(f"{type(error).__name__}: {error}", file=sys.stderr)',
  '    raise SystemExit(1)',
].join('\n');

function createPythonApiTransport({
  repositoryRoot,
  pythonExecutable = process.env.GAMECOMPOSER_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'),
}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');

  return Object.freeze({
    invoke(request) {
      const configPath = request.configPath ?? path.join(request.projectDirectory ?? process.cwd(), 'gamecomposer.yml');
      const projectDirectory = request.projectDirectory ?? path.dirname(configPath);
      const env = {
        ...process.env,
        PYTHONPATH: [repositoryRoot, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
      };

      return new Promise((resolve, reject) => {
        const child = spawn(pythonExecutable, ['-c', PYTHON_API_CALL, configPath, request.operation], {
          cwd: projectDirectory,
          env,
          signal: request.signal,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
        child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
        child.once('error', reject);
        child.once('close', (code) => {
          if (code === 0) resolve(stdout.trim());
          else reject(new Error((stderr || stdout || `Python API exited with code ${code}`).trim()));
        });
      });
    },
  });
}

module.exports = { createPythonApiTransport };
