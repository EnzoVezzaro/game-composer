// Host-local config B playability harness for the SHIPPED NES player.
// - starts an UNMODIFIED serve.py copy with ONLY the port literal changed
// - serves the committed green.nes and committed jsnes.min.js
// - drives two fresh Playwright browser contexts with REAL keyboard events
// - saves canvas-element screenshots + full telemetry under examples/nes/evidence/
//
// Run: node tests/e2e-nes-game/run.js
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
const ROM = path.join(REPO, 'examples', 'nes', 'green.nes');
const EVIDENCE = path.join(REPO, 'examples', 'nes', 'evidence');
const OUT = path.join(__dirname, 'artifacts');
fs.mkdirSync(EVIDENCE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const fileSha = (p) => sha256(fs.readFileSync(p));
const nowIso = () => new Date().toISOString();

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
  const startedAt = nowIso();
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nes-playability-'));
  const tmpServe = path.join(tmp, 'serve.py');
  const originalServe = fs.readFileSync(path.join(IMAGE, 'serve.py'), 'utf8');
  if (!originalServe.includes('("0.0.0.0",8080)')) throw new Error('port literal not found');
  const patched = originalServe.replace('("0.0.0.0",8080)', `("0.0.0.0",${port})`);
  if (patched === originalServe) throw new Error('port replacement did not apply');
  fs.writeFileSync(tmpServe, patched);
  // __file__-relative root: symlink the two committed static files so bytes
  // served are exactly the committed blobs (no content file was copied/edited).
  for (const name of ['player.html', 'JSNES-LICENSE']) {
    fs.symlinkSync(path.join(IMAGE, name), path.join(tmp, name));
  }
  const diff = spawnSync('diff', ['-u', path.join(IMAGE, 'serve.py'), tmpServe],
    { encoding: 'utf8' }).stdout;

  const serverLog = path.join(OUT, 'server.log');
  const logFd = fs.openSync(serverLog, 'w');
  const server = spawn(process.execPath.match(/node/) ? 'python3' : 'python3', [tmpServe, ROM], {
    env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: path.join(IMAGE, 'jsnes.min.js') },
    stdio: ['ignore', logFd, logFd],
  });

  let up = false;
  for (let i = 0; i < 80; i++) {
    try { const r = await get(base + '/'); if (r.status === 200) { up = true; break; } }
    catch (_) { await new Promise((r) => setTimeout(r, 100)); }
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
    committed: Object.fromEntries(Object.entries(expected).map(([r, p]) => [r, { path: p, bytes: fs.statSync(p).size, sha256: fileSha(p) }])),
    responses: {},
  };
  for (const [route, p] of Object.entries(expected)) {
    const r = await get(base + route);
    httpVerification.responses[route] = {
      status: r.status, bytes: r.body.length, sha256: sha256(r.body),
      digestMatch: r.status === 200 && sha256(r.body) === fileSha(p),
    };
  }
  httpVerification.serveCopy = {
    path: tmpServe, sha256: fileSha(tmpServe),
    originalSha256: fileSha(path.join(IMAGE, 'serve.py')),
    unifiedDiff: diff,
    staticFileSymlinks: ['player.html', 'JSNES-LICENSE'].map((n) => ({ name: n, target: path.join(IMAGE, n) })),
  };
  fs.writeFileSync(path.join(OUT, 'http-verification.json'), JSON.stringify(httpVerification, null, 2) + '\n');

  const browser = await chromium.launch({ headless: true });
  const browserVersion = browser.version();
  const sessions = [];
  const WAIT = 180;

  for (const n of [1, 2]) {
    // No storageState and no shared context: a genuinely fresh browser context.
    const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
    const page = await context.newPage();
    const events = { pageErrors: [], consoleErrors: [], httpGe400: [], failedRequests: [], crashes: [] };
    page.on('pageerror', (e) => events.pageErrors.push({ at: nowIso(), message: e.message }));
    page.on('console', (m) => { if (m.type() === 'error') events.consoleErrors.push({ at: nowIso(), text: m.text() }); });
    page.on('response', (r) => { if (r.status() >= 400) events.httpGe400.push({ at: nowIso(), status: r.status(), url: r.url() }); });
    page.on('requestfailed', (r) => events.failedRequests.push({ at: nowIso(), url: r.url(), error: r.failure() && r.failure().errorText }));
    page.on('crash', () => events.crashes.push({ at: nowIso() }));

    const sessionDir = path.join(EVIDENCE, `session-${n}`);
    fs.mkdirSync(sessionDir, { recursive: true });
    const openedAt = nowIso();
    await page.goto(base + '/', { waitUntil: 'load' });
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
      return { intrinsicWidth: c.width, intrinsicHeight: c.height, cssWidth: r.width, cssHeight: r.height };
    });
    const canvas = page.locator('#screen canvas');
    const frames = [];
    let index = 0;
    const shot = async (label) => {
      const name = `${String(index++).padStart(2, '0')}-${label}.png`;
      const file = path.join(sessionDir, name);
      const before = Date.now();
      await canvas.screenshot({ path: file });
      const after = Date.now();
      // Raw intrinsic canvas pixels (no CSS border/background contamination).
      const raw = await page.evaluate(() => {
        const c = document.querySelector('#screen canvas');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const colors = new Set();
        for (let i = 0; i < d.length; i += 4) colors.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
        return { distinctColors: colors.size, colors: [...colors].slice(0, 12) };
      });
      frames.push({
        index: frames.length, label, file: path.relative(REPO, file),
        capturedStartIso: new Date(before).toISOString(), capturedEndIso: new Date(after).toISOString(),
        msSincePlaying: before - playingAt,
        screenshot: { bytes: fs.statSync(file).size, sha256: fileSha(file) },
        canvasRaw: raw,
      });
    };

    await shot('idle-000');
    await page.waitForTimeout(WAIT);
    await shot('idle-180');
    await page.waitForTimeout(WAIT);
    await shot('idle-360');
    await page.keyboard.press('Enter');                 // page documents Enter = NES START
    await page.waitForTimeout(WAIT);
    await shot('after-enter-540');
    await page.waitForTimeout(WAIT);
    await shot('after-enter-720');
    await page.keyboard.down('ArrowDown');              // real key held: paddle down
    await page.waitForTimeout(WAIT);
    await shot('arrowdown-held-900');
    await page.waitForTimeout(WAIT);
    await shot('arrowdown-held-1080');
    await page.keyboard.up('ArrowDown');
    await page.waitForTimeout(WAIT);
    await shot('arrowdown-released-1260');
    await page.keyboard.down('x');                      // real key held: NES A / serve
    await page.waitForTimeout(WAIT);
    await shot('x-held-1440');
    await page.waitForTimeout(WAIT);
    await shot('x-held-1620');
    await page.keyboard.up('x');
    await page.waitForTimeout(WAIT);
    await shot('x-released-1800');
    await page.waitForTimeout(WAIT);
    await shot('after-x-1980');

    sessions.push({
      session: n, openedAt, playingAt: new Date(playingAt).toISOString(),
      closedAt: nowIso(), statusText, canvasInfo,
      contextStorageState: 'fresh browser.newContext(), no storageState supplied',
      waitBetweenFramesMs: WAIT,
      events, frames,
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
    httpVerification: {
      responses: httpVerification.responses,
      serveCopySha256: httpVerification.serveCopy.sha256,
    },
    sessions,
  }, null, 2) + '\n');

  fs.closeSync(logFd);
  try { server.kill('SIGTERM'); } catch (_) {}
  console.log(JSON.stringify({
    port, browserVersion, sessions: sessions.map((s) => ({ session: s.session, frames: s.frames.length, counts: s.counts })),
    artifacts: { http: path.join(OUT, 'http-verification.json'), sessions: path.join(OUT, 'sessions.json'), log: serverLog },
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
