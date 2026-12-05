// Detected facts for the Settings view: what the app would actually use when
// no override is set. Kiri lookup mirrors gamecomposer/runtime.py `_kiri()`
// (override, PATH, then the fixed install locations) so the panel and the
// sandbox runtime agree. Every probe is bounded and never throws: a missing
// tool comes back as { ok: false, reason } so the panel can say why.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { pythonEnvironment } = require('./python-environment.cjs');

const PROBE_TIMEOUT_MS = 8_000;

function kiriCandidates({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  const list = [];
  const exe = platform === 'win32' ? 'kiri.exe' : 'kiri';
  for (const dir of String(env.PATH || '').split(path.delimiter).filter(Boolean)) list.push({ executable: path.join(dir, exe), source: 'PATH' });
  list.push({ executable: path.join(home, '.kiri', 'bin', 'kiri'), source: '~/.kiri/bin' });
  list.push({ executable: '/Applications/Kiri.app/Contents/MacOS/kiri', source: 'Kiri.app' });
  list.push({ executable: '/usr/local/bin/kiri', source: '/usr/local/bin' });
  list.push({ executable: '/usr/bin/kiri', source: '/usr/bin' });
  return list;
}

function isFile(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

function run(executable, args, { env = process.env, timeout = PROBE_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    execFile(executable, args, { env, timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error?.code, stdout: String(stdout || ''), stderr: String(stderr || ''), message: error?.message });
    });
  });
}

// `kiri version --format '{{json .}}'` is the docker-compatible version call;
// the Kiri release is the "Kiri" server component.
function parseKiriVersion(stdout) {
  try {
    const data = JSON.parse(String(stdout).trim().split(/\r?\n/).pop());
    const components = Array.isArray(data?.Server?.Components) ? data.Server.Components : [];
    const kiri = components.find((part) => part && part.Name === 'Kiri');
    return {
      version: typeof kiri?.Version === 'string' ? kiri.Version : '',
      engine: typeof data?.Server?.Version === 'string' ? data.Server.Version : '',
      server: data?.Server ? true : false,
    };
  } catch {
    return { version: '', engine: '', server: false };
  }
}

function socketFor({ override = '', env = process.env, home = os.homedir(), isSocket = defaultIsSocket } = {}) {
  if (override) return { path: override, source: 'override', exists: isSocket(override) };
  const host = String(env.DOCKER_HOST || '');
  if (host.startsWith('unix://')) {
    const file = host.slice('unix://'.length);
    return { path: file, source: 'DOCKER_HOST', exists: isSocket(file) };
  }
  const file = path.join(home, '.kiri', 'run', 'docker.sock');
  if (isSocket(file)) return { path: file, source: '~/.kiri/run', exists: true };
  return { path: '', source: '', exists: false };
}

function defaultIsSocket(file) {
  try { return fs.statSync(file).isSocket(); } catch { return false; }
}

async function locateKiri({
  override = '', socketOverride = '', env = process.env, home = os.homedir(), platform = process.platform,
  exists = isFile, runner = run, isSocket = defaultIsSocket,
} = {}) {
  const socket = socketFor({ override: socketOverride, env, home, isSocket });
  const candidates = override ? [{ executable: override, source: 'override' }] : kiriCandidates({ env, home, platform });
  const found = candidates.find((candidate) => exists(candidate.executable));
  if (!found) {
    return Object.freeze({
      ok: false, reason: override ? 'override-missing' : 'not-found', executable: override || '', source: override ? 'override' : '',
      version: '', socket: socket.path, socketSource: socket.source, socketExists: socket.exists,
    });
  }
  const childEnv = socket.source === 'override' ? { ...env, DOCKER_HOST: `unix://${socket.path}` } : env;
  const result = await runner(found.executable, ['version', '--format', '{{json .}}'], { env: childEnv });
  const parsed = parseKiriVersion(result.stdout);
  const ok = Boolean(parsed.version || parsed.server);
  return Object.freeze({
    ok,
    reason: ok ? '' : 'no-daemon',
    detail: ok ? '' : (result.stderr.trim().split(/\r?\n/)[0] || result.message || ''),
    executable: found.executable,
    source: found.source,
    version: parsed.version,
    engine: parsed.engine,
    socket: socket.path,
    socketSource: socket.source,
    socketExists: socket.exists,
  });
}

// What the Python package resolves on its own (registry index, data and
// cache folders). Uses the interpreter the runtime check already chose.
const PYTHON_FACTS_SCRIPT = [
  'import json',
  'from gamecomposer.registry import Registry, DEFAULT_INDEX_URL, cache_dir, data_dir',
  'r = Registry()',
  'print(json.dumps({"registryUrl": r.index_url, "defaultRegistryUrl": DEFAULT_INDEX_URL, "cacheDir": str(cache_dir()), "dataDir": str(data_dir())}))',
].join('\n');

async function pythonFacts({ executable, repositoryRoot, env = process.env, runner = run } = {}) {
  if (!executable) return Object.freeze({ ok: false, reason: 'no-python' });
  const childEnv = pythonEnvironment(repositoryRoot, env);
  const result = await runner(executable, ['-c', PYTHON_FACTS_SCRIPT], { env: childEnv });
  try {
    const data = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
    return Object.freeze({ ok: true, ...data });
  } catch {
    return Object.freeze({ ok: false, reason: 'probe-failed', detail: result.stderr.trim().split(/\r?\n/).pop() || result.message || '' });
  }
}

async function gitRevision({ repositoryRoot, runner = run } = {}) {
  const result = await runner('git', ['-C', repositoryRoot, 'rev-parse', '--short', 'HEAD']);
  const sha = result.ok ? result.stdout.trim() : '';
  return /^[0-9a-f]{4,40}$/.test(sha) ? sha : '';
}

module.exports = { kiriCandidates, parseKiriVersion, socketFor, locateKiri, pythonFacts, gitRevision, PYTHON_FACTS_SCRIPT };
