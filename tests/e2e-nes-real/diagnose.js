// Diagnostic companion to run.js: instrument jsnes controller calls and frame
// generation passively (no shipped file is modified) to distinguish
// "input never reached the emulator" from "input reached it but no visual
// change". Artifacts go to examples/nes/evidence-real/diagnostic/.
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { chromium } = require('/Users/mac/.local/lib/node_modules/playwright');

const REPO = path.resolve(__dirname, '..', '..');
const IMAGE = path.join(REPO, 'examples', 'nes', 'image');
const EVIDENCE = path.join(REPO, 'examples', 'nes', 'evidence-real');
const ROM = path.join(EVIDENCE, 'table_tennis_v1.0.nes');
const OUT = path.join(EVIDENCE, 'diagnostic');
fs.mkdirSync(OUT, { recursive: true });
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const fileSha = (p) => sha256(fs.readFileSync(p));
const nowIso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}
function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

async function main() {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nes-real-diag-'));
  const original = fs.readFileSync(path.join(IMAGE, 'serve.py'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'serve.py'), original.replace('("0.0.0.0",8080)', `("0.0.0.0",${port})`));
  for (const name of ['player.html', 'JSNES-LICENSE']) fs.symlinkSync(path.join(IMAGE, name), path.join(tmp, name));
  const logFd = fs.openSync(path.join(OUT, 'server.log'), 'w');
  const server = spawn('python3', [path.join(tmp, 'serve.py'), ROM], {
    env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: path.join(IMAGE, 'jsnes.min.js') },
    stdio: ['ignore', logFd, logFd],
  });
  let up = false;
  for (let i = 0; i < 100; i++) {
    try { const r = await get(base + '/'); if (r.status === 200) { up = true; break; } }
    catch (_) { await sleep(100); }
  }
  if (!up) throw new Error('server not ready');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.evaluate(() => {
    window.__diag = { buttons: [], keys: [], frames: 0, rafCalls: 0 };
    const originalRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      window.__diag.rafCalls++;
      return originalRaf(cb);
    };
    const OriginalBrowser = jsnes.Browser;
    jsnes.Browser = function (options) {
      const instance = new OriginalBrowser(options);
      window.__player = instance;
      return instance;
    };
    for (const method of ['buttonDown', 'buttonUp']) {
      const original = jsnes.Controller.prototype[method];
      jsnes.Controller.prototype[method] = function (button) {
        window.__diag.buttons.push({ method, button, at: Date.now() });
        return original.call(this, button);
      };
    }
    const originalFrame = jsnes.NES.prototype.frame;
    jsnes.NES.prototype.frame = function () {
      window.__diag.frames++;
      return originalFrame.call(this);
    };
    document.addEventListener('keydown', (e) => {
      window.__diag.keys.push({ type: 'keydown', key: e.key, keyCode: e.keyCode, at: Date.now() });
    }, true);
    document.addEventListener('keyup', (e) => {
      window.__diag.keys.push({ type: 'keyup', key: e.key, keyCode: e.keyCode, at: Date.now() });
    }, true);
  });
  await page.click('#start');
  await page.waitForFunction(() => {
    const c = document.querySelector('#screen canvas');
    return c && c.width > 0 && document.querySelector('#status').textContent.includes('Playing');
  }, null, { timeout: 20000 });
  const t0 = Date.now();
  const samples = [];
  const sample = async (label) => {
    const file = path.join(OUT, `${label}.png`);
    await page.locator('#screen canvas').screenshot({ path: file });
    const state = await page.evaluate(() => ({
      buttons: window.__diag.buttons.slice(), keys: window.__diag.keys.slice(),
      frames: window.__diag.frames, rafCalls: window.__diag.rafCalls,
      status: document.querySelector('#status').textContent,
      emulator: window.__player ? {
        fps: window.__player.nes.getFPS(),
        crashed: window.__player.nes.crashed,
        timerRunning: window.__player._frameTimer ? window.__player._frameTimer.running : null,
        controller1State: Array.from(window.__player.nes.controllers[1].state),
      } : null,
    }));
    samples.push({
      label, at: new Date().toISOString(), msSincePlaying: Date.now() - t0,
      status: state.status, frameCount: state.frames, rafCalls: state.rafCalls,
      emulator: state.emulator,
      buttonCalls: state.buttons.length, keyEvents: state.keys.length,
      buttonDetail: state.buttons, keyDetail: state.keys,
      png: { bytes: fs.statSync(file).size, sha256: fileSha(file) },
    });
  };
  await sample('before-input');
  await page.keyboard.down('Enter');
  await sleep(220);
  await sample('enter-held-220ms');
  await page.keyboard.up('Enter');
  await sleep(500);
  await sample('after-enter-released');
  await sleep(1000);
  await sample('idle-1s');
  await page.keyboard.down('x');
  await sleep(220);
  await sample('x-held-220ms');
  await page.keyboard.up('x');
  await sleep(500);
  await sample('after-x-released');
  await page.keyboard.down('ArrowDown');
  await sleep(500);
  await sample('arrowdown-held');
  await page.keyboard.up('ArrowDown');
  await sleep(500);
  await sample('final');
  const result = {
    startedAt: nowIso(), port, base, romSha256: fileSha(ROM),
    emulatorSha256: fileSha(path.join(IMAGE, 'jsnes.min.js')),
    pageErrors: errors, samples,
  };
  fs.writeFileSync(path.join(OUT, 'diagnostic.json'), JSON.stringify(result, null, 2) + '\n');
  await browser.close();
  fs.closeSync(logFd);
  server.kill('SIGTERM');
  console.log(JSON.stringify({
    samples: samples.map((s) => ({
      label: s.label, ms: s.msSincePlaying, frames: s.frameCount, raf: s.rafCalls,
      fps: s.emulator && s.emulator.fps, crashed: s.emulator && s.emulator.crashed,
      timer: s.emulator && s.emulator.timerRunning,
      pad1: s.emulator && s.emulator.controller1State,
      buttons: s.buttonCalls, keys: s.keyEvents, sha: s.png.sha256.slice(0, 12),
    })),
    pageErrors: errors,
  }, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
