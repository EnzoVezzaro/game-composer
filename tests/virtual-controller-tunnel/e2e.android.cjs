// End-to-end proof for the remote phone pad over a cloudflared quick tunnel.
//
// For each engine: a throwaway Kiri sandbox -> the real Kitty app (isolated
// user-data dir, driven over CDP) -> the Phone controller entry point -> the
// modal's QR (decoded independently with macOS Vision) -> a separate headless
// Chromium with a phone viewport opening the PUBLIC https://*.trycloudflare.com
// link -> touches on the pad -> wss through Cloudflare -> Kitty main process
// -> the native player window's adapter.press() -> game frames change.
//
//   stream (templates/02, jsnes in the container): entry = Worlds row action
//   emulatorjs (templates/07, snes9x):            entry = the player overlay button
//
// Owned tunnel processes are checked during teardown. Kiri sandbox cleanup is managed separately.
// Run from the repository root: node tests/virtual-controller-tunnel/e2e.cjs
'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || '/Users/mac/.local/lib/node_modules/playwright');
const { publicResolve } = require('../../desktop/virtual-controller/tunnel.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const PYTHON = path.join(REPO, '.venv', 'bin', 'python');
const EVIDENCE = process.env.EVIDENCE_DIR || path.join(__dirname, 'evidence');
const ONLY = (process.env.ONLY || 'stream,emulatorjs').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const redact = (text) => String(text).replace(/#t=[A-Za-z0-9_-]+/g, '#t=<token>');
const cli = (args) => execFileSync(PYTHON, ['-m', 'gamecomposer.cli', ...args], { cwd: REPO, encoding: 'utf8', timeout: 240_000 });

fs.mkdirSync(EVIDENCE, { recursive: true });
const artifacts = [];
function save(name, data) {
  const file = path.join(EVIDENCE, name);
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
  fs.writeFileSync(file, buffer);
  artifacts.push({ path: path.relative(REPO, file), bytes: buffer.length, sha256: sha256(buffer) });
  return file;
}
function frameDiff(a, b) {
  return JSON.parse(execFileSync('python3', [path.join(REPO, 'tests', 'virtual-controller', 'analyze-frames.py'), a, b], { encoding: 'utf8' }));
}
function decodeQr(file) {
  const out = execFileSync('swift', [path.join(REPO, 'tests', 'virtual-controller', 'decode-qr.swift'), file], { encoding: 'utf8', timeout: 120_000 });
  return (/VALUE=(.*)/.exec(out) || [])[1] || null;
}
function cloudflaredPids() {
  try { return execFileSync('pgrep', ['-x', 'cloudflared'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).map(Number); } catch { return []; }
}
async function curlStatus(host, ip, p = '/') {
  try {
    return execFileSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '8', '--resolve', `${host}:443:${ip}`, `https://${host}${p}`], { encoding: 'utf8' }).trim();
  } catch (error) { return `curl-exit-${error.status}`; }
}
async function pollFor(fn, ms, interval = 200) { const started = Date.now(); const samples = []; while (Date.now() - started <= ms) { const value = await Promise.resolve().then(fn).catch(() => null); samples.push({ elapsedMs: Date.now() - started, value }); if (value !== null) return { value, samples, elapsedMs: Date.now() - started }; await sleep(interval); } return { value: null, samples, elapsedMs: Date.now() - started }; }
async function waitFor(fn, ms, label) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await Promise.resolve().then(fn).catch(() => null);
    if (v) return v;
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${label}`);
}
function stats(values) {
  const v = [...values].sort((a, b) => a - b);
  if (!v.length) return null;
  const q = (p) => +v[Math.min(v.length - 1, Math.floor(p * v.length))].toFixed(1);
  return { n: v.length, min: q(0), p50: q(0.5), p95: q(0.95), max: q(1), mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) };
}

// ---- app -----------------------------------------------------------------
async function launchApp(log) {
  const port = 9500 + Math.floor(Math.random() * 300);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-pad-e2e-ud-'));
  const electron = require(path.join(REPO, 'desktop', 'node_modules', 'electron'));
  const env = { ...process.env, PATH: `${path.join(REPO, '.venv', 'bin')}:${process.env.PATH}` };
  delete env.GAMECOMPOSER_DESKTOP_NO_BOOT;
  const child = spawn(electron, ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`], { cwd: path.join(REPO, 'desktop'), env, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (c) => { stderr = (stderr + c).slice(-8000); });
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 30_000, 'Electron CDP');
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0];
  const main = await waitFor(async () => context.pages().find((p) => p.url().includes('index.html')), 20_000, 'Kitty window');
  await main.waitForLoadState('load');
  log(`Kitty app pid ${child.pid}, isolated user data ${userData}`);
  return {
    main, context, child, userData,
    stderr: () => stderr,
    async playerPage(url) {
      const origin = new URL(url).origin;
      // Only the native player window has the player preload; Kitty's hidden
      // sandbox-preview window loads the same URL and must not be picked.
      return waitFor(async () => {
        for (const p of context.pages()) {
          if (!p.url().startsWith(origin)) continue;
          if (await p.evaluate(() => Boolean(window.kittyPlayerHost)).catch(() => false)) return p;
        }
        return null;
      }, 30_000, 'player window');
    },
    async close() {
      try { await browser.close(); } catch { /* gone */ }
      child.kill('SIGTERM');
      await Promise.race([new Promise((r) => child.once('exit', r)), sleep(5000)]);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      fs.rmSync(userData, { recursive: true, force: true });
    },
  };
}

async function readModal(main) {
  return main.evaluate(() => {
    const layer = document.getElementById('phone-pad-layer');
    if (!layer) return null;
    const q = (id) => document.getElementById(id);
    return { hidden: layer.hidden, state: layer.dataset.state, badge: q('phone-pad-badge')?.textContent, badgeHidden: q('phone-pad-badge')?.hidden,
      lede: q('phone-pad-lede')?.textContent, status: q('phone-pad-state')?.textContent, link: q('phone-pad-link')?.textContent, warn: q('phone-pad-warn')?.hidden === false };
  });
}

// ---- phone -----------------------------------------------------------------
const PHONE_INIT = `(() => {
  window.__SENT__ = [];
  const send = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) { try { const m = JSON.parse(data); if (m.t === 'down' || m.t === 'up') window.__SENT__.push({ b: m.b, d: m.t === 'down', n: m.n, at: Date.now() }); } catch {} return send.call(this, data); };
})();`;

async function openPhone(joinUrl, log) {
  const bundle = require('/Users/mac/.local/lib/node_modules/playwright/node_modules/playwright-core/lib/utilsBundle');
  const WebSocket = bundle.ws;
  const targets = JSON.parse(execFileSync('curl', ['-fsS', 'http://127.0.0.1:9222/json'], { encoding: 'utf8' }));
  const target = targets.find((t) => t.type === 'page' && t.url.startsWith('http'));
  if (!target) throw new Error('Android Chrome has no page target');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  let nextId = 1;
  const pending = new Map();
  socket.on('message', (raw) => { const message = JSON.parse(String(raw)); if (message.id && pending.has(message.id)) { const p = pending.get(message.id); pending.delete(message.id); message.error ? p.reject(new Error(message.error.message)) : p.resolve(message.result); } });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: PHONE_INIT });
  const evaluate = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result?.value; };
  const page = {
    evaluate: (fn) => evaluate(`(${fn.toString()})()`),
    waitForFunction: async (fn, arg, options = {}) => { const end = Date.now() + (options.timeout || 30_000); while (Date.now() < end) { const v = await evaluate(`(${fn.toString()})(${JSON.stringify(arg)})`); if (v) return v; await sleep(150); } throw new Error('timed out waiting for Android page condition'); },
    goto: async (url) => { await cdp('Page.navigate', { url }); await new Promise((resolve) => setTimeout(resolve, 300)); },
    locator: (selector) => ({ boundingBox: async () => evaluate(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`) }),
    screenshot: async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'),
  };
  const t0 = Date.now();
  await page.goto(joinUrl);
  await page.waitForFunction(() => window.__KITTY_PAD__?.state === 'connected', null, { timeout: 30_000 });
  log(`Android Chrome connected through ${new URL(joinUrl).host} in ${Date.now() - t0} ms`);
  const cdpTap = async (selector, holdMs = 100) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`missing visible controller target ${selector}`);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await sleep(holdMs);
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(80);
  };
  const screenCapture = () => execFileSync('adb', ['exec-out', 'screencap', '-p']);
  return {
    browser: { close: async () => socket.close() }, context: {}, page,
    async hold(selectors, ms) { for (const s of selectors) await cdpTap(s, ms); },
    async dpad(dir, ms) { await cdpTap(`[data-dir="${dir}"]`, ms); },
    sent: () => page.evaluate(() => window.__SENT__ || []),
    rtt: () => page.evaluate(() => window.__KITTY_PAD__?.rttSamples || []),
    screenCapture,
  };
}
const PLAYER_INSTRUMENT = `(() => {
  const s = window.KittyPlayerShell;
  if (!s || !s.adapter || s.__padWrapped) return !!(s && s.__padWrapped);
  window.__PRESS__ = [];
  const original = s.adapter.press.bind(s.adapter);
  s.adapter.press = (b, d) => { window.__PRESS__.push({ b, d, at: Date.now() }); return original(b, d); };
  s.__padWrapped = true;
  return true;
})()`;

function matchLatency(sent, pressed) {
  const used = new Set();
  const out = [];
  for (const s of sent) {
    const i = pressed.findIndex((p, k) => !used.has(k) && p.b === s.b && p.d === s.d && p.at >= s.at - 5);
    if (i >= 0) { used.add(i); out.push({ b: s.b, d: s.d, ms: pressed[i].at - s.at }); }
  }
  return out;
}

async function capture(player, name) {
  const target = player.locator('#screen, #game canvas, #game').first();
  const file = save(name, await target.screenshot());
  return file;
}

// ---- one engine --------------------------------------------------------------
async function runCase(kind, app, log, cleanup, result) {
  const isStream = kind === 'stream';
  const manifest = path.join(REPO, 'templates', isStream ? '02-nes-local-homebrew' : '07-snes-local-homebrew', 'gamecomposer.yml');
  const service = isStream ? 'nes' : 'snes';
  Object.assign(result, { kind, startedAt: now() });
  const up = cli(['-f', manifest, '--no-open', '--new', 'up', service]);
  const instance = /^instance:\s*(\S+)/m.exec(up)?.[1];
  const playerUrl = new RegExp(`${service}:\\s+started\\s+(http://\\S+)`).exec(up)?.[1];
  assert.ok(instance && playerUrl, `unexpected up output: ${up}`);
  cleanup.push(() => cli(['-f', manifest, '--no-open', '--instance', instance, 'down', service]));
  result.sandbox = { manifest: path.relative(REPO, manifest), instance, playerUrl };
  log(`${kind}: throwaway sandbox ${instance} at ${playerUrl}`);
  const { main } = app;
  const cfBefore = cloudflaredPids();
  result.cloudflaredBeforeClick = cfBefore.length;
  let clickedAt;

  if (isStream) {
    await main.click('#template-list [data-id="02-nes-local-homebrew"]');
    await main.click('#nav-sandboxes');
    const rowKey = `${manifest}#${instance}#${service}`;
    const action = `[data-focus-key="${rowKey}|phone"]`;
    await main.waitForSelector(action, { state: 'attached', timeout: 90_000 });
    assert.equal(cloudflaredPids().length, cfBefore.length, 'nothing is exposed before the click');
    await main.locator(`[data-focus-key="row:${rowKey}|menu"]`).click();
    clickedAt = Date.now();
    await main.locator(action).click();
    result.entry = 'Worlds row action: Phone controller';
  } else {
    await main.evaluate(([u]) => window.gameComposerDesktop.openSandboxUrl(u, { platform: 'snes' }), [playerUrl]);
    const player = await app.playerPage(playerUrl);
    await player.waitForLoadState('load');
    await waitFor(() => player.evaluate(() => { const b = document.getElementById('phone-controller'); return b && !b.hidden && b.dataset.kittyPad === '1'; }), 15_000, 'overlay phone button bound');
    await player.click('#phone-controller');
    const modal = await waitFor(async () => { const m = await readModal(main); return m && !m.hidden && m.state === 'idle' ? m : null; }, 10_000, 'modal from overlay');
    result.overlayModal = modal;
    assert.equal(cloudflaredPids().length, cfBefore.length, 'the overlay button alone exposes nothing');
    save(`${kind}-modal-before-click.png`, await main.locator('.phone-pad').screenshot());
    clickedAt = Date.now();
    await main.click('#phone-pad-start');
    result.entry = 'Player overlay button: Phone controller -> Create internet link';
  }

  const starting = await waitFor(async () => { const m = await readModal(main); return m?.state === 'starting' ? m : null; }, 5_000, 'starting state').catch(() => null);
  result.startingCopy = starting?.lede ?? null;
  const waiting = await waitFor(async () => { const m = await readModal(main); return m?.state === 'waiting' ? m : (m?.state === 'stopped' ? { failed: m } : null); }, 60_000, 'QR shown');
  if (waiting.failed) throw new Error(`pad failed: ${waiting.failed.lede}`);
  result.clickToQrMs = Date.now() - clickedAt;
  const joinUrl = waiting.link;
  result.connectionMode = waiting.badge === 'Public link' ? 'cloudflare-quick-tunnel' : 'lan';
  assert.match(joinUrl, /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com|http:\/\/[0-9.]+:\d+)\/#t=[A-Za-z0-9_-]{32}$/);
  assert.equal(waiting.warn, waiting.badge === 'Public link');
  result.modalWaiting = { ...waiting, link: redact(waiting.link) };
  const qrFile = path.join(os.tmpdir(), `kitty-qr-${process.pid}-${kind}.png`);
  fs.writeFileSync(qrFile, await main.locator('#phone-pad-qr').screenshot());
  let decoded;
  try { decoded = decodeQr(qrFile); } finally { fs.rmSync(qrFile, { force: true }); }
  assert.equal(decoded, joinUrl, 'QR decodes (macOS Vision) to the exact link shown');
  result.qr = { decodedMatchesLink: true, decoder: 'macOS Vision VNDetectBarcodesRequest', screenshotStored: false };
  result.cloudflaredOwnedPids = cloudflaredPids().filter((p) => !cfBefore.includes(p));
  result.cloudflaredDuringSession = result.cloudflaredOwnedPids.length;
  log(`${kind}: QR ready in ${result.clickToQrMs} ms, decoded and matches link`);

  const player = await app.playerPage(playerUrl);
  await waitFor(() => player.evaluate(PLAYER_INSTRUMENT), 15_000, 'player shell adapter');

  // Exposure checks against the live public link.
  const host = new URL(joinUrl).host;
  const ip = waiting.badge === 'Public link' ? await publicResolve(host) : null;
  if (ip) { result.exposure = {}; for (const p of ['/player.html', '/rom.nes', '/stream', '/qr', '/health', '/frame.jpg', '/vc-player.js']) result.exposure[p] = await curlStatus(host, ip, p); result.exposure['/'] = await curlStatus(host, ip, '/'); for (const p of Object.keys(result.exposure)) if (p !== '/') assert.equal(result.exposure[p], '404', `${p} not exposed`); }

  const phone = await openPhone(joinUrl, log);
  cleanup.push(() => phone.browser.close().catch(() => {}));
  result.phoneUrlAfterJoin = await phone.page.evaluate(() => location.href);
  assert.ok(!result.phoneUrlAfterJoin.includes('#t='), 'token removed from the phone address bar');
  const connected = await waitFor(async () => { const m = await readModal(main); return m?.state === 'connected' ? m : null; }, 10_000, 'connected in modal');
  result.modalConnected = connected;
  assert.match(connected.status, /^Connected:/);
  save(`${kind}-modal-connected.png`, await main.locator('.phone-pad').screenshot());
  save(`${kind}-phone-portrait.png`, await phone.page.screenshot());
  save(`${kind}-android-screen-connected.png`, await phone.screenCapture());
  const browserProfile = await phone.page.evaluate(() => ({ userAgent: navigator.userAgent, viewport: { width: innerWidth, height: innerHeight }, devicePixelRatio, face: document.body.dataset.face, shoulders: document.body.dataset.shoulders, online: navigator.onLine }));
  result.profile = Object.assign(browserProfile, { adbScreen: execFileSync('adb', ['shell', 'wm', 'size'], {encoding:'utf8'}).trim(), adbDensity: execFileSync('adb', ['shell', 'wm', 'density'], {encoding:'utf8'}).trim() });

  // A second phone with the same (already used) link is refused.
  if (waiting.badge === 'Public link' && process.env.KITTY_ANDROID_SKIP_SECOND !== '1') { const intruder = await phone.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const intruderPage = await intruder.newPage(); await intruderPage.goto(joinUrl, { waitUntil: 'load' }); await intruderPage.waitForFunction(() => window.__KITTY_PAD__?.state === 'ended', null, { timeout: 15_000 }); result.secondGuest = await intruderPage.evaluate(() => document.getElementById('notice-title').textContent); assert.equal(result.secondGuest, 'Already in use'); await intruder.close(); }

  // Game input.
  const before = await capture(player, `${kind}-frame-before.png`);
  await sleep(500);
  const idle = await capture(player, `${kind}-frame-idle.png`);
  await phone.hold(['[data-button="START"]'], 120); // not started yet -> presses Play
  await sleep(isStream ? 2500 : 9000); // EmulatorJS downloads its core from its CDN
  if (!isStream) await waitFor(() => player.evaluate(() => Boolean(window.EJS_emulator?.gameManager)), 60_000, 'EmulatorJS running');
  const started = await capture(player, `${kind}-frame-started.png`);
  for (let i = 0; i < 3; i++) { await phone.hold(['[data-button="START"]'], 150); await sleep(900); }
  await phone.dpad('RIGHT', 900);
  await phone.hold(['[data-button="A"]', '#dpad'], 400); // multitouch: A + D-pad centre (no direction)
  await phone.dpad('LEFT', 600);
  await phone.hold(['[data-button="B"]'], 200);
  if (!isStream) for (const b of ['X', 'Y', 'L', 'R']) await phone.hold([`[data-button="${b}"]`], 150);
  await phone.hold(['[data-button="A"]', '[data-button="B"]'], 250); // two thumbs at once
  await sleep(600);
  const after = await capture(player, `${kind}-frame-after.png`);
  result.frames = { idleDrift: frameDiff(before, idle), beforeToStarted: frameDiff(before, started), beforeToAfter: frameDiff(before, after), startedToAfter: frameDiff(started, after) };
  const sent = await phone.sent();
  const pressed = await player.evaluate(() => window.__PRESS__ || []);
  result.diagnostics = { modalAfterInput: await readModal(main), phoneState: await phone.page.evaluate(() => window.__KITTY_PAD__.state), sentSample: sent.slice(0, 6),
    playerShell: await player.evaluate(() => ({ shell: Boolean(window.KittyPlayerShell), adapter: Boolean(window.KittyPlayerShell?.adapter), wrapped: Boolean(window.KittyPlayerShell?.__padWrapped), status: document.getElementById('status')?.textContent, start: document.getElementById('start')?.textContent })) };
  const lat = matchLatency(sent.filter((s) => !(s.b === 'START' && s.n === 1)), pressed);
  result.input = {
    sentEdges: sent.length, playerPresses: pressed.length, matched: lat.length,
    buttonsSeenByPlayer: [...new Set(pressed.map((p) => p.b))].sort(),
    multitouchOverlap: pressed.some((p, i) => p.d && pressed.slice(0, i).some((q) => q.d && q.b !== p.b && !pressed.slice(pressed.indexOf(q) + 1, i).some((r) => r.b === q.b && !r.d))),
    phoneToPlayerLatencyMs: stats(lat.map((l) => l.ms)),
  };
  if (!isStream) {
    const log2 = await player.evaluate(() => (window.__GC_INPUT_LOG__ || []).map((e) => ({ button: e.button, pressed: e.pressed, ok: e.ok })));
    result.input.emulatorjsSimulateInput = { calls: log2.length, ok: log2.filter((e) => e.ok).length, codes: [...new Set(log2.map((e) => e.button))].sort() };
    for (const code of ['BUTTON_1', 'BUTTON_3', 'LEFT_TOP_SHOULDER', 'RIGHT_TOP_SHOULDER']) assert.ok(result.input.emulatorjsSimulateInput.codes.includes(code), `EJS got ${code}`);
  }
  result.rtt = stats(await phone.rtt());
  log(`${kind}: ${result.input.playerPresses} presses reached the player; latency p50 ${result.input.phoneToPlayerLatencyMs?.p50} ms; frame change ${result.frames.beforeToAfter.changedRatio}`);
  assert.ok(result.input.matched >= 8, 'button edges reached the player');
  assert.ok(result.frames.beforeToAfter.changedRatio > result.frames.idleDrift.changedRatio + 0.01, 'the game frame changed beyond idle drift');

  // Teardown paths.
  if (isStream) {
    await main.click('#phone-pad-disconnect');
    result.teardownPath = 'Disconnect button in the modal';
  } else {
    await player.close(); // game exit
    result.teardownPath = 'player window closed (game exit)';
  }
  const stopped = await waitFor(async () => { const m = await readModal(main); return m?.state === 'stopped' ? m : null; }, 10_000, 'stopped');
  result.modalStopped = stopped;
  save(`${kind}-modal-stopped.png`, await main.locator('.phone-pad').screenshot());
  await phone.page.waitForFunction(() => window.__KITTY_PAD__.state === 'ended', null, { timeout: 10_000 }).catch(() => {});
  result.phoneAfterStop = await phone.page.evaluate(() => ({ state: window.__KITTY_PAD__.state, title: document.getElementById('notice-title').textContent }));
  save(`${kind}-phone-ended.png`, await phone.page.screenshot());
  await sleep(1500);
  result.cloudflaredAt1500ms = cloudflaredPids().filter((p) => result.cloudflaredOwnedPids.includes(p));
  const processExit = await pollFor(() => { const alive = cloudflaredPids().filter((p) => result.cloudflaredOwnedPids.includes(p)); return alive.length === 0 ? alive : null; }, 10_000, 200);
  result.cloudflaredExitPoll = { timeoutMs: 10_000, elapsedMs: processExit.elapsedMs, samples: processExit.samples, exited: processExit.value !== null };
  result.cloudflaredAfterStop = cloudflaredPids().filter((p) => result.cloudflaredOwnedPids.includes(p)).length;
  assert.equal(result.cloudflaredAfterStop, 0, 'owned cloudflared process exited within bounded grace period');
  if (ip) { result.linkAfterStop = await curlStatus(host, ip, '/'); assert.ok(['502', '530'].includes(result.linkAfterStop), 'public quick-tunnel link returns 502 or 530 after teardown'); } else result.linkAfterStop = 'not-applicable-lan';
  await main.click('#phone-pad-close');
  await phone.browser.close();
  result.finishedAt = now();
  return result;
}

async function main() {
  const report = { startedAt: now(), host: { platform: process.platform, release: os.release(), node: process.version }, cases: [], outcome: 'running', steps: [] };
  const log = (m) => { report.steps.push({ at: now(), m: redact(m) }); process.stdout.write(`e2e: ${redact(m)}\n`); };
  const cleanup = [];
  let app = null;
  const cfAtStart = cloudflaredPids();
  report.cloudflaredRunningAtStart = cfAtStart.length;
  try {
    app = await launchApp(log);
    for (const kind of ONLY) { const result = {}; report.cases.push(result); await runCase(kind, app, log, cleanup, result); }
    report.outcome = 'passed';
  } catch (error) {
    report.outcome = 'failed';
    report.error = redact(error.stack || error.message);
    log(`FAILED: ${error.message}`);
    try { if (app) save('failure-main.png', await app.main.screenshot()); } catch { /* window gone */ }
    if (app) report.appStderr = redact(app.stderr());
  } finally {
    if (app) await app.close();
    for (const step of cleanup.reverse()) { try { await step(); } catch (error) { log(`cleanup warning: ${error.message}`); } }
    const leftover = cloudflaredPids().filter((p) => !cfAtStart.includes(p));
    for (const pid of leftover) { try { process.kill(pid, 'SIGTERM'); } catch { /* gone */ } }
    report.cleanup = { cloudflaredLeftoverKilled: leftover.length, cloudflaredRunningAfter: cloudflaredPids().length };
    try { report.cleanup.kiriPsAfter = execFileSync('kiri', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }).split('\n').filter((n) => n && n.startsWith('gc-')); } catch (e) { report.cleanup.kiriPsAfter = `unavailable: ${e.message}`; }
    report.finishedAt = now();
    report.artifacts = artifacts;
    fs.writeFileSync(path.join(EVIDENCE, 'e2e-report.json'), redact(JSON.stringify(report, null, 2)) + '\n');
    process.stdout.write(`e2e: ${report.outcome}; report ${path.relative(REPO, path.join(EVIDENCE, 'e2e-report.json'))}\n`);
    process.exitCode = report.outcome === 'passed' ? 0 : 1;
  }
}

main();
