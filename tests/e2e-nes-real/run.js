// Item 159 — host-local playability evidence for the SHIPPED NES player driven
// with the REAL pinned mike42 8bit-table-tennis cartridge.
//
// - unmodified examples/nes/image/serve.py, ONLY the port literal changed
// - committed player.html + committed jsnes.min.js served byte-identically
// - two fresh Playwright browser contexts, real keyboard events, no file edits
//
// Run: node /Users/mac/orca/workspaces/game-composer/gc2-hy4-player/tests/e2e-nes-real/run.js
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('/Users/mac/.local/lib/node_modules/playwright');

const REPO = path.resolve(__dirname, '..', '..');
const IMAGE = path.join(REPO, 'examples', 'nes', 'image');
const EVIDENCE = path.join(REPO, 'examples', 'nes', 'evidence-real');
const ROM = path.join(EVIDENCE, 'table_tennis_v1.0.nes');
const OUT = path.join(__dirname, 'artifacts');
const ROM_SHA256 = '05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3';
const ROM_SIZE = 40976;
const WAIT = 170;

fs.mkdirSync(EVIDENCE, { recursive: true });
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

// This is the full default keyboard map in the committed jsnes.min.js.
// Extracted from the `const ht={...}` literal; no player file is modified.
const JSNES_KEY_MAP = {
  '88 (X)': 'player 1 BUTTON_A',
  '89 (Y)': 'player 1 BUTTON_B',
  '90 (Z)': 'player 1 BUTTON_B',
  '17 (Right Ctrl)': 'player 1 BUTTON_SELECT',
  '13 (Enter)': 'player 1 BUTTON_START',
  '38 (ArrowUp)': 'player 1 BUTTON_UP',
  '40 (ArrowDown)': 'player 1 BUTTON_DOWN',
  '37 (ArrowLeft)': 'player 1 BUTTON_LEFT',
  '39 (ArrowRight)': 'player 1 BUTTON_RIGHT',
  '83 (S)': 'player 1 BUTTON_TURBO_A',
  '65 (A)': 'player 1 BUTTON_TURBO_B',
  '103/105/99/97/104/98/100/102 (numpad)': 'player 2 A/B/SELECT/START/UP/DOWN/LEFT/RIGHT',
};

// Each step: optional real keyboard action, then a fixed wait, then two
// canvas captures (the element screenshot and the raw intrinsic PNG).
const STEPS = [
  { label: 'title-idle-000' },
  { label: 'title-idle-170' },
  { label: 'title-idle-340' },
  { label: 'enter-down-510', down: 'Enter' },
  { label: 'enter-held-680' },
  { label: 'enter-held-850' },
  { label: 'enter-up-1020', up: 'Enter' },
  { label: 'after-enter-1190' },
  { label: 'after-enter-1360' },
  { label: 'x-down-1530', down: 'x' },
  { label: 'x-held-1700' },
  { label: 'x-held-1870' },
  { label: 'x-held-2040' },
  { label: 'x-up-2210', up: 'x' },
  { label: 'after-x-2380' },
  { label: 'after-x-2550' },
  { label: 'after-x-2720' },
  { label: 'arrowdown-down-2890', down: 'ArrowDown' },
  { label: 'arrowdown-held-3060' },
  { label: 'arrowdown-held-3230' },
  { label: 'arrowdown-held-3400' },
  { label: 'arrowdown-up-3570', up: 'ArrowDown' },
  { label: 'after-arrowdown-3740' },
  { label: 'after-arrowdown-3910' },
  { label: 'arrowup-down-4080', down: 'ArrowUp' },
  { label: 'arrowup-held-4250' },
  { label: 'arrowup-held-4420' },
  { label: 'arrowup-up-4590', up: 'ArrowUp' },
  { label: 'after-arrowup-4760' },
  { label: 'after-arrowup-4930' },
  { label: 'play-idle-5100' },
  { label: 'play-idle-5270' },
  { label: 'play-idle-5440' },
];

async function main() {
  const startedAt = nowIso();
  const romStat = fs.statSync(ROM);
  if (romStat.size !== ROM_SIZE || fileSha(ROM) !== ROM_SHA256) {
    throw new Error('pinned ROM missing or digest mismatch; refusing to substitute any other ROM');
  }

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  // serve.py resolves player.html and JSNES-LICENSE relative to __file__.
  // Symlink the committed files so the bytes served are exactly the committed
  // blobs; no repository file is copied, edited or moved.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nes-real-game-'));
  const tmpServe = path.join(tmp, 'serve.py');
  const originalServe = fs.readFileSync(path.join(IMAGE, 'serve.py'), 'utf8');
  if (!originalServe.includes('("0.0.0.0",8080)')) throw new Error('serve.py port literal not found');
  const patched = originalServe.replace('("0.0.0.0",8080)', `("0.0.0.0",${port})`);
  if (patched === originalServe) throw new Error('port replacement did not apply');
  fs.writeFileSync(tmpServe, patched);
  for (const name of ['player.html', 'JSNES-LICENSE']) {
    fs.symlinkSync(path.join(IMAGE, name), path.join(tmp, name));
  }
  const serveDiff = spawnSync('diff', ['-u', path.join(IMAGE, 'serve.py'), tmpServe],
    { encoding: 'utf8' }).stdout;

  const serverLog = path.join(OUT, 'server.log');
  const logFd = fs.openSync(serverLog, 'w');
  const server = spawn('python3', [tmpServe, ROM], {
    env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: path.join(IMAGE, 'jsnes.min.js') },
    stdio: ['ignore', logFd, logFd],
  });

  let up = false;
  for (let i = 0; i < 100; i++) {
    try { const r = await get(base + '/'); if (r.status === 200) { up = true; break; } }
    catch (_) { await sleep(100); }
  }
  if (!up) throw new Error('host-local server never became ready; see ' + serverLog);

  const expected = {
    '/': path.join(IMAGE, 'player.html'),
    '/rom': ROM,
    '/jsnes.js': path.join(IMAGE, 'jsnes.min.js'),
    '/license': path.join(IMAGE, 'JSNES-LICENSE'),
  };
  const httpVerification = {
    startedAt, port, base,
    committed: Object.fromEntries(Object.entries(expected).map(([route, p]) => [route, {
      path: p, bytes: fs.statSync(p).size, sha256: fileSha(p),
    }])),
    responses: {},
  };
  for (const [route, p] of Object.entries(expected)) {
    const r = await get(base + route);
    httpVerification.responses[route] = {
      status: r.status, bytes: r.body.length, sha256: sha256(r.body),
      digestMatch: r.status === 200 && sha256(r.body) === fileSha(p),
    };
  }
  httpVerification.romMatchesPinned = httpVerification.responses['/rom'].sha256 === ROM_SHA256;
  httpVerification.serveCopy = {
    path: tmpServe, sha256: fileSha(tmpServe),
    originalSha256: fileSha(path.join(IMAGE, 'serve.py')),
    unifiedDiff: serveDiff,
    staticFileSymlinks: ['player.html', 'JSNES-LICENSE'].map((n) => ({
      name: n, target: path.join(IMAGE, n),
    })),
  };
  fs.writeFileSync(path.join(OUT, 'http-verification.json'), JSON.stringify(httpVerification, null, 2) + '\n');

  const jsnesSource = fs.readFileSync(path.join(IMAGE, 'jsnes.min.js'), 'utf8');
  const keyMapSnippetMatch = jsnesSource.match(/const ht=\{[^}]*\};class rt/);
  const documentListenerSnippetMatch = jsnesSource.match(/document\.addEventListener\("keydown",this\.keyboard\.handleKeyDown\)/);
  if (!keyMapSnippetMatch || !documentListenerSnippetMatch) {
    throw new Error('could not verify jsnes default key map / document listeners in committed emulator');
  }

  const browser = await chromium.launch({ headless: true });
  const browserVersion = browser.version();
  const sessions = [];

  for (const n of [1, 2]) {
    // Fresh context per session: no storageState, no cookies, no localStorage.
    const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
    const page = await context.newPage();
    const events = { pageErrors: [], consoleErrors: [], httpGe400: [], failedRequests: [], crashes: [] };
    page.on('pageerror', (e) => events.pageErrors.push({ at: nowIso(), message: e.message }));
    page.on('console', (m) => {
      if (m.type() === 'error') events.consoleErrors.push({ at: nowIso(), text: m.text() });
    });
    page.on('response', (r) => {
      if (r.status() >= 400) events.httpGe400.push({ at: nowIso(), status: r.status(), url: r.url() });
    });
    page.on('requestfailed', (r) => events.failedRequests.push({
      at: nowIso(), url: r.url(), error: r.failure() && r.failure().errorText,
    }));
    page.on('crash', () => events.crashes.push({ at: nowIso() }));

    const sessionDir = path.join(EVIDENCE, `session-${n}`);
    const rawDir = path.join(sessionDir, 'raw-canvas');
    fs.mkdirSync(rawDir, { recursive: true });
    const openedAt = nowIso();
    await page.goto(base + '/', { waitUntil: 'load' });
    // Passive observer so the real key events can be correlated with jsnes.
    await page.evaluate(() => {
      window.__observedKeys = [];
      window.__buttonCalls = [];
      // Passive observer on the shipped emulator's controller prototype: proves
      // which NES button each real DOM key event became. No file is modified.
      for (const method of ['buttonDown', 'buttonUp']) {
        const original = jsnes.Controller.prototype[method];
        jsnes.Controller.prototype[method] = function (button) {
          window.__buttonCalls.push({
            method, button, at: new Date().toISOString(),
          });
          return original.call(this, button);
        };
      }
      document.addEventListener('keydown', (e) => {
        window.__observedKeys.push({
          type: 'keydown', key: e.key, keyCode: e.keyCode,
          targetTag: e.target && e.target.tagName, at: new Date().toISOString(),
        });
      }, true);
      document.addEventListener('keyup', (e) => {
        window.__observedKeys.push({
          type: 'keyup', key: e.key, keyCode: e.keyCode,
          targetTag: e.target && e.target.tagName, at: new Date().toISOString(),
        });
      }, true);
    });
    await page.click('#start');
    await page.waitForFunction(() => {
      const c = document.querySelector('#screen canvas');
      return c && c.width > 0 && document.querySelector('#status').textContent.includes('Playing');
    }, null, { timeout: 20000 });
    const playingAt = Date.now();
    const statusText = await page.textContent('#status');
    const canvasInfo = await page.evaluate(() => {
      const c = document.querySelector('#screen canvas');
      const r = c.getBoundingClientRect();
      return {
        intrinsicWidth: c.width, intrinsicHeight: c.height,
        cssWidth: r.width, cssHeight: r.height,
        controllerButtons: {
          A: jsnes.Controller.BUTTON_A, B: jsnes.Controller.BUTTON_B,
          SELECT: jsnes.Controller.BUTTON_SELECT, START: jsnes.Controller.BUTTON_START,
          UP: jsnes.Controller.BUTTON_UP, DOWN: jsnes.Controller.BUTTON_DOWN,
          LEFT: jsnes.Controller.BUTTON_LEFT, RIGHT: jsnes.Controller.BUTTON_RIGHT,
        },
      };
    });
    const canvas = page.locator('#screen canvas');
    const frames = [];

    for (const step of STEPS) {
      if (step.press) await page.keyboard.press(step.press);
      if (step.down) await page.keyboard.down(step.down);
      if (step.up) await page.keyboard.up(step.up);
      await page.waitForTimeout(WAIT);
      const before = Date.now();
      const shotName = `${String(frames.length).padStart(2, '0')}-${step.label}.png`;
      const shotFile = path.join(sessionDir, shotName);
      await canvas.screenshot({ path: shotFile });
      // Raw intrinsic canvas PNG: no CSS border, no page background.
      const dataUrl = await page.evaluate(() => {
        const c = document.querySelector('#screen canvas');
        return c.toDataURL('image/png');
      });
      const rawFile = path.join(rawDir, shotName);
      fs.writeFileSync(rawFile, Buffer.from(dataUrl.split(',')[1], 'base64'));
      const after = Date.now();
      // Exact pixel statistics from the live canvas, independent of PNG encoding.
      const live = await page.evaluate(() => {
        const c = document.querySelector('#screen canvas');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const exact = new Set();
        const downsample = new Set();
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            const color = `${d[i]},${d[i + 1]},${d[i + 2]}`;
            exact.add(color);
            if (x % 4 === 0 && y % 4 === 0) downsample.add(color);
          }
        }
        return {
          width: c.width, height: c.height,
          distinctColorsExact: exact.size, distinctColorsDownsample4: downsample.size,
          topColors: [...exact].slice(0, 8),
        };
      });
      frames.push({
        index: frames.length, label: step.label, action: {
          press: step.press || null, down: step.down || null, up: step.up || null,
        },
        screenshotFile: path.relative(REPO, shotFile),
        rawCanvasFile: path.relative(REPO, rawFile),
        capturedStartIso: new Date(before).toISOString(),
        capturedEndIso: new Date(after).toISOString(),
        msSincePlaying: before - playingAt,
        elementScreenshot: { bytes: fs.statSync(shotFile).size, sha256: fileSha(shotFile) },
        rawCanvasPng: { bytes: fs.statSync(rawFile).size, sha256: fileSha(rawFile) },
        liveCanvas: live,
      });
    }

    const observedKeys = await page.evaluate(() => window.__observedKeys || []);
    const buttonCalls = await page.evaluate(() => window.__buttonCalls || []);
    sessions.push({
      session: n, openedAt, playingAt: new Date(playingAt).toISOString(),
      closedAt: nowIso(), statusText, canvasInfo,
      contextStorageState: 'fresh browser.newContext(), no storageState supplied',
      waitBetweenFramesMs: WAIT,
      events, frames, observedKeys, buttonCalls,
      counts: {
        pageErrors: events.pageErrors.length, consoleErrors: events.consoleErrors.length,
        httpGe400: events.httpGe400.length, failedRequests: events.failedRequests.length,
        crashes: events.crashes.length,
      },
    });
    await context.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'sessions.json'), JSON.stringify({
    startedAt, finishedAt: nowIso(), port, base, browserVersion,
    playwrightModule: '/Users/mac/.local/lib/node_modules/playwright',
    rom: { path: ROM, bytes: romStat.size, sha256: fileSha(ROM) },
    jsnesKeyMap: JSNES_KEY_MAP,
    jsnesKeyMapSourceSnippet: keyMapSnippetMatch[0],
    jsnesDocumentKeydownListenerSnippet: documentListenerSnippetMatch[0],
    httpVerification: {
      responses: httpVerification.responses,
      romMatchesPinned: httpVerification.romMatchesPinned,
      serveCopySha256: httpVerification.serveCopy.sha256,
    },
    sessions,
  }, null, 2) + '\n');

  fs.closeSync(logFd);
  try { server.kill('SIGTERM'); } catch (_) {}
  console.log(JSON.stringify({
    port, browserVersion,
    sessions: sessions.map((s) => ({
      session: s.session, frames: s.frames.length, counts: s.counts,
      maxDownsampleColors: Math.max(...s.frames.map((f) => f.liveCanvas.distinctColorsDownsample4)),
      maxExactColors: Math.max(...s.frames.map((f) => f.liveCanvas.distinctColorsExact)),
      observedKeyEvents: s.observedKeys.length,
    })),
    artifacts: {
      http: path.join(OUT, 'http-verification.json'),
      sessions: path.join(OUT, 'sessions.json'),
      log: serverLog,
    },
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
