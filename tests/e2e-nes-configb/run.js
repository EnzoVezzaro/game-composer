// Item 159 — CONFIG B (local project-relative sources) host-local playability evidence.
//
// The manifest is the single source of truth: validate-manifest.py must already
// have proven that both source.path files exist locally and match their pinned
// sha256 and byte size. Nothing here downloads anything and nothing is edited.
//
// - unmodified examples/nes/image/serve.py, ONLY the port literal changed
// - committed player.html + jsnes.min.js + JSNES-LICENSE + real ROM served
//   byte-identically through symlinks in a temp dir outside the repo
// - two fresh Playwright browser contexts, real HELD keyboard input
//
// Run (from anywhere):
//   python3 tests/e2e-nes-configb/validate-manifest.py
//   node tests/e2e-nes-configb/run.js
//   python3 tests/e2e-nes-configb/analyze.py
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
const EVIDENCE = path.join(REPO, 'examples', 'nes', 'evidence-configb');
const OUT = path.join(__dirname, 'artifacts');
const MANIFEST_VALIDATION = path.join(OUT, 'manifest-validation.json');
const WAIT = 170;

fs.mkdirSync(EVIDENCE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const fileSha = (p) => sha256(fs.readFileSync(p));
const nowIso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rel = (p) => path.relative(REPO, p);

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

// Real DOM key -> jsnes button, from the default map in the committed jsnes.min.js.
const KEY_BUTTON = {
  'Enter': { keyCode: 13, button: 'player 1 BUTTON_START', constant: 'BUTTON_START' },
  'x': { keyCode: 88, button: 'player 1 BUTTON_A', constant: 'BUTTON_A' },
  'ArrowDown': { keyCode: 40, button: 'player 1 BUTTON_DOWN', constant: 'BUTTON_DOWN' },
  'ArrowUp': { keyCode: 38, button: 'player 1 BUTTON_UP', constant: 'BUTTON_UP' },
};
const JSNES_KEY_MAP = {
  '88 (X)': 'player 1 BUTTON_A', '89 (Y)': 'player 1 BUTTON_B',
  '90 (Z)': 'player 1 BUTTON_B', '17 (Right Ctrl)': 'player 1 BUTTON_SELECT',
  '13 (Enter)': 'player 1 BUTTON_START', '38 (ArrowUp)': 'player 1 BUTTON_UP',
  '40 (ArrowDown)': 'player 1 BUTTON_DOWN', '37 (ArrowLeft)': 'player 1 BUTTON_LEFT',
  '39 (ArrowRight)': 'player 1 BUTTON_RIGHT', '83 (S)': 'player 1 BUTTON_TURBO_A',
  '65 (A)': 'player 1 BUTTON_TURBO_B',
  '103/105/99/97/104/98/100/102 (numpad)': 'player 2 A/B/SELECT/START/UP/DOWN/LEFT/RIGHT',
};

// Each step: optionally start/end a REAL held key, wait one NES-ish frame, then
// capture the canvas element and the raw intrinsic canvas PNG back to back.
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

  // ---- CONFIG B GATE: the manifest must have been validated before serving. ----
  if (!fs.existsSync(MANIFEST_VALIDATION)) {
    throw new Error('manifest-validation.json missing; run validate-manifest.py first');
  }
  const validation = JSON.parse(fs.readFileSync(MANIFEST_VALIDATION, 'utf8'));
  if (validation.passed !== true || validation.verdict !== 'PASS') {
    throw new Error('CONFIG B manifest validation did not pass; refusing to serve');
  }
  const emulatorRel = validation.sources.emulator.resolvedRepoRelativePath;
  const gameRel = validation.sources.game.resolvedRepoRelativePath;
  const emulator = path.join(REPO, emulatorRel);
  const rom = path.join(REPO, gameRel);
  const emulatorPin = validation.sources.emulator;
  const gamePin = validation.sources.game;
  if (fileSha(emulator) !== emulatorPin.pinnedSha256 ||
      fs.statSync(emulator).size !== emulatorPin.pinnedBytes ||
      fileSha(rom) !== gamePin.pinnedSha256 ||
      fs.statSync(rom).size !== gamePin.pinnedBytes) {
    throw new Error('validated source changed on disk after validation; refusing to serve');
  }

  // ---- serve.py copy, ONLY the port literal changed. ----
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nes-configb-'));
  const tmpServe = path.join(tmp, 'serve.py');
  const originalServe = fs.readFileSync(path.join(IMAGE, 'serve.py'), 'utf8');
  const OLD_LITERAL = '("0.0.0.0",8080)';
  const NEW_LITERAL = `("0.0.0.0",${port})`;
  if (originalServe.split(OLD_LITERAL).length !== 2) {
    throw new Error('expected exactly one serve.py port literal; refusing to patch');
  }
  const patched = originalServe.replace(OLD_LITERAL, NEW_LITERAL);
  if (patched === originalServe) throw new Error('port replacement did not apply');
  fs.writeFileSync(tmpServe, patched);
  const rawDiff = spawnSync('diff', ['-u', path.join(IMAGE, 'serve.py'), tmpServe],
    { encoding: 'utf8' }).stdout;
  // Sanitize absolute repo/temp paths out of the committed diff.
  const serveDiff = rawDiff.split(tmp).join('<temp>').split(IMAGE).join('<repo>/examples/nes/image');

  // Symlink all four committed assets into the temp dir so the bytes served are
  // exactly the committed blobs; no repository file is copied, edited or moved.
  const tempAssets = [
    { name: 'player.html', source: path.join(IMAGE, 'player.html'), route: '/' },
    { name: 'jsnes.min.js', source: emulator, route: '/jsnes.js' },
    { name: 'JSNES-LICENSE', source: path.join(IMAGE, 'JSNES-LICENSE'), route: '/license' },
    { name: 'table_tennis_v1.0.nes', source: rom, route: '/rom' },
  ];
  for (const a of tempAssets) {
    fs.symlinkSync(a.source, path.join(tmp, a.name));
  }

  const rawLog = path.join(tmp, 'server.log');
  const logFd = fs.openSync(rawLog, 'w');
  const server = spawn('python3', [tmpServe, path.join(tmp, 'table_tennis_v1.0.nes')], {
    env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: path.join(tmp, 'jsnes.min.js') },
    stdio: ['ignore', logFd, logFd],
  });

  let up = false;
  for (let i = 0; i < 100; i++) {
    try { const r = await get(base + '/'); if (r.status === 200) { up = true; break; } }
    catch (_) { await sleep(100); }
  }
  if (!up) throw new Error('host-local server never became ready; see artifacts server.log');

  // ---- GET verification: status, bytes, SHA for every route. ----
  const expected = {
    '/': { source: path.join(IMAGE, 'player.html'), pin: null },
    '/rom': { source: rom, pin: gamePin },
    '/jsnes.js': { source: emulator, pin: emulatorPin },
    '/license': { source: path.join(IMAGE, 'JSNES-LICENSE'), pin: null },
  };
  const httpVerification = {
    startedAt, port, base,
    configBManifest: validation.manifest,
    manifestValidationSha256: fileSha(MANIFEST_VALIDATION),
    committed: Object.fromEntries(Object.entries(expected).map(([route, e]) => [route, {
      repoRelativePath: rel(e.source), bytes: fs.statSync(e.source).size, sha256: fileSha(e.source),
    }])),
    responses: {},
  };
  for (const [route, e] of Object.entries(expected)) {
    const r = await get(base + route);
    const committedSha = fileSha(e.source);
    httpVerification.responses[route] = {
      status: r.status, bytes: r.body.length, sha256: sha256(r.body),
      digestMatchesCommittedBlob: r.status === 200 && sha256(r.body) === committedSha,
      digestMatchesManifestPin: e.pin ? sha256(r.body) === e.pin.pinnedSha256 : null,
      bytesMatchManifestPin: e.pin ? r.body.length === e.pin.pinnedBytes : null,
    };
  }
  httpVerification.romMatchesPinnedRealGame =
    httpVerification.responses['/rom'].sha256 === gamePin.pinnedSha256;
  httpVerification.serveCopy = {
    tempPath: '<temp>/serve.py',
    sha256: fileSha(tmpServe),
    originalRepoRelativePath: rel(path.join(IMAGE, 'serve.py')),
    originalSha256: fileSha(path.join(IMAGE, 'serve.py')),
    changedLine: { from: OLD_LITERAL, to: NEW_LITERAL },
    onlyPortLiteralChanged: patched === originalServe.replace(OLD_LITERAL, NEW_LITERAL),
    unifiedDiffSanitized: serveDiff,
    tempAssetSymlinks: tempAssets.map((a) => ({
      tempName: `<temp>/${a.name}`, route: a.route,
      committedRepoRelativePath: rel(a.source),
      bytes: fs.statSync(a.source).size, sha256: fileSha(a.source),
    })),
  };
  fs.writeFileSync(path.join(OUT, 'http-verification.json'), JSON.stringify(httpVerification, null, 2) + '\n');

  const jsnesSource = fs.readFileSync(emulator, 'utf8');
  const keyMapSnippetMatch = jsnesSource.match(/const ht=\{[^}]*\};class rt/);
  const documentListenerSnippetMatch = jsnesSource.match(
    /document\.addEventListener\("keydown",this\.keyboard\.handleKeyDown\)/);
  if (!keyMapSnippetMatch || !documentListenerSnippetMatch) {
    throw new Error('could not verify jsnes default key map / document listeners in committed emulator');
  }

  // ---- Two fresh browser contexts. ----
  const browser = await chromium.launch({ headless: true });
  const browserVersion = browser.version();
  const sessions = [];

  for (const n of [1, 2]) {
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

    // Passive observers: prove which NES button each real DOM key became.
    // player.html and jsnes.min.js are NOT modified.
    await page.evaluate(() => {
      window.__observedKeys = [];
      window.__buttonCalls = [];
      for (const method of ['buttonDown', 'buttonUp']) {
        const original = jsnes.Controller.prototype[method];
        jsnes.Controller.prototype[method] = function (button) {
          window.__buttonCalls.push({ method, button, at: new Date().toISOString() });
          return original.call(this, button);
        };
      }
      for (const type of ['keydown', 'keyup']) {
        document.addEventListener(type, (e) => {
          window.__observedKeys.push({
            type, key: e.key, keyCode: e.keyCode,
            targetTag: e.target && e.target.tagName, at: new Date().toISOString(),
          });
        }, true);
      }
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
    const holdEvents = [];

    for (const step of STEPS) {
      if (step.down) {
        await page.keyboard.down(step.down);
        holdEvents.push({
          key: step.down, event: 'down', at: nowIso(), msSincePlaying: Date.now() - playingAt,
          jsnesButton: KEY_BUTTON[step.down].button,
          jsnesButtonConstant: KEY_BUTTON[step.down].constant,
          keyCode: KEY_BUTTON[step.down].keyCode,
        });
      }
      if (step.up) {
        await page.keyboard.up(step.up);
        holdEvents.push({
          key: step.up, event: 'up', at: nowIso(), msSincePlaying: Date.now() - playingAt,
          jsnesButton: KEY_BUTTON[step.up].button,
          jsnesButtonConstant: KEY_BUTTON[step.up].constant,
          keyCode: KEY_BUTTON[step.up].keyCode,
        });
      }
      await page.waitForTimeout(WAIT);
      const before = Date.now();
      const shotName = `${String(frames.length).padStart(2, '0')}-${step.label}.png`;
      const shotFile = path.join(sessionDir, shotName);
      await canvas.screenshot({ path: shotFile });
      // Raw intrinsic canvas PNG: canvas pixels only, no CSS border/page chrome.
      const dataUrl = await page.evaluate(() => {
        const c = document.querySelector('#screen canvas');
        return c.toDataURL('image/png');
      });
      const rawFile = path.join(rawDir, shotName);
      fs.writeFileSync(rawFile, Buffer.from(dataUrl.split(',')[1], 'base64'));
      const after = Date.now();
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
        index: frames.length, label: step.label,
        action: { press: step.press || null, down: step.down || null, up: step.up || null },
        screenshotFile: rel(shotFile), rawCanvasFile: rel(rawFile),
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
      events, frames, observedKeys, buttonCalls, holdEvents,
      counts: {
        pageErrors: events.pageErrors.length, consoleErrors: events.consoleErrors.length,
        httpGe400: events.httpGe400.length, failedRequests: events.failedRequests.length,
        crashes: events.crashes.length,
      },
    });
    await context.close();
  }

  await browser.close();

  // Sanitize the raw server log (strip any absolute paths) and record it.
  const rawLogText = fs.readFileSync(rawLog, 'utf8');
  fs.writeFileSync(path.join(OUT, 'server.log'),
    rawLogText.split(tmp).join('<temp>').split(REPO).join('<repo>'));

  fs.writeFileSync(path.join(OUT, 'sessions.json'), JSON.stringify({
    startedAt, finishedAt: nowIso(), port, base, browserVersion,
    playwrightModule: '/Users/mac/.local/lib/node_modules/playwright',
    configBManifest: validation.manifest,
    manifestValidation: {
      sha256: fileSha(MANIFEST_VALIDATION), passed: validation.passed,
      emulator: emulatorRel, game: gameRel,
    },
    rom: { repoRelativePath: gameRel, bytes: fs.statSync(rom).size, sha256: fileSha(rom) },
    emulator: { repoRelativePath: emulatorRel, bytes: fs.statSync(emulator).size, sha256: fileSha(emulator) },
    jsnesKeyMap: JSNES_KEY_MAP,
    jsnesKeyMapSourceSnippet: keyMapSnippetMatch[0],
    jsnesDocumentKeydownListenerSnippet: documentListenerSnippetMatch[0],
    httpVerification: {
      responses: httpVerification.responses,
      romMatchesPinned: httpVerification.romMatchesPinnedRealGame,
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
      maxExactColors: Math.max(...s.frames.map((f) => f.liveCanvas.distinctColorsExact)),
      observedKeyEvents: s.observedKeys.length, buttonCalls: s.buttonCalls.length,
    })),
    artifacts: {
      http: rel(path.join(OUT, 'http-verification.json')),
      sessions: rel(path.join(OUT, 'sessions.json')),
      log: rel(path.join(OUT, 'server.log')),
    },
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
