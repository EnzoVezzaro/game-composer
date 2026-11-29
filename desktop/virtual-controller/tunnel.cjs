// cloudflared quick-tunnel lifecycle (https://<words>.trycloudflare.com, no
// account, no login). Kitty starts it only after the user clicks "Phone
// controller", points it at the loopback pad server and nothing else, and
// stops it on close, disconnect, game exit, expiry or app quit.
//
// Readiness is deliberately strict (measured, see docs/VIRTUAL-CONTROLLER-TUNNEL.md):
// cloudflared prints the URL before the edge registers the connection, and the
// DNS record shows up seconds later. A phone that resolves the name too early
// caches NXDOMAIN and the link looks dead for minutes. So the QR code is shown
// only after (1) "Registered tunnel connection", (2) the name resolves on a
// public resolver and (3) a request through the edge reaches our own server.
'use strict';

const { spawn } = require('node:child_process');
const dns = require('node:dns');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

const URL_RE = /https:\/\/([a-z0-9-]+\.trycloudflare\.com)/;
const REGISTERED_RE = /Registered tunnel connection/;
const DEFAULT_CANDIDATES = ['/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared', '/usr/bin/cloudflared'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findCloudflared({ env = process.env, exists = fs.existsSync, candidates = DEFAULT_CANDIDATES } = {}) {
  if (env.KITTY_CLOUDFLARED) return exists(env.KITTY_CLOUDFLARED) ? env.KITTY_CLOUDFLARED : null;
  for (const candidate of candidates) if (exists(candidate)) return candidate;
  for (const dir of String(env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
    if (exists(candidate)) return candidate;
  }
  return null;
}

function parseTunnelHost(text) {
  const match = URL_RE.exec(String(text || ''));
  return match ? match[1] : null;
}

function publicResolve(host) {
  const resolver = new dns.promises.Resolver({ timeout: 2000, tries: 1 });
  resolver.setServers(['1.1.1.1', '1.0.0.1']);
  return resolver.resolve4(host).then((list) => list[0] || null, () => null);
}

// GET https://<host><path> pinned to a known IP, so this check never touches
// (and never poisons) the system resolver.
function probeThroughEdge(host, ip, probePath, expectHeader) {
  return new Promise((resolve) => {
    const req = https.get({
      host: ip, servername: host, path: probePath, headers: { Host: host, 'User-Agent': 'kitty-tunnel-check' },
      timeout: 5000,
    }, (res) => {
      res.resume();
      resolve(res.statusCode === 204 && res.headers[expectHeader.toLowerCase()] === '1');
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

function createQuickTunnel({
  port,
  cloudflaredPath = findCloudflared(),
  spawnImpl = spawn,
  resolveImpl = publicResolve,
  probeImpl = probeThroughEdge,
  readyPath = '/__kitty_ready',
  readyHeader = 'X-Kitty-Pad',
  timeoutMs = 45_000,
  pidFile = null,
  onHost = () => {},
  log = () => {},
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new TypeError('port is required');
  let child = null;
  let host = null;
  let output = '';
  let state = 'idle';
  const exitListeners = new Set();
  let configFile = null;

  function cleanupFiles() {
    for (const file of [configFile, pidFile]) {
      if (!file) continue;
      try { fs.unlinkSync(file); } catch { /* already gone */ }
    }
    configFile = null;
  }

  async function start() {
    if (state !== 'idle') throw new Error(`tunnel already ${state}`);
    if (!cloudflaredPath) throw Object.assign(new Error('cloudflared is not installed. Install it (brew install cloudflared) or use the local-network controller.'), { code: 'NO_CLOUDFLARED' });
    state = 'starting';
    const t0 = Date.now();
    // An empty config keeps a user's ~/.cloudflared/config.yml (named tunnels,
    // ingress rules) from changing what this quick tunnel exposes.
    configFile = path.join(os.tmpdir(), `kitty-quick-tunnel-${process.pid}-${port}.yml`);
    fs.writeFileSync(configFile, '{}\n', { mode: 0o600 });
    child = spawnImpl(cloudflaredPath, ['tunnel', '--no-autoupdate', '--config', configFile,
      '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (pidFile && child.pid) fs.writeFileSync(pidFile, JSON.stringify({ pid: child.pid, port }) + '\n', { mode: 0o600 });
    const onData = (chunk) => {
      output = (output + chunk.toString()).slice(-16_384);
      if (!host) { host = parseTunnelHost(output); if (host) onHost(host); }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.once('exit', (code, signal) => {
      const wasState = state;
      state = 'stopped';
      child = null;
      cleanupFiles();
      for (const listener of exitListeners) listener({ code, signal, unexpected: wasState === 'ready' || wasState === 'starting' });
    });
    child.once('error', () => { /* surfaced through exit or the readiness timeout */ });

    const deadline = t0 + timeoutMs;
    const fail = async (message) => { await stop(); throw new Error(message); };
    while (Date.now() < deadline && !(host && REGISTERED_RE.test(output))) {
      if (state === 'stopped') throw new Error('cloudflared exited before the tunnel was ready.');
      await sleep(100);
    }
    if (!host || !REGISTERED_RE.test(output)) return fail('The tunnel did not register in time. Check your internet connection.');
    const timings = { registeredMs: Date.now() - t0 };
    let ip = null;
    while (Date.now() < deadline && state === 'starting') {
      ip = await resolveImpl(host);
      if (ip) break;
      await sleep(750);
    }
    if (!ip) return fail('The tunnel address did not appear in public DNS in time.');
    timings.dnsMs = Date.now() - t0;
    let ok = false;
    while (Date.now() < deadline && state === 'starting') {
      ok = await probeImpl(host, ip, readyPath, readyHeader);
      if (ok) break;
      await sleep(750);
    }
    if (!ok) return fail('The tunnel did not reach the controller service in time.');
    timings.readyMs = Date.now() - t0;
    state = 'ready';
    log(`tunnel ready in ${timings.readyMs} ms`);
    return { host, url: `https://${host}`, timings };
  }

  async function stop() {
    const running = child;
    if (!running) { state = state === 'idle' ? 'idle' : 'stopped'; cleanupFiles(); return true; }
    state = 'stopping';
    const exited = new Promise((resolve) => running.once('exit', resolve));
    try { running.kill('SIGTERM'); } catch { /* already gone */ }
    const done = await Promise.race([exited.then(() => true), sleep(3000).then(() => false)]);
    if (!done) {
      try { running.kill('SIGKILL'); } catch { /* already gone */ }
      await Promise.race([exited, sleep(1000)]);
    }
    cleanupFiles();
    return true;
  }

  return Object.freeze({
    start, stop,
    onExit(listener) { exitListeners.add(listener); return () => exitListeners.delete(listener); },
    get state() { return state; },
    get host() { return host; },
    get pid() { return child?.pid ?? null; },
  });
}

function isCloudflaredPid(pid) {
  try {
    const name = require('node:child_process').execFileSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8' });
    return /cloudflared/.test(name);
  } catch { return false; }
}

// Kill a cloudflared left behind by a crashed previous run. Only a pid from
// our own pid file, and only if that pid is still a cloudflared process.
function reapStaleTunnel(pidFile, { kill = process.kill.bind(process), isTunnel = isCloudflaredPid } = {}) {
  let record = null;
  try { record = JSON.parse(fs.readFileSync(pidFile, 'utf8')); } catch { return false; }
  try { fs.unlinkSync(pidFile); } catch { /* already gone */ }
  if (!Number.isInteger(record?.pid) || !isTunnel(record.pid)) return false;
  try { kill(record.pid, 'SIGTERM'); return true; } catch { return false; }
}

module.exports = { createQuickTunnel, findCloudflared, parseTunnelHost, publicResolve, probeThroughEdge, reapStaleTunnel, URL_RE };
