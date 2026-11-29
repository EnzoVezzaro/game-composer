// Finds a Python interpreter that can run the Game Composer package.
// Order: GAMECOMPOSER_PYTHON, the repository .venv, then python3 / python on PATH.
// A packaged app (Kitty.app) has no repository .venv: it tries the Kitty
// Python environment (~/.kitty/python) instead, and after PATH the Homebrew
// locations, because an app opened from Finder gets a minimal PATH.
// Each candidate is probed; the first Python 3.10+ with every required module wins.
// The gamecomposer module itself always comes from repositoryRoot on PYTHONPATH
// (the bundled source in a packaged app), so only PyYAML and jsonschema must be installed.
const fs = require('node:fs');
const os = require('node:os');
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
// Same pins as pyproject.toml [project].dependencies.
const RUNTIME_REQUIREMENTS = Object.freeze(['PyYAML>=6,<7', 'jsonschema>=4.18,<5']);
const MIN_VERSION = Object.freeze([3, 10]);
const HOMEBREW_PYTHONS = Object.freeze(['/opt/homebrew/bin/python3', '/usr/local/bin/python3']);

function kittyEnvironment(home = os.homedir()) {
  return path.join(home, '.kitty', 'python');
}

function envPython(directory, platform) {
  return platform === 'win32' ? path.join(directory, 'Scripts', 'python.exe') : path.join(directory, 'bin', 'python');
}

function supportedVersion(version) {
  const [major, minor] = String(version || '').split('.').map(Number);
  if (!Number.isInteger(major) || !Number.isInteger(minor)) return false;
  return major > MIN_VERSION[0] || (major === MIN_VERSION[0] && minor >= MIN_VERSION[1]);
}

function venvPython(repositoryRoot, platform) {
  return envPython(path.join(repositoryRoot, '.venv'), platform);
}

function candidateList({ repositoryRoot, env = process.env, platform = process.platform, override = '', packaged = false, home = os.homedir() }) {
  const list = [];
  // A Settings override is tried first; when it cannot run the package the
  // usual order still applies, so a bad path never strands the app.
  if (override) list.push({ executable: override, source: 'Settings override', mustExist: true });
  if (env.GAMECOMPOSER_PYTHON) list.push({ executable: env.GAMECOMPOSER_PYTHON, source: 'GAMECOMPOSER_PYTHON' });
  if (packaged) list.push({ executable: envPython(kittyEnvironment(home), platform), source: 'Kitty Python environment', mustExist: true });
  else list.push({ executable: venvPython(repositoryRoot, platform), source: 'repository .venv', mustExist: true });
  if (platform !== 'win32') list.push({ executable: 'python3', source: 'PATH' });
  list.push({ executable: 'python', source: 'PATH' });
  if (packaged && platform === 'darwin') {
    for (const executable of HOMEBREW_PYTHONS) list.push({ executable, source: 'Homebrew', mustExist: true });
  }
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

function installCommand({ repositoryRoot, hasUv, packaged = false, home = os.homedir(), platform = process.platform, basePython = 'python3' }) {
  if (packaged) {
    // The app bundle is read-only to pip; install the two dependencies into ~/.kitty/python.
    // basePython is a detected 3.10+ interpreter when there is one: under Finder's PATH
    // a bare python3 is the macOS 3.9 stub.
    const target = kittyEnvironment(home);
    const python = envPython(target, platform);
    const requirements = RUNTIME_REQUIREMENTS.map((spec) => `"${spec}"`).join(' ');
    const base = basePython === 'python3' ? basePython : `"${basePython}"`;
    return hasUv
      ? `uv venv --python ">=3.10" "${target}" && uv pip install --python "${python}" ${requirements}`
      : `${base} -m venv "${target}" && "${python}" -m pip install ${requirements}`;
  }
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
  packaged = false,
  home = os.homedir(),
} = {}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  const hasUv = uvAvailable();
  const command = installCommand({ repositoryRoot, hasUv, packaged, home, platform });
  let firstIncomplete = null;
  const seen = new Set();
  for (const candidate of candidateList({ repositoryRoot, env, platform, override, packaged, home })) {
    if (seen.has(candidate.executable)) continue;
    seen.add(candidate.executable);
    if (candidate.mustExist && !exists(candidate.executable)) continue;
    const result = await probe(candidate.executable, { repositoryRoot, env });
    if (!result.ok) continue;
    // macOS ships /usr/bin/python3 3.9, which cannot import the package: skip it.
    if (!supportedVersion(result.version)) continue;
    if (result.missing.length === 0) {
      return Object.freeze({ ok: true, executable: candidate.executable, source: candidate.source, version: result.version });
    }
    firstIncomplete ??= { ...candidate, ...result };
  }
  if (firstIncomplete) {
    const fixCommand = packaged
      ? installCommand({ repositoryRoot, hasUv, packaged, home, platform, basePython: firstIncomplete.executable })
      : command;
    return Object.freeze({
      ok: false,
      reason: 'missing-deps',
      executable: firstIncomplete.executable,
      source: firstIncomplete.source,
      missing: Object.freeze([...firstIncomplete.missing]),
      command: fixCommand,
      message: missingDepsMessage({ executable: firstIncomplete.executable, missing: firstIncomplete.missing, command: fixCommand }),
    });
  }
  return Object.freeze({
    ok: false,
    reason: 'no-python',
    command,
    message: `No Python 3.10+ interpreter was found. Install Python, then run: ${command}`,
  });
}

module.exports = {
  locatePython, candidateList, installCommand, missingDepsMessage, supportedVersion, kittyEnvironment,
  REQUIRED_MODULES, RUNTIME_REQUIREMENTS, PROBE_SCRIPT,
};
