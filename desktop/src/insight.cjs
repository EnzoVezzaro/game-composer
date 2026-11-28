// Read-only system insight for the menu bar item: asks Kiri (Docker-compatible
// CLI) which Game Composer sandboxes exist, what state they are in and what
// they use. Nothing here invents a value: a field Kiri does not report is null
// and the UI shows "n/a".
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const MANAGED_LABEL = 'gamecomposer.managed=true';
const DEFAULT_TIMEOUT_MS = 5_000;
const MAX_BUFFER = 4 * 1024 * 1024;
const RECENT_ERROR_LIMIT = 3;
// SIGTERM/SIGKILL exits come from `kiri stop`; they are a normal stop, not a crash.
const CLEAN_EXIT_CODES = new Set([0, 137, 143]);
const CONTAINER_ID = /^[a-f0-9]{12,64}$/;

function locateKiri({ env = process.env, exists = fs.existsSync, home = os.homedir() } = {}) {
  if (env.GAMECOMPOSER_KIRI) return env.GAMECOMPOSER_KIRI;
  const dirs = String(env.PATH ?? '').split(path.delimiter).filter(Boolean);
  const candidates = [
    ...dirs.map((dir) => path.join(dir, 'kiri')),
    path.join(home, '.kiri/bin/kiri'),
    '/Applications/Kiri.app/Contents/MacOS/kiri',
    '/usr/local/bin/kiri',
    '/usr/bin/kiri',
  ];
  return candidates.find((candidate) => exists(candidate)) ?? null;
}

function runKiri(binary, args, { timeoutMs = DEFAULT_TIMEOUT_MS, exec = execFile } = {}) {
  return new Promise((resolve, reject) => {
    if (!binary) {
      const error = new Error('Kiri CLI was not found. Install Kiri or set GAMECOMPOSER_KIRI.');
      error.code = 'KIRI_NOT_FOUND';
      reject(error);
      return;
    }
    exec(binary, args, { timeout: timeoutMs, maxBuffer: MAX_BUFFER, windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        const detail = String(stderr || '').trim() || error.message;
        const wrapped = new Error(`kiri ${args[0]} failed: ${detail}`);
        wrapped.code = error.code === 'ENOENT' ? 'KIRI_NOT_FOUND' : 'KIRI_FAILED';
        reject(wrapped);
        return;
      }
      resolve(String(stdout));
    });
  });
}

function parseJsonLines(text) {
  return String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line));
}

function parseInspect(text) {
  const trimmed = String(text).trim();
  if (!trimmed) return [];
  const data = JSON.parse(trimmed);
  return Array.isArray(data) ? data : [data];
}

function parseLabels(value) {
  if (value && typeof value === 'object') return { ...value };
  const labels = {};
  for (const pair of String(value ?? '').split(',')) {
    const index = pair.indexOf('=');
    if (index > 0) labels[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return labels;
}

// "127.0.0.1:51310->8080/tcp, ..." -> first loopback player URL.
function parsePlayerUrl(ports) {
  const match = /(127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0):(\d+)->\d+\/tcp/.exec(String(ports ?? ''));
  if (!match) return null;
  const host = match[1] === '0.0.0.0' ? '127.0.0.1' : match[1];
  return `http://${host}:${match[2]}/`;
}

function validTime(value) {
  const ms = Date.parse(value ?? '');
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

function classify(state) {
  const status = String(state?.Status ?? '').toLowerCase();
  if (state?.Running || status === 'running') return state?.Paused ? 'paused' : 'running';
  if (status === 'restarting' || state?.Restarting) return 'restarting';
  if (status === 'dead' || state?.Dead || state?.OOMKilled || state?.Error) return 'error';
  if (status === 'created') return 'created';
  if (status === 'paused') return 'paused';
  if (status === 'exited') {
    return CLEAN_EXIT_CODES.has(Number(state?.ExitCode)) ? 'stopped' : 'error';
  }
  return status || 'unknown';
}

function errorMessage(state) {
  if (state?.Error) return String(state.Error);
  if (state?.OOMKilled) return 'killed: out of memory';
  if (state?.Dead) return 'container is dead';
  return `exited with code ${state?.ExitCode ?? 'unknown'}`;
}

function parsePercent(value) {
  const number = Number.parseFloat(String(value ?? '').replace('%', ''));
  return Number.isFinite(number) ? number : null;
}

const UNIT = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4 };

function parseBytes(value) {
  const match = /^\s*([\d.]+)\s*([a-z]+)\s*$/i.exec(String(value ?? ''));
  if (!match) return null;
  const factor = UNIT[match[2].toLowerCase()];
  const number = Number.parseFloat(match[1]);
  return factor && Number.isFinite(number) ? Math.round(number * factor) : null;
}

// "12.29MiB / 256MiB" -> { used, limit } in bytes.
function parseMemUsage(value) {
  const [used, limit] = String(value ?? '').split('/');
  return { used: parseBytes(used), limit: parseBytes(limit) };
}

function buildSandbox(row, info, stats, now) {
  const labels = parseLabels(info?.Config?.Labels ?? row.Labels);
  const state = info?.State ?? { Status: row.State };
  const status = classify(state);
  const startedAt = status === 'running' ? validTime(state.StartedAt) : null;
  const finishedAt = validTime(state.FinishedAt);
  const memory = stats ? parseMemUsage(stats.MemUsage) : { used: null, limit: null };
  const containerName = String(row.Names ?? info?.Name ?? '').replace(/^\//, '');
  const service = labels['gamecomposer.service'] ?? null;
  return Object.freeze({
    id: String(row.ID ?? info?.Id ?? '').slice(0, 64),
    container: containerName,
    // Containers created before names existed carry no name label; their
    // container name is the only thing that tells two of them apart.
    name: labels['gamecomposer.name'] ?? containerName,
    service,
    template: labels['gamecomposer.template'] ?? null,
    instance: labels['gamecomposer.instance'] ?? null,
    manifest: labels['gamecomposer.manifest'] ?? null,
    project: labels['gamecomposer.project'] ?? null,
    status,
    startedAt,
    finishedAt,
    uptimeMs: startedAt ? Math.max(0, now - startedAt) : null,
    cpuPercent: status === 'running' && stats ? parsePercent(stats.CPUPerc) : null,
    memoryBytes: status === 'running' ? memory.used : null,
    memoryLimitBytes: status === 'running' ? memory.limit : null,
    url: status === 'running' ? parsePlayerUrl(row.Ports) : null,
    error: status === 'error' ? errorMessage(state) : null,
  });
}

// Running first, then by status, name and instance number.
function compareSandboxes(a, b) {
  if (a.status !== b.status) {
    if (a.status === 'running') return -1;
    if (b.status === 'running') return 1;
    return a.status.localeCompare(b.status);
  }
  return a.name.localeCompare(b.name) || (Number(a.instance) || 0) - (Number(b.instance) || 0);
}

function sampleCpuTimes(cpus) {
  return cpus.reduce((total, cpu) => {
    const t = cpu.times;
    total.idle += t.idle;
    total.all += t.user + t.nice + t.sys + t.idle + t.irq;
    return total;
  }, { idle: 0, all: 0 });
}

function createHostSampler({ osModule = os, platform = process.platform } = {}) {
  let previous = null;
  return function sample() {
    const current = sampleCpuTimes(osModule.cpus());
    let cpuPercent = null;
    if (previous && current.all > previous.all) {
      const busy = 1 - (current.idle - previous.idle) / (current.all - previous.all);
      cpuPercent = Math.round(Math.min(1, Math.max(0, busy)) * 1000) / 10;
    }
    previous = current;
    const total = osModule.totalmem();
    return Object.freeze({
      cpuCount: osModule.cpus().length,
      cpuPercent,
      memoryTotalBytes: total,
      memoryUsedBytes: total - osModule.freemem(),
      memoryIncludesCache: platform === 'darwin',
    });
  };
}

function summarize(sandboxes) {
  const counts = { running: 0, stopped: 0, error: 0, other: 0 };
  for (const sandbox of sandboxes) {
    if (sandbox.status in counts) counts[sandbox.status] += 1; else counts.other += 1;
  }
  return Object.freeze(counts);
}

function createInsight({
  kiriPath = locateKiri(),
  run = runKiri,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = () => Date.now(),
  hostSampler = createHostSampler(),
} = {}) {
  const errors = new Map();
  let engineError = null;
  const kiri = (args) => run(kiriPath, args, { timeoutMs });

  function remember(key, entry) {
    if (!errors.has(key)) errors.set(key, entry);
  }

  function recentErrors(sandboxes) {
    const live = new Set(sandboxes.filter((s) => s.status === 'error').map((s) => `sandbox:${s.id}`));
    for (const key of errors.keys()) {
      if (key.startsWith('sandbox:') && !live.has(key)) errors.delete(key);
    }
    const list = [...errors.values()];
    if (engineError) list.push(engineError);
    return list.sort((a, b) => b.at - a.at).slice(0, RECENT_ERROR_LIMIT);
  }

  async function engine() {
    const [versionText, infoText] = await Promise.all([
      kiri(['version', '--format', '{{json .Server}}']),
      kiri(['info', '--format', '{{json .}}']).catch(() => null),
    ]);
    const server = JSON.parse(versionText.trim() || 'null') ?? {};
    const kiriComponent = (server.Components ?? []).find((c) => c.Name === 'Kiri');
    let info = null;
    try { info = infoText ? JSON.parse(infoText.trim()) : null; } catch { info = null; }
    return {
      version: kiriComponent?.Version ?? null,
      apiVersion: server.Version ?? null,
      cpuCount: Number.isFinite(info?.NCPU) ? info.NCPU : null,
      memoryTotalBytes: Number.isFinite(info?.MemTotal) ? info.MemTotal : null,
    };
  }

  async function snapshot() {
    const at = now();
    const host = hostSampler();
    let engineInfo;
    let rows;
    try {
      [engineInfo, rows] = await Promise.all([
        engine(),
        kiri(['ps', '-a', '--no-trunc', '--filter', `label=${MANAGED_LABEL}`, '--format', '{{json .}}']).then(parseJsonLines),
      ]);
    } catch (error) {
      engineError ??= { source: 'Kiri engine', message: error.message, at };
      errors.clear();
      return Object.freeze({
        at,
        engine: Object.freeze({ reachable: false, error: error.message, version: null, apiVersion: null, cpuCount: null, memoryTotalBytes: null }),
        host,
        sandboxes: Object.freeze([]),
        totals: summarize([]),
        sandboxMemoryBytes: null,
        recentErrors: Object.freeze(recentErrors([])),
      });
    }
    engineError = null;
    const ids = rows.map((row) => String(row.ID)).filter((id) => CONTAINER_ID.test(id));
    const running = rows.filter((row) => String(row.State).toLowerCase() === 'running').map((row) => String(row.ID)).filter((id) => CONTAINER_ID.test(id));
    const [inspected, statsRows] = await Promise.all([
      ids.length ? kiri(['container', 'inspect', '--format', 'json', ...ids]).then(parseInspect).catch(() => []) : [],
      running.length ? kiri(['stats', '--no-stream', '--format', '{{json .}}', ...running]).then(parseJsonLines).catch(() => []) : [],
    ]);
    const byId = (list, field) => new Map(list.map((item) => [String(item[field] ?? ''), item]));
    const infoById = byId(inspected, 'Id');
    const statsById = byId(statsRows, 'Container');
    const lookup = (map, id) => map.get(id) ?? [...map.entries()].find(([key]) => key && (key.startsWith(id) || id.startsWith(key)))?.[1];
    const sandboxes = rows
      .map((row) => buildSandbox(row, lookup(infoById, String(row.ID)), lookup(statsById, String(row.ID)), at))
      .sort(compareSandboxes);
    for (const sandbox of sandboxes) {
      if (sandbox.status === 'error') {
        remember(`sandbox:${sandbox.id}`, { source: sandbox.name, message: sandbox.error, at: sandbox.finishedAt ?? at });
      }
    }
    const memoryValues = sandboxes.filter((s) => s.status === 'running').map((s) => s.memoryBytes);
    const sandboxMemoryBytes = memoryValues.length && memoryValues.every((v) => v !== null)
      ? memoryValues.reduce((sum, v) => sum + v, 0)
      : (memoryValues.length ? null : 0);
    return Object.freeze({
      at,
      engine: Object.freeze({ reachable: true, error: null, ...engineInfo }),
      host,
      sandboxes: Object.freeze(sandboxes),
      totals: summarize(sandboxes),
      sandboxMemoryBytes,
      recentErrors: Object.freeze(recentErrors(sandboxes)),
    });
  }

  function requireId(id) {
    if (!CONTAINER_ID.test(String(id))) throw new TypeError('A Kiri container id is required.');
    return String(id);
  }

  return Object.freeze({
    snapshot,
    kiriPath,
    // Direct, single-container actions. The app may wire richer lifecycle
    // handlers instead; these only ever touch the one id they are given.
    stop: (id) => kiri(['stop', requireId(id)]),
    down: async (id) => {
      const target = requireId(id);
      await kiri(['stop', target]);
      return kiri(['rm', target]);
    },
    logs: (id) => kiri(['logs', '--tail', '200', requireId(id)]),
  });
}

module.exports = {
  createInsight,
  createHostSampler,
  locateKiri,
  runKiri,
  classify,
  parsePlayerUrl,
  parseMemUsage,
  parseBytes,
  parseLabels,
  parseJsonLines,
  summarize,
  MANAGED_LABEL,
};
