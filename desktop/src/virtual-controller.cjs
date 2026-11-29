// Desktop-side lifecycle for the LAN phone-controller bridge. The bridge is a
// separate Node process bound to 0.0.0.0:<free-port>; only loopback player URLs
// from the app can start it, and the invite secret is read from a 0600 file.
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const START_TIMEOUT_MS = 6000;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function createControllerManager({
  repositoryRoot,
  userDataPath = null,
  spawnImpl = spawn,
  fetchImpl = globalThis.fetch,
  timeoutMs = START_TIMEOUT_MS,
} = {}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required');
  const sessionFile = path.join(userDataPath || os.tmpdir(), 'gc-virtual-controller-session.json');
  const servicePath = path.join(repositoryRoot, 'desktop', 'virtual-controller', 'service.cjs');
  let child = null;

  function readSession() {
    try { return JSON.parse(fs.readFileSync(sessionFile, 'utf8')); } catch { return null; }
  }

  async function stop() {
    const session = readSession();
    if (child && !child.killed) {
      child.kill('SIGTERM');
      child = null;
    } else if (session?.pid && Number.isInteger(session.pid)) {
      try { process.kill(session.pid, 'SIGTERM'); } catch { /* already gone */ }
    }
    try { fs.unlinkSync(sessionFile); } catch { /* already gone */ }
    return true;
  }

  async function start(url) {
    let parsed;
    try { parsed = new URL(String(url)); } catch { throw new Error('A player URL is required.'); }
    if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
      throw new Error('Only a loopback player URL can be shared with a phone.');
    }
    await stop();
    const port = await freePort();
    const args = [servicePath, '--endpoint', `${parsed.protocol}//${parsed.hostname}:${parsed.port}/`,
      '--port', String(port), '--session-file', sessionFile];
    const logFile = path.join(path.dirname(sessionFile), 'gc-virtual-controller.log');
    const fd = fs.openSync(logFile, 'w');
    try {
      // In Electron, process.execPath is the Electron binary; RUN_AS_NODE
      // makes it a plain Node interpreter for this dependency-free service.
      child = spawnImpl(process.execPath, args, {
        cwd: repositoryRoot, stdio: ['ignore', fd, fd], windowsHide: true,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      });
    } finally {
      fs.closeSync(fd);
    }
    child.once('error', () => { child = null; });
    child.once('exit', () => { if (child) child = null; });
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const session = readSession();
      if (session?.joinUrl && session?.pid) return session;
      if (child && child.exitCode !== null) throw new Error('The controller service exited before it was ready. Check the log next to the session file.');
      await sleep(50);
    }
    await stop();
    throw new Error('The controller service did not become ready in time.');
  }

  async function health() {
    const session = readSession();
    if (!session?.healthUrl || typeof fetchImpl !== 'function') return { available: Boolean(session) };
    try {
      const response = await fetchImpl(session.healthUrl, { signal: AbortSignal.timeout(2000) });
      return { available: response.ok, body: await response.json() };
    } catch {
      return { available: false };
    }
  }

  return Object.freeze({ start, stop, health, sessionFile, servicePath });
}

module.exports = { createControllerManager, freePort };
