// Finds a Python interpreter that can run the Game Composer package.
// Order: GAMECOMPOSER_PYTHON, the repository .venv, then python3 / python on PATH.
// Each candidate is probed; the first one with every required module wins.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const REQUIRED_MODULES = Object.freeze(['yaml', 'jsonschema', 'gamecomposer']);
const PROBE_TIMEOUT_MS = 10_000;

// Prints a JSON object; never raises, so a broken interpreter still reports what is missing.
const PROBE_SCRIPT = [
  'import importlib, json, sys',
  'missing = []',
  `for name in ${JSON.stringify(REQUIRED_MODULES)}:`,
  '    try:',
  '        importlib.import_module(name)',
  '    except Exception:',
  '        missing.append(name)',
  'print(json.dumps({"version": sys.version.split()[0], "missing": missing}))',
].join('\n');

const PACKAGE_NAMES = Object.freeze({ yaml: 'PyYAML', jsonschema: 'jsonschema', gamecomposer: 'game-composer' });

function venvPython(repositoryRoot, platform) {
  return platform === 'win32'
    ? path.join(repositoryRoot, '.venv', 'Scripts', 'python.exe')
    : path.join(repositoryRoot, '.venv', 'bin', 'python');
}

function candidateList({ repositoryRoot, env = process.env, platform = process.platform, override = '' }) {
  const list = [];
  // A Settings override is tried first; when it cannot run the package the
  // usual order still applies, so a bad path never strands the app.
  if (override) list.push({ executable: override, source: 'Settings override', mustExist: true });
  if (env.GAMECOMPOSER_PYTHON) list.push({ executable: env.GAMECOMPOSER_PYTHON, source: 'GAMECOMPOSER_PYTHON' });
  list.push({ executable: venvPython(repositoryRoot, platform), source: 'repository .venv', mustExist: true });
  if (platform !== 'win32') list.push({ executable: 'python3', source: 'PATH' });
  list.push({ executable: 'python', source: 'PATH' });
  return list;
}

function defaultProbe(executable, { repositoryRoot, env }) {
  return new Promise((resolve) => {
    const childEnv = {
      ...env,
      PYTHONPATH: [repositoryRoot, env.PYTHONPATH].filter(Boolean).join(path.delimiter),
    };
    execFile(executable, ['-c', PROBE_SCRIPT], { env: childEnv, timeout: PROBE_TIMEOUT_MS, windowsHide: true }, (error, stdout) => {
      if (error && !stdout) {
        resolve({ ok: false, reason: error.code === 'ENOENT' ? 'not found' : error.message });
        return;
      }
      try {
        const parsed = JSON.parse(String(stdout).trim().split(/\r?\n/).pop());
        resolve({ ok: true, version: parsed.version, missing: Array.isArray(parsed.missing) ? parsed.missing : [] });
      } catch {
        resolve({ ok: false, reason: 'unreadable probe output' });
      }
    });
  });
}

function installCommand({ repositoryRoot, hasUv }) {
  const cd = `cd "${repositoryRoot}"`;
  return hasUv
    ? `${cd} && uv venv && uv pip install -e .`
    : `${cd} && python3 -m venv .venv && .venv/bin/python -m pip install -e .`;
}

function missingDepsMessage({ executable, missing, command }) {
  const packages = missing.map((name) => PACKAGE_NAMES[name] ?? name).join(', ');
  return `Python at ${executable} is missing ${packages}. Run this once, then press Check again: ${command}`;
}

function hasCommand(name, env) {
  const dirs = String(env.PATH || '').split(path.delimiter).filter(Boolean);
  return dirs.some((dir) => {
    try { return fs.statSync(path.join(dir, name)).isFile(); } catch { return false; }
  });
}

/**
 * Resolves to { ok: true, executable, source, version } or
 * { ok: false, reason: 'missing-deps' | 'no-python', message, command, executable?, missing? }.
 */
async function locatePython({
  repositoryRoot,
  env = process.env,
  platform = process.platform,
  probe = defaultProbe,
  exists = fs.existsSync,
  uvAvailable = () => hasCommand(platform === 'win32' ? 'uv.exe' : 'uv', env),
  override = '',
} = {}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  const command = installCommand({ repositoryRoot, hasUv: uvAvailable() });
  let firstIncomplete = null;
  for (const candidate of candidateList({ repositoryRoot, env, platform, override })) {
    if (candidate.mustExist && !exists(candidate.executable)) continue;
    const result = await probe(candidate.executable, { repositoryRoot, env });
    if (!result.ok) continue;
    if (result.missing.length === 0) {
      return Object.freeze({ ok: true, executable: candidate.executable, source: candidate.source, version: result.version });
    }
    firstIncomplete ??= { ...candidate, ...result };
  }
  if (firstIncomplete) {
    return Object.freeze({
      ok: false,
      reason: 'missing-deps',
      executable: firstIncomplete.executable,
      source: firstIncomplete.source,
      missing: Object.freeze([...firstIncomplete.missing]),
      command,
      message: missingDepsMessage({ executable: firstIncomplete.executable, missing: firstIncomplete.missing, command }),
    });
  }
  return Object.freeze({
    ok: false,
    reason: 'no-python',
    command,
    message: `No Python 3.10+ interpreter was found. Install Python, then run: ${command}`,
  });
}

module.exports = { locatePython, candidateList, installCommand, missingDepsMessage, REQUIRED_MODULES, PROBE_SCRIPT };
