const path = require('node:path');
const { spawn } = require('node:child_process');

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const MAX_REQUEST_TIMEOUT_MS = 120_000;
const KILL_GRACE_MS = 2_000;
const MAX_OUTPUT_BYTES = 1024 * 1024;

// The import sits inside the try block so a missing package is reported as one
// "Type: message" line instead of a traceback.
// argv: config path ('' for ls), operation, JSON options {instance, newInstance}, services...
const PYTHON_API_CALL = [
  'import json, sys',
  'try:',
  '    from gamecomposer.api import execute',
  '    options = json.loads(sys.argv[3])',
  '    extra = {}',
  '    if options.get("instance"): extra["instance"] = options["instance"]',
  '    if options.get("newInstance"): extra["new_instance"] = True',
  '    print(execute(sys.argv[1] or None, sys.argv[2], tuple(sys.argv[4:]), **extra))',
  'except Exception as error:',
  '    print(f"{type(error).__name__}: {error}", file=sys.stderr)',
  '    raise SystemExit(1)',
].join('\n');

const ERROR_CODES = Object.freeze({
  SPAWN_FAILED: 'PYTHON_API_SPAWN_FAILED',
  ABORTED: 'PYTHON_API_ABORTED',
  TIMEOUT: 'PYTHON_API_TIMEOUT',
  OUTPUT_LIMIT: 'PYTHON_API_OUTPUT_LIMIT',
  TERMINATED: 'PYTHON_API_TERMINATED',
  MODULE_UNAVAILABLE: 'PYTHON_API_MODULE_UNAVAILABLE',
  CONFIG_NOT_FOUND: 'PYTHON_API_CONFIG_NOT_FOUND',
  PERMISSION_DENIED: 'PYTHON_API_PERMISSION_DENIED',
  UNKNOWN_OPERATION: 'PYTHON_API_UNKNOWN_OPERATION',
  INVALID_REQUEST: 'PYTHON_API_INVALID_REQUEST',
  OPERATION_FAILED: 'PYTHON_API_OPERATION_FAILED',
  LIFECYCLE_FAILED: 'PYTHON_API_LIFECYCLE_FAILED',
});

const SERVICE_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/;
const INSTANCE_ID = /^[a-z0-9]{1,16}$/;

// RuntimeError_ is Game Composer's historical custom exception name.
const PYTHON_ERROR_LINE = /^([A-Za-z_][\w.]*(?:Error|Exception|Exit|Interrupt|Warning)_?):\s?(.*)$/;

function parsePythonError(stderr) {
  const lines = stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const match = PYTHON_ERROR_LINE.exec(lines[index]);
    if (match) return { type: match[1].split('.').pop(), message: match[2] };
  }
  return null;
}

function codeForPythonError({ type, message }) {
  if (type === 'ModuleNotFoundError' || type === 'ImportError') return ERROR_CODES.MODULE_UNAVAILABLE;
  if (/\b(jsonschema|PyYAML|yaml) is required\b/i.test(message)) return ERROR_CODES.MODULE_UNAVAILABLE;
  if (type === 'FileNotFoundError') return ERROR_CODES.CONFIG_NOT_FOUND;
  if (type === 'PermissionError') return ERROR_CODES.PERMISSION_DENIED;
  if (type === 'ValueError' && /^unknown (action|operation)\b/i.test(message)) return ERROR_CODES.UNKNOWN_OPERATION;
  if (type === 'ValueError' || type === 'TypeError' || type === 'KeyError') return ERROR_CODES.INVALID_REQUEST;
  return ERROR_CODES.OPERATION_FAILED;
}

function bridgeError(code, message, extra = {}) {
  const { cause, ...fields } = extra;
  const error = new Error(message, cause ? { cause } : undefined);
  error.code = code;
  return Object.assign(error, fields);
}

function mapExit({ operation, code, signal, stdout, stderr }) {
  const detail = (stderr || stdout).trim();
  const base = { operation, exitCode: code, signal, stderr: stderr.trim() };
  if (code === null) {
    return bridgeError(
      ERROR_CODES.TERMINATED,
      `Python API operation "${operation}" was terminated by signal ${signal ?? 'unknown'}${detail ? `: ${detail}` : '.'}`,
      base,
    );
  }
  const reason = `exited with code ${code}`;
  const pythonError = code === 1 ? parsePythonError(stderr) : null;
  if (pythonError) {
    return bridgeError(
      codeForPythonError(pythonError),
      `Python API operation "${operation}" ${reason}: ${pythonError.type}: ${pythonError.message}`,
      { ...base, pythonErrorType: pythonError.type, pythonErrorMessage: pythonError.message },
    );
  }
  return bridgeError(
    ERROR_CODES.LIFECYCLE_FAILED,
    `Python API operation "${operation}" ${reason}${detail ? `: ${detail}` : '.'}`,
    base,
  );
}

function validateTimeout(value, name, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new RangeError(`${name} must be an integer from 1 to ${max}.`);
  }
  return value;
}

function createPythonApiTransport({
  repositoryRoot,
  pythonExecutable = process.env.GAMECOMPOSER_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'),
  requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
  killGraceMs = KILL_GRACE_MS,
  maxOutputBytes = MAX_OUTPUT_BYTES,
  spawnProcess = spawn,
  extraEnv = {},
}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  validateTimeout(requestTimeoutMs, 'requestTimeoutMs', MAX_REQUEST_TIMEOUT_MS);
  validateTimeout(killGraceMs, 'killGraceMs', MAX_REQUEST_TIMEOUT_MS);
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 1) {
    throw new RangeError('maxOutputBytes must be a positive integer.');
  }

  return Object.freeze({
    invoke(request) {
      if (!request || typeof request.operation !== 'string' || request.operation.length === 0) {
        return Promise.reject(new TypeError('Python API operation is required.'));
      }
      const { operation } = request;
      const services = request.services ?? [];
      if (!Array.isArray(services) || !services.every((name) => typeof name === 'string' && SERVICE_NAME.test(name))) {
        return Promise.reject(new TypeError('Service names must be manifest service ids.'));
      }
      if (request.instance !== undefined && (typeof request.instance !== 'string' || !INSTANCE_ID.test(request.instance))) {
        return Promise.reject(new TypeError('Instance ids are 1-16 lowercase letters or digits.'));
      }
      const options = JSON.stringify({
        ...(request.instance ? { instance: request.instance } : {}),
        ...(request.newInstance === true ? { newInstance: true } : {}),
      });
      let timeoutMs = requestTimeoutMs;
      if (request.timeoutMs !== undefined) {
        try {
          // A request may shorten the transport bound but never exceed it.
          timeoutMs = validateTimeout(request.timeoutMs, 'request.timeoutMs', requestTimeoutMs);
        } catch (error) {
          return Promise.reject(error);
        }
      }

      const listing = operation === 'ls';
      const configPath = listing ? '' : request.configPath ?? path.join(request.projectDirectory ?? process.cwd(), 'gamecomposer.yml');
      const projectDirectory = request.projectDirectory ?? (listing ? repositoryRoot : path.dirname(configPath));
      const env = {
        ...process.env,
        ...extraEnv,
        PYTHONPATH: [repositoryRoot, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
      };

      return new Promise((resolve, reject) => {
        let settled = false;
        let stdout = '';
        let stderr = '';
        let outputBytes = 0;
        let timeout;
        let killTimer;
        let child;

        const stopChild = () => {
          if (!child || (child.exitCode !== null && child.exitCode !== undefined)) return;
          child.kill('SIGTERM');
          killTimer = setTimeout(() => { child.kill('SIGKILL'); }, killGraceMs);
          killTimer.unref?.();
        };
        const finish = (callback, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          callback(value);
        };
        const fail = (error) => {
          finish(reject, error);
        };

        try {
          child = spawnProcess(pythonExecutable, ['-c', PYTHON_API_CALL, configPath, operation, options, ...services], {
            cwd: projectDirectory,
            env,
            signal: request.signal,
            stdio: ['ignore', 'pipe', 'pipe'],
          });
        } catch (error) {
          fail(bridgeError(
            error.code ?? ERROR_CODES.SPAWN_FAILED,
            `Unable to start Python API executable "${pythonExecutable}": ${error.message}`,
            { cause: error, operation },
          ));
          return;
        }

        const collect = (stream) => (chunk) => {
          if (settled) return;
          outputBytes += Buffer.byteLength(chunk);
          if (outputBytes > maxOutputBytes) {
            fail(bridgeError(
              ERROR_CODES.OUTPUT_LIMIT,
              `Python API operation "${operation}" exceeded the ${maxOutputBytes}-byte output limit.`,
              { operation },
            ));
            stopChild();
            return;
          }
          if (stream === 'stdout') stdout += chunk; else stderr += chunk;
        };
        child.stdout.setEncoding('utf8').on('data', collect('stdout'));
        child.stderr.setEncoding('utf8').on('data', collect('stderr'));

        timeout = setTimeout(() => {
          fail(bridgeError(
            ERROR_CODES.TIMEOUT,
            `Python API request timed out after ${timeoutMs} ms (${operation}).`,
            { operation, timeoutMs },
          ));
          stopChild();
        }, timeoutMs);

        child.once('error', (error) => {
          if (error.name === 'AbortError') {
            fail(bridgeError(ERROR_CODES.ABORTED, `Python API request was cancelled (${operation}).`, { cause: error, operation }));
            return;
          }
          fail(bridgeError(
            error.code ?? ERROR_CODES.SPAWN_FAILED,
            `Unable to run Python API executable "${pythonExecutable}": ${error.message}`,
            { cause: error, operation },
          ));
        });
        child.once('close', (code, signal) => {
          clearTimeout(killTimer);
          if (code === 0) {
            finish(resolve, stdout.trim());
            return;
          }
          fail(mapExit({ operation, code, signal, stdout, stderr }));
        });
      });
    },
  });
}

module.exports = {
  createPythonApiTransport,
  parsePythonError,
  DEFAULT_REQUEST_TIMEOUT_MS,
  MAX_REQUEST_TIMEOUT_MS,
  ERROR_CODES,
};
