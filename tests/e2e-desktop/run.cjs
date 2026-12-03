// Owner-acceptance E2E: drives the real Game Composer desktop app with
// Playwright's Electron driver, launches a real Kiri sandbox from the UI,
// opens the player link the app shows, and records idle-vs-input frames.
//
//   node tests/e2e-desktop/run.cjs <snes|nes|nes-sandbox> [sessions=2]
//
// Env: GAMECOMPOSER_PYTHON (default: <repo>/.venv/bin/python),
//      PLAYWRIGHT_CORE (default: /private/tmp/gc2-e2e-playwright/node_modules/playwright-core),
//      GAMECOMPOSER_ELECTRON (default: the electron binary from desktop/node_modules).
// nes-sandbox is the in-container emulator gate (flow at the end of this file).
// Only the container derived from this checkout's config path is touched.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const http = require('node:http');
const { decodePng, frameStats, pixelDiff, rgbaDiff, encodePng } = require('./png.cjs');
const { hostSaveStat, pressSave, loadAndVerify } = require('./save-roundtrip.cjs');
const { PROFILES } = require('./profiles.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const DESKTOP = path.join(ROOT, 'desktop');
// Keep fresh-run evidence outside the checkout when requested. This avoids
// deleting committed acceptance artifacts when the harness clears its output.
const ARTIFACTS_ROOT = path.resolve(process.env.GAMECOMPOSER_E2E_ARTIFACTS_DIR || path.join(__dirname, 'artifacts'));
const { _electron } = require(process.env.PLAYWRIGHT_CORE || '/private/tmp/gc2-e2e-playwright/node_modules/playwright-core');
const PYTHON = process.env.GAMECOMPOSER_PYTHON || path.join(ROOT, '.venv', 'bin', 'python');
const iso = () => new Date().toISOString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function kiri(args) {
  try {
    return execFileSync('kiri', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    return null;
  }
}

function projectId(configPath) {
  return crypto.createHash('sha256').update(fs.realpathSync(configPath)).digest('hex').slice(0, 12);
}

function serviceRow(window, profile) {
  const configPath = path.resolve(ROOT, profile.configPath);
  const key = `${configPath}#1#${profile.service}`;
  return window.locator(`.svc[data-key=${JSON.stringify(key)}]`);
}

async function downService(window, profile) {
  const row = serviceRow(window, profile);
  const key = `${path.resolve(ROOT, profile.configPath)}#1#${profile.service}`;
  await row.locator(`[data-focus-key=${JSON.stringify(`row:${key}|menu`)}]`).click();
  await row.locator(`[data-focus-key=${JSON.stringify(`${key}|down`)}]`).click();
  await window.locator('#worlds-confirm').waitFor({ state: 'visible' });
  await window.locator('#worlds-confirm-ok').click();
}

function containerInfo(name) {
  const raw = kiri(['container', 'inspect', name]);
  if (!raw) return null;
  const [info] = JSON.parse(raw);
  const imageRaw = kiri(['image', 'inspect', info.Image]);
  const image = imageRaw ? JSON.parse(imageRaw)[0] : null;
  return {
    name,
    id: info.Id,
    state: info.State.Status,
    startedAt: info.State.StartedAt,
    imageTag: info.Config.Image,
    imageId: info.Image,
    imageRepoDigests: image?.RepoDigests ?? [],
    ports: info.NetworkSettings?.Ports ?? null,
  };
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

async function appShot(window, dir, name, record) {
  const file = path.join(dir, `app-${name}.png`);
  await window.screenshot({ path: file });
  record.appScreenshots.push({ name, file: path.relative(ROOT, file), at: iso() });
}

async function canvasShot(page, profile, dir, name, record) {
  const file = path.join(dir, `${name}.png`);
  await page.locator(profile.canvas).last().screenshot({ path: file });
  const stats = frameStats(fs.readFileSync(file));
  const frameNum = await page.evaluate(profile.frameCounter || 'null').catch(() => null);
  const entry = { name, file: path.relative(ROOT, file), at: iso(), frameNum, ...stats };
  record.frames.push(entry);
  console.log(`  frame ${name} sha=${stats.sha256.slice(0, 12)} colours=${stats.distinctColours}/${stats.significantColours} dominant=${stats.dominantColourShare} frameNum=${frameNum}`);
  return entry;
}

function recognisable(frame) {
  return frame.distinctColours > 2 && frame.significantColours >= 4 && frame.dominantColourShare < 0.97;
}

async function launchApp(record, initScript, userDataDir) {
  const electronBinary = process.env.GAMECOMPOSER_ELECTRON || require(path.join(DESKTOP, 'node_modules', 'electron'));
  fs.mkdirSync(userDataDir, { recursive: true });
  record.electronBinary = electronBinary;
  record.userDataDir = userDataDir;
  const app = await _electron.launch({
    executablePath: electronBinary,
    args: [DESKTOP],
    cwd: DESKTOP,
    env: { ...process.env, GAMECOMPOSER_PYTHON: PYTHON, GAMECOMPOSER_TEST_USER_DATA_DIR: userDataDir },
  });
  const window = await app.firstWindow();
  // Installed before any player page exists; applies to every new page in the context.
  if (initScript) {
    await app.context().addInitScript(initScript);
    record.initScriptInstalledAt = iso();
  }
  record.app = await app.evaluate(({ app: electronApp }) => ({
    name: electronApp.getName(),
    version: electronApp.getVersion(),
    userDataDir: electronApp.getPath('userData'),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  }));
  // The app opens player links with shell.openExternal (system browser). For
  // automation the same URL is opened in an Electron window we can drive.
  await app.evaluate(({ shell, BrowserWindow }) => {
    globalThis.__gcOpened = [];
    shell.openExternal = async (url) => {
      globalThis.__gcOpened.push({ url, at: new Date().toISOString() });
      const player = new BrowserWindow({ width: 960, height: 1000, title: 'Player' });
      await player.loadURL(url);
    };
  });
  return { app, window };
}

async function openProject(app, window, profile, dir, record) {
  await window.waitForSelector('#runtime-chip[data-state="ready"], #runtime-chip[data-state="ok"]', { timeout: 30_000 })
    .catch(() => {});
  record.runtimeChip = await window.locator('#runtime-chip-text').innerText();
  await appShot(window, dir, '01-project-view', record);
  // Fresh isolated profiles show the welcome tour over the first-run screen.
  // Dismiss it so the real Open/Create controls are interactable.
  const skipTour = window.locator('#tour-skip');
  if (await skipTour.isVisible().catch(() => false)) {
    await skipTour.click();
    await window.locator('#tour').waitFor({ state: 'hidden' });
    record.steps.push({ step: 'dismiss first-run welcome tour', at: iso() });
  }
  if (profile.open.kind === 'template') {
    const button = window.locator(`button.template[data-id="${profile.open.id}"]`);
    await button.waitFor({ state: 'visible', timeout: 30_000 });
    await window.waitForFunction((id) => !document.querySelector(`button.template[data-id="${id}"]`).disabled, profile.open.id);
    record.steps.push({ step: `click template ${profile.open.id}`, at: iso() });
    await button.click();
  } else {
    const configPath = path.join(ROOT, profile.open.path);
    // Answers the native Open dialog with the example manifest; the click is real.
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, configPath);
    await window.waitForFunction(() => !document.querySelector('#open-file').disabled, null, { timeout: 30_000 });
    record.steps.push({ step: `click "Open file…" (dialog answered with ${profile.open.path})`, at: iso() });
    await window.locator('#open-file').click();
  }
  await serviceRow(window, profile).waitFor({ state: 'visible', timeout: 60_000 });
  record.steps.push({ step: 'sandboxes view shows the service row', at: iso() });
}

async function launchSandbox(window, profile, dir, record) {
  const row = serviceRow(window, profile);
  const startButton = row.locator('button.button.primary:not([disabled])');
  await startButton.waitFor({ timeout: 60_000 });
  record.launchClickedAt = iso();
  record.steps.push({ step: `click primary start action for ${profile.service}`, label: await startButton.innerText(), at: record.launchClickedAt });
  await startButton.click();
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    const status = await row.locator('.pill').first().getAttribute('data-status');
    const hasLink = await row.locator('button.link').count();
    if (status === 'running' && hasLink) break;
    if (status === 'error') {
      const detail = await window.locator('#sandbox-error').innerText().catch(() => '');
      await appShot(window, dir, '02-launch-error', record);
      throw new Error(`UI reported error after Up: ${detail}`);
    }
    await wait(1000);
  }
  record.uiRunningAt = iso();
  record.ui = {
    status: await row.locator('.pill').first().innerText(),
    url: (await row.locator('button.link').innerText().catch(() => null)),
    health: await row.locator('[data-health]').innerText(),
    notice: await window.locator('#sandbox-notice').innerText(),
  };
  await wait(2500);
  record.ui.health = await row.locator('[data-health]').innerText();
  await appShot(window, dir, '02-running', record);
}

async function sendInputs(page, profile, record) {
  const started = Date.now();
  for (const step of profile.inputs) {
    if (step.wait) { await page.waitForTimeout(step.wait); continue; }
    const before = await page.evaluate(profile.frameCounter || 'null').catch(() => null);
    await page.keyboard.down(step.key);
    await page.waitForTimeout(step.hold);
    await page.keyboard.up(step.key);
    record.inputs.push({ control: step.control, key: step.key, holdMs: step.hold, at: iso(), frameNumBefore: before });
  }
  const remaining = profile.intervalMs - (Date.now() - started);
  if (remaining > 0) await page.waitForTimeout(remaining);
  return Date.now() - started;
}

async function runSession(profile, n, outDir) {
  const dir = path.join(outDir, `session-${n}`);
  fs.mkdirSync(dir, { recursive: true });
  const configPath = path.join(ROOT, profile.configPath);
  const container = `gc-${projectId(configPath)}-${profile.service}`;
  const record = {
    session: n, startedAt: iso(), container, steps: [], appScreenshots: [], frames: [], inputs: [],
    playerRequests: [], consoleErrors: [],
  };
  console.log(`[${profile.id} s${n}] container ${container}`);
  const preexisting = containerInfo(container);
  if (preexisting) throw new Error(`${container} already exists (${preexisting.state}); remove it from the app first.`);
  record.containerAbsentBefore = true;

  const { app, window } = await launchApp(record, null, path.join(outDir, `user-data-${n}`));
  try {
    await runFlow(app, window, profile, dir, container, record);
  } catch (error) {
    record.error = String(error.message || error);
    console.error(`  session error: ${error.stack}`);
    await appShot(window, dir, '99-error', record).catch(() => {});
  } finally {
    await app.close().catch(() => {});
    if (containerInfo(container)) {
      // Safety net for a failed run: remove only this run's container.
      kiri(['rm', '-f', container]);
      record.cleanupForced = true;
    }
  }
  record.endedAt = iso();
  delete record.playerRequests;
  fs.writeFileSync(path.join(dir, 'session.json'), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

async function runFlow(app, window, profile, dir, container, record) {
  {
    await openProject(app, window, profile, dir, record);
    await launchSandbox(window, profile, dir, record);
    record.kiri = containerInfo(container);
    record.kiriPs = kiri(['ps', '--filter', `name=^${container}$`, '--format', '{{.Names}}\t{{.Status}}\t{{.Ports}}']);
    record.freshStart = Boolean(record.kiri && Date.parse(record.kiri.startedAt) >= Date.parse(record.startedAt));
    console.log(`  kiri ${record.kiriPs} startedAt=${record.kiri?.startedAt} fresh=${record.freshStart}`);

    const playerPromise = app.waitForEvent('window', { timeout: 30_000 });
    record.steps.push({ step: 'click the player link in the sandbox row', at: iso() });
    await serviceRow(window, profile).locator('button.link').click();
    const page = await playerPromise;
    page.on('request', (request) => record.playerRequests.push(request.url()));
    page.on('console', (message) => { if (message.type() === 'error') record.consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => record.consoleErrors.push(`PAGEERROR ${error.message}`));
    await page.waitForLoadState('load');
    // Requests issued before the listener attached: read them from the page.
    record.playerResources = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
    record.openedUrls = await app.evaluate(() => globalThis.__gcOpened);
    record.playerUrl = page.url();
    try {
      await profile.prepare(page, record);
    } catch (error) {
      record.playerPrepareFailure = {
        bodyText: await page.locator('body').innerText().catch(() => null),
        html: await page.locator('#game').innerHTML().catch(() => null),
        url: page.url(),
      };
      await page.screenshot({ path: path.join(dir, '08-player-prepare-failure.png'), fullPage: true }).catch(() => {});
      throw error;
    }
    await page.waitForTimeout(profile.settleMs);
    record.playerState = await page.evaluate(profile.stateProbe).catch((error) => ({ error: String(error) }));

    const idleA = await canvasShot(page, profile, dir, '10-idle-start', record);
    await page.waitForTimeout(profile.intervalMs);
    const idleB = await canvasShot(page, profile, dir, '11-idle-end', record);
    const inputA = await canvasShot(page, profile, dir, '20-before-input', record);
    record.inputElapsedMs = await sendInputs(page, profile, record);
    const inputB = await canvasShot(page, profile, dir, '21-after-input', record);
    await page.waitForTimeout(profile.settleMs);
    const settled = await canvasShot(page, profile, dir, '22-after-input-settled', record);

    record.playerResources = [...new Set([...record.playerResources, ...record.playerRequests,
      ...await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name))])];
    record.playerStateAfter = await page.evaluate(profile.stateProbe).catch((error) => ({ error: String(error) }));
    const read = (frame) => fs.readFileSync(path.join(ROOT, frame.file));
    record.analysis = analyse(profile, record, { idleA, idleB, inputA, inputB, settled }, read);
    console.log(`  verdict ${record.analysis.verdict}: ${record.analysis.reason}`);
    await page.close();

    record.kiriLogs = kiri(['logs', '--tail', '40', container]);
    record.steps.push({ step: `click "Down ${profile.service}"`, at: iso() });
    await downService(window, profile);
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline && containerInfo(container)) await wait(1000);
    await wait(1500);
    record.uiAfterDown = await serviceRow(window, profile).locator('.pill').first().innerText();
    record.containerAbsentAfter = !containerInfo(container);
    await appShot(window, dir, '03-after-down', record);
  }
}

function analyse(profile, record, frames, read) {
  const idle = pixelDiff(read(frames.idleA), read(frames.idleB));
  const input = pixelDiff(read(frames.inputA), read(frames.inputB));
  const settled = pixelDiff(read(frames.inputA), read(frames.settled));
  const gameFrames = [frames.inputB, frames.settled];
  const recognisableFrame = gameFrames.some(recognisable) && recognisable(frames.inputA);
  const counterAdvanced = profile.frameCounter
    ? Number.isFinite(frames.idleB.frameNum) && frames.idleB.frameNum > frames.idleA.frameNum
    : null;
  const inputShare = Math.max(input.changedShare ?? 0, settled.changedShare ?? 0);
  const correlated = inputShare >= 0.005 && inputShare >= 3 * (idle.changedShare ?? 0) + 0.002;
  const authenticity = profile.authenticity(record);
  let verdict = 'PASS';
  const reasons = [];
  if (!record.freshStart) { verdict = 'FAIL'; reasons.push('no fresh Kiri container StartedAt'); }
  if (!recognisableFrame) { verdict = 'FAIL'; reasons.push('frame is blank, near-blank or 2-colour'); }
  if (counterAdvanced === false) { verdict = 'FAIL'; reasons.push('emulator frame counter did not advance (halted)'); }
  if (!correlated) {
    if (verdict === 'PASS') verdict = 'INCONCLUSIVE';
    reasons.push(`input change ${inputShare} not clearly above idle change ${idle.changedShare}`);
  }
  if (!authenticity.ok) { verdict = 'FAIL'; reasons.push(authenticity.reason); }
  return {
    verdict,
    reason: reasons.length ? reasons.join('; ') : 'fresh container, recognisable frame, input change well above idle control',
    idleDiff: idle,
    inputDiff: input,
    inputSettledDiff: settled,
    recognisableFrame,
    counterAdvanced,
    correlated,
    authenticity,
  };
}

async function main() {
  const [id, count = '2'] = process.argv.slice(2);
  const profile = PROFILES[id];
  if (!profile) throw new Error(`usage: run.cjs <${Object.keys(PROFILES).join('|')}> [sessions]`);
  if (profile.flow === 'sandbox') return sandboxMain(profile, Number(count));
  const outDir = path.join(ARTIFACTS_ROOT, profile.id);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    test: profile.title,
    generatedAt: iso(),
    commit: git(['rev-parse', 'HEAD']),
    dirtyFiles: git(['status', '--porcelain']).split('\n').filter(Boolean),
    desktopPackageVersion: require(path.join(DESKTOP, 'package.json')).version,
    userDataRoot: ARTIFACTS_ROOT,
    python: PYTHON,
    configPath: profile.configPath,
    openedVia: profile.open,
    controlsMapping: profile.mapping,
    sessions: [],
  };
  for (let n = 1; n <= Number(count); n++) {
    try {
      report.sessions.push(await runSession(profile, n, outDir));
    } catch (error) {
      console.error(`[${profile.id} s${n}] ${error.stack}`);
      report.sessions.push({ session: n, error: String(error.message || error), at: iso() });
    }
  }
  const verdicts = report.sessions.map((s) => s.analysis?.verdict ?? 'FAIL');
  report.verdict = verdicts.every((v) => v === 'PASS') ? 'PASS'
    : verdicts.includes('FAIL') ? 'FAIL' : 'INCONCLUSIVE';
  report.sessions = report.sessions.map((s) => ({ ...s, playerResources: s.playerResources?.slice(0, 60) }));
  fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${profile.id}: ${report.verdict} (${verdicts.join(', ')})`);
}


// ---------------------------------------------------------------------------
// nes-sandbox: real Desktop App -> Kiri -> in-container emulator acceptance.
// Every assertion is recorded as OBSERVED / FAILED / NOT_CHECKED with evidence.

function kiriRaw(args, timeout = 60_000) {
  const r = spawnSync('kiri', args, { encoding: 'utf8', timeout });
  return {
    command: `kiri ${args.join(' ')}`, at: iso(), status: r.status, signal: r.signal,
    stdout: (r.stdout || '').trim().slice(0, 20000), stderr: (r.stderr || '').trim().slice(0, 4000), error: r.error ? String(r.error) : null,
  };
}

function getHealth(port) {
  return new Promise((resolve) => {
    const at = iso();
    if (!port) { resolve({ at, ok: false, error: 'no player port known' }); return; }
    const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: 2500 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch { /* recorded as raw body */ }
        resolve({ at, ok: res.statusCode === 200 && json !== null, status: res.statusCode, body: json ?? body.slice(0, 300) });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (error) => resolve({ at, ok: false, error: error.code || String(error.message) }));
  });
}

const OBS = 'OBSERVED';
const FAIL = 'FAILED';
const NC = 'NOT_CHECKED';
const check = (name, status, evidence) => ({ check: name, status, evidence });
const okOr = (cond) => (cond ? OBS : FAIL);
function rollup(checks) {
  const status = checks.some((c) => c.status === FAIL) ? FAIL : checks.some((c) => c.status === NC) ? NC : OBS;
  return { status, checks };
}

async function canvasRaw(page) {
  return new Uint8Array(Buffer.from(await page.evaluate(() => window.__gcProbe.toB64(window.__gcProbe.canvasBytes())), 'base64'));
}

function saveRaw(dir, name, bytes, record, source) {
  const file = path.join(dir, `${name}.png`);
  fs.writeFileSync(file, encodePng(256, 240, bytes));
  record.streamFrames.push({ name, file: path.relative(ROOT, file), source, at: iso() });
}

function colourShare(bytes, [r, g, b]) {
  let n = 0;
  for (let i = 0; i < bytes.length; i += 4) if (bytes[i] === r && bytes[i + 1] === g && bytes[i + 2] === b) n++;
  return Number((n / (bytes.length / 4)).toFixed(5));
}

// Changed pixels and their bounding box inside the play field (below the score row).
function playfieldChange(a, b, y0 = 30, y1 = 220) {
  let changed = 0;
  let box = null;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < 256; x++) {
      const o = (y * 256 + x) * 4;
      if (Math.abs(a[o] - b[o]) > 24 || Math.abs(a[o + 1] - b[o + 1]) > 24 || Math.abs(a[o + 2] - b[o + 2]) > 24) {
        changed++;
        box = box ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) } : { x0: x, y0: y, x1: x, y1: y };
      }
    }
  }
  return { changedPixels: changed, box };
}

// Ship blob from one frame (exact colour inside the band).
function shipBlob(bytes, ship) {
  let count = 0; let minX = 256; let maxX = -1;
  for (let y = ship.y0; y < ship.y1; y++) {
    for (let x = 0; x < 256; x++) {
      const o = (y * 256 + x) * 4;
      if (bytes[o] === ship.rgb[0] && bytes[o + 1] === ship.rgb[1] && bytes[o + 2] === ship.rgb[2]) { count++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    }
  }
  const compact = count >= ship.minCount && maxX - minX + 1 <= ship.maxWidth;
  return { count, minX: count ? minX : null, maxX: count ? maxX : null, compact };
}

// Ship left edge over many container frames: median of frames with a compact blob.
function summariseShip(rows, ship) {
  const seen = rows.filter((r) => r.count >= ship.minCount && r.maxX - r.minX + 1 <= ship.maxWidth);
  const xs = seen.map((r) => r.minX).sort((a, b) => a - b);
  const tailXs = seen.slice(-10).map((r) => r.minX).sort((a, b) => a - b);
  const leftmost = seen.find((r) => r.minX === xs[0]);
  return {
    frames: rows.length, framesWithShip: seen.length, medianX: xs.length ? xs[Math.floor(xs.length / 2)] : null,
    tailMedianX: tailXs.length ? tailXs[Math.floor(tailXs.length / 2)] : null,
    minX: xs.length ? xs[0] : null, maxX: xs.length ? xs[xs.length - 1] : null,
    minXFrame: leftmost?.frame ?? null,
    lastCompactX: seen.length ? seen[seen.length - 1].minX : null,
    lastCompactFrame: seen.length ? seen[seen.length - 1].frame : null,
    firstFrame: rows[0]?.frame ?? null, lastFrame: rows[rows.length - 1]?.frame ?? null,
  };
}

function boxChange(a, b, box) {
  let changed = 0;
  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      const o = (y * 256 + x) * 4;
      if (Math.abs(a[o] - b[o]) > 24 || Math.abs(a[o + 1] - b[o + 1]) > 24 || Math.abs(a[o + 2] - b[o + 2]) > 24) changed++;
    }
  }
  return { box, changedPixels: changed };
}

// Near-white pixels in the HUD crop are the score glyphs; coloured transient
// sprites crossing the crop are excluded by this count.
function scoreGlyphCount(bytes) {
  let n = 0;
  for (let i = 0; i < bytes.length; i += 4) if (bytes[i] > 240 && bytes[i + 1] > 240 && bytes[i + 2] > 240) n++;
  return n;
}

function cropBox(bytes, box) {
  const w = box.x1 - box.x0; const h = box.y1 - box.y0;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const src = ((box.y0 + y) * 256 + box.x0 + x) * 4; const dst = (y * w + x) * 4;
    out[dst] = bytes[src]; out[dst + 1] = bytes[src + 1]; out[dst + 2] = bytes[src + 2]; out[dst + 3] = 255;
  }
  return out;
}

function stableCropChange(a, b) {
  if (!a?.b64 || !b?.b64 || a.width !== b.width || a.height !== b.height) {
    return { comparable: false, reason: 'stable score crop missing or dimensions differ', beforeFrames: a?.frameCount ?? 0, afterFrames: b?.frameCount ?? 0 };
  }
  const before = Buffer.from(a.b64, 'base64'); const after = Buffer.from(b.b64, 'base64');
  let changedPixels = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (Math.abs(before[i] - after[i]) > 24 || Math.abs(before[i + 1] - after[i + 1]) > 24 || Math.abs(before[i + 2] - after[i + 2]) > 24) changedPixels++;
  }
  const beforeGlyphs = scoreGlyphCount(before); const afterGlyphs = scoreGlyphCount(after);
  return {
    comparable: true, changedPixels, width: a.width, height: a.height,
    glyphPixels: { before: beforeGlyphs, after: afterGlyphs, delta: afterGlyphs - beforeGlyphs },
    before: { from: a.from, to: a.to, firstFrame: a.firstFrame, lastFrame: a.lastFrame, frameCount: a.frameCount },
    after: { from: b.from, to: b.to, firstFrame: b.firstFrame, lastFrame: b.lastFrame, frameCount: b.frameCount },
  };
}

// Second real Load of the same checkpoint in the fresh container. The first
// restored frame is compared byte-for-byte with the first frame after this
// reload; a nondeterministic restore cannot pass even with a relaxed pixel
// threshold for a scrolling game.
async function verifyDeterministicReload(page, dir, record) {
  const firstFile = path.join(dir, '51-restored-first-frame.png');
  if (!fs.existsSync(firstFile)) return { ok: false, reason: 'first restored frame PNG missing' };
  const first = decodePng(fs.readFileSync(firstFile)).rgba;
  const clickAt = Date.now();
  await page.locator('#load').click();
  const handle = await page.waitForFunction((since) => window.__gcProbe.text.find((t) => t.at >= since && /"t":"loaded"/.test(t.data)) || null,
    clickAt, { timeout: 10_000 }).catch(() => null);
  const loaded = handle ? await handle.jsonValue() : null;
  if (!loaded) return { ok: false, reason: 'no "loaded" message on second Load', clickedAt: new Date(clickAt).toISOString() };
  await page.waitForTimeout(400);
  const again = await page.evaluate((at) => window.__gcProbe.firstAfter(at), loaded.at);
  if (!again) return { ok: false, reason: 'no container frame after second Load', clickedAt: new Date(clickAt).toISOString(), loadedMessage: loaded };
  const file = path.join(dir, '53-reloaded-first-frame.png');
  const bytes = Buffer.from(again.b64, 'base64');
  fs.writeFileSync(file, encodePng(256, 240, bytes));
  record.streamFrames.push({ name: '53-reloaded-first-frame', file: path.relative(ROOT, file), source: 'container-stamped frame after second Load', at: iso(), containerFrame: again.frame });
  const diff = rgbaDiff(first, bytes);
  return {
    ok: Boolean(diff.comparable && diff.changedPixels === 0), clickedAt: new Date(clickAt).toISOString(),
    loadedMessage: loaded, frame: again.frame, firstRestoredFrame: record.restore?.restoredFrame ?? null,
    file: path.relative(ROOT, file), diff,
    method: 'second real Load of the same checkpoint in the fresh container; exact RGBA equality with the first restored frame',
  };
}

function playerPort(url, info) {
  const m = /:(\d+)/.exec(url || '');
  if (m) return Number(m[1]);
  const ports = info?.ports || {};
  for (const bindings of Object.values(ports)) if (bindings && bindings[0]?.HostPort) return Number(bindings[0].HostPort);
  return null;
}

// RFC 6455 section 1.3 GUID (independent of the emulator host's own constant).
// Raw RFC 6455 handshake (diagnostic only): what does the Accept header look like
// from the host side of Kiri's port forward, and from inside the container?
function handshakeFromHost(port) {
  return new Promise((resolve) => {
    const key = crypto.randomBytes(16).toString('base64');
    const expected = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    const req = http.request({ host: '127.0.0.1', port, path: '/stream', timeout: 5000, headers: {
      Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Protocol': 'gamecomposer.v1', Origin: `http://127.0.0.1:${port}` } });
    const done = (out) => { req.destroy(); resolve({ via: `host 127.0.0.1:${port} (Kiri port forward)`, key, expected, ...out }); };
    req.on('upgrade', (res, socket) => { socket.destroy(); done({ status: res.statusCode, headers: res.headers, acceptMatches: res.headers['sec-websocket-accept'] === expected }); });
    req.on('response', (res) => done({ status: res.statusCode, headers: res.headers, acceptMatches: false, note: 'no upgrade' }));
    req.on('timeout', () => done({ error: 'timeout' }));
    req.on('error', (error) => done({ error: error.code || error.message }));
    req.end();
  });
}

const IN_CONTAINER_HANDSHAKE = `const h=require('http'),c=require('crypto');const p=process.env.GAMECOMPOSER_PORT||'8080';
const k=c.randomBytes(16).toString('base64');const e=c.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
const r=h.request({host:'127.0.0.1',port:p,path:'/stream',headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':k,'Sec-WebSocket-Protocol':'gamecomposer.v1',Origin:'http://127.0.0.1:'+p}});
r.on('upgrade',(s,o)=>{console.log(JSON.stringify({port:p,status:s.statusCode,headers:s.headers,expected:e,acceptMatches:s.headers['sec-websocket-accept']===e}));process.exit(0)});
r.on('response',s=>{console.log(JSON.stringify({port:p,status:s.statusCode,headers:s.headers,note:'no upgrade'}));process.exit(0)});
r.on('error',x=>{console.log(JSON.stringify({port:p,error:x.message}));process.exit(0)});r.end();`;

async function upContainer(window, profile, container, dir, label) {
  fs.mkdirSync(dir, { recursive: true });
  const sub = { label, steps: [], appScreenshots: [], inputs: [], consoleErrors: [], requests: [] };
  sub.inspectBeforeUp = kiriRaw(['container', 'inspect', '--format', '{{.Id}} {{.State.Status}}', container]);
  sub.absentBefore = sub.inspectBeforeUp.status !== 0 && !containerInfo(container);
  await launchSandbox(window, profile, dir, sub);
  sub.info = containerInfo(container);
  sub.running = sub.info?.state === 'running';
  sub.startedAfterClick = Boolean(sub.info && Date.parse(sub.info.startedAt) > Date.parse(sub.launchClickedAt));
  sub.port = playerPort(sub.ui?.url, sub.info);
  console.log(`  [${label}] id=${sub.info?.id?.slice(0, 12)} state=${sub.info?.state} startedAt=${sub.info?.startedAt} click=${sub.launchClickedAt} port=${sub.port}`);
  return sub;
}

async function openPlayer(app, window, profile, sub) {
  const playerPromise = app.waitForEvent('window', { timeout: 30_000 });
  sub.steps.push({ step: 'click the player link in the sandbox row', at: iso() });
  await serviceRow(window, profile).locator('button.link').click();
  const page = await playerPromise;
  page.on('request', (request) => sub.requests.push(request.url()));
  page.on('console', (message) => { if (message.type() === 'error') sub.consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => sub.consoleErrors.push(`PAGEERROR ${error.message}`));
  await page.waitForLoadState('load');
  sub.openedUrls = await app.evaluate(() => globalThis.__gcOpened);
  sub.playerUrl = page.url();
  sub.playerState = await page.evaluate(() => ({
    jsnesGlobal: typeof window.jsnes, title: document.title,
    scripts: [...document.scripts].map((s) => s.src || '(inline)'),
    probeInstalled: Boolean(window.__gcProbe), probeInstalledAt: window.__gcProbe ? window.__gcProbe.installedAt : null,
  }));
  sub.playerResources = [...new Set([...sub.requests, ...await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name))])];
  return page;
}

async function pressPlay(page, sub) {
  sub.steps.push({ step: 'click player "Play" (opens the stream socket; not the NES Start button)', at: iso() });
  await page.locator('#start').click();
  await page.waitForFunction(() => window.__gcProbe && window.__gcProbe.video.length > 5, null, { timeout: 20_000 });
  sub.firstVideoAt = iso();
}

async function hold(page, key, ms, sub, control) {
  await page.bringToFront().catch(() => {});
  const at = Date.now();
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  sub.inputs.push({ control, key, holdMs: ms, downAt: new Date(at).toISOString() });
  return at;
}

async function waitForHealthFrame(port, target) {
  const deadline = Date.now() + 5000;
  let health;
  while (Date.now() < deadline) {
    health = await getHealth(port);
    if (health.body?.frame >= target) return health;
    await wait(50);
  }
  throw new Error(`container frame did not reach ${target}: ${JSON.stringify(health)}`);
}

async function holdForFrames(page, key, frames, port, sub, control) {
  await page.bringToFront().catch(() => {});
  const before = await getHealth(port);
  if (!Number.isFinite(before.body?.frame)) throw new Error(`cannot read container frame before ${control}: ${JSON.stringify(before)}`);
  const downAt = Date.now();
  await page.keyboard.down(key);
  let after;
  try {
    after = await waitForHealthFrame(port, before.body.frame + frames);
  } finally {
    await page.keyboard.up(key);
  }
  const button = control === 'dpad.left' ? 'LEFT' : control === 'dpad.right' ? 'RIGHT' : 'A';
  const releaseDeadline = Date.now() + 2000;
  let released = false;
  while (Date.now() < releaseDeadline) {
    const health = await getHealth(port);
    if (health.body?.lastInput?.kind === 'up' && health.body.lastInput.button === button && !health.body.held?.includes(button)) { released = true; break; }
    await wait(50);
  }
  sub.inputs.push({ control, key, holdFrames: frames, startFrame: before.body.frame, endFrame: after.body.frame, downAt: new Date(downAt).toISOString() });
  return { at: downAt, startFrame: before.body.frame, endFrame: after.body.frame, releaseObserved: released };
}

function wav(pcm, sampleRate = 48000, channels = 2) {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(sampleRate, 24); head.writeUInt32LE(sampleRate * channels * 2, 28); head.writeUInt16LE(channels * 2, 32);
  head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

function pcmStats(pcm) {
  let sum = 0; let sumSq = 0; let peak = 0; const distinct = new Set();
  for (const v of pcm) { sum += v; sumSq += v * v; peak = Math.max(peak, Math.abs(v)); if (distinct.size < 5000) distinct.add(v); }
  const n = pcm.length || 1;
  const mean = sum / n;
  return { samples: pcm.length, rms: Number(Math.sqrt(sumSq / n).toFixed(2)), acRms: Number(Math.sqrt(Math.max(0, sumSq / n - mean * mean)).toFixed(2)), mean: Number(mean.toFixed(2)), peak, distinctValues: distinct.size };
}

async function measureVideo(page, fromAt) {
  const rows = await page.evaluate(([from]) => window.__gcProbe.videoBetween(from, Date.now()), [fromAt]);
  if (rows.length < 2) return { messages: rows.length, error: 'fewer than 2 video messages in the window' };
  const frames = rows.map((r) => r[0]);
  const distinct = new Set(frames).size;
  const durationMs = rows[rows.length - 1][1] - rows[0][1];
  let maxGapMs = 0;
  for (let i = 1; i < rows.length; i++) maxGapMs = Math.max(maxGapMs, rows[i][1] - rows[i - 1][1]);
  return {
    source: 'binary WebSocket type-1 messages, container frame stamp (u32 at byte 4), page-boundary arrival time',
    window: { from: new Date(rows[0][1]).toISOString(), to: new Date(rows[rows.length - 1][1]).toISOString(), durationMs },
    messages: rows.length, distinctContainerFrames: distinct, firstFrame: frames[0], lastFrame: frames[frames.length - 1],
    distinctFramesPerSecond: Number(((distinct - 1) / (durationMs / 1000)).toFixed(2)),
    containerStampRate: Number(((frames[frames.length - 1] - frames[0]) / (durationMs / 1000)).toFixed(2)),
    droppedStamps: frames[frames.length - 1] - frames[0] + 1 - distinct, maxGapMs,
  };
}

async function measureAudio(page, mark, dir, record) {
  const SR = 48000;
  const deadline = Date.now() + 10_000;
  let len = 0;
  while (Date.now() < deadline) {
    len = await page.evaluate(() => window.__gcProbe.pcmLen);
    if (len - mark.pcmLen >= SR * 2 * 2) break;
    await page.waitForTimeout(250);
  }
  const available = len - mark.pcmLen;
  if (available < SR * 2 * 2) return { error: `only ${available} int16 samples since the in-game mark (< 2 s stereo)` };
  const b64 = await page.evaluate(([s, c]) => window.__gcProbe.pcmB64(s, c), [mark.pcmLen, available]);
  const buf = Buffer.from(b64, 'base64');
  const all = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength >> 1);
  // 2 s window (stereo) with the highest AC RMS since the in-game mark, 0.25 s steps.
  const win = SR * 2 * 2;
  let best = { start: 0, acRms: -1 };
  for (let s = 0; s + win <= all.length; s += SR / 2) {
    const st = pcmStats(all.subarray(s, s + win));
    if (st.acRms > best.acRms) best = { start: s, acRms: st.acRms };
  }
  const slice = all.slice(best.start, best.start + win);
  const file = path.join(dir, '30-audio-2s.wav');
  fs.writeFileSync(file, wav(slice));
  const probe = await page.evaluate(() => ({ sumSq: window.__gcProbe.pcmSumSq, count: window.__gcProbe.pcmCount, peak: window.__gcProbe.pcmPeak,
    audioMsgs: window.__gcProbe.audio.length, contexts: window.__gcProbe.audioContexts.map((c) => ({ state: c.state, sampleRate: c.sampleRate, currentTime: c.currentTime })) }));
  record.audioFile = path.relative(ROOT, file);
  return {
    source: 'binary WebSocket type-2 messages (interleaved stereo int16) captured at the page boundary',
    wav: path.relative(ROOT, file), wavWindowSelection: 'highest AC-RMS 2 s window since the in-game mark (0.25 s steps)',
    wavWindowOffsetSeconds: best.start / (SR * 2), sinceInGameMark: pcmStats(all), wavWindow: pcmStats(slice),
    allReceived: { samples: probe.count, rms: Number(Math.sqrt(probe.sumSq / (probe.count || 1)).toFixed(2)), peak: probe.peak, audioMessages: probe.audioMsgs },
    audioContexts: probe.contexts,
    humanListenCheck: 'ABSENT — no human listened; not claimed',
  };
}

async function clickDown(window, profile, container, sub) {
  const row = serviceRow(window, profile);
  const key = `${path.resolve(ROOT, profile.configPath)}#1#${profile.service}`;
  const button = row.locator(`[data-focus-key=${JSON.stringify(`row:${key}|menu`)}]`);
  sub.downButtonPresent = await button.count() > 0;
  if (!sub.downButtonPresent) return false;
  sub.steps.push({ step: `click "Down ${profile.service}"`, at: iso() });
  await downService(window, profile);
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline && containerInfo(container)) await wait(1000);
  await wait(1000);
  sub.absentAfterDown = !containerInfo(container);
  sub.uiAfterDown = await serviceRow(window, profile).locator('.pill').first().innerText().catch(() => null);
  return sub.absentAfterDown;
}

async function sandboxFlow(app, window, profile, dir, container, record) {
  const T = profile.thresholds;
  await openProject(app, window, profile, dir, record);

  // ---- container A -------------------------------------------------------
  const A = record.containerA = await upContainer(window, profile, container, path.join(dir, 'container-A'), 'A');
  const L = record.emulatorLocation = {};
  L.kiriExecPs = kiriRaw(['exec', container, 'ps']);
  L.windowsWhileHealthProbed = app.windows().length;
  L.healthPageClosed = [await getHealth(A.port)];
  await wait(2000);
  L.healthPageClosed.push(await getHealth(A.port));
  L.windowsAfterHealthProbe = app.windows().length;
  console.log(`  exec ps status=${L.kiriExecPs.status} health frames ${L.healthPageClosed.map((h) => h.body?.frame).join(' -> ')}`);

  L.handshakeFromHost = await handshakeFromHost(A.port);
  L.handshakeInContainer = kiriRaw(['exec', container, 'node', '-e', IN_CONTAINER_HANDSHAKE]);
  L.containerEnvPort = kiriRaw(['exec', container, 'sh', '-c', 'echo GAMECOMPOSER_PORT=$GAMECOMPOSER_PORT; sha256sum /opt/player/emulator-host.mjs /opt/player/player.html']);
  console.log(`  handshake host acceptMatches=${L.handshakeFromHost.acceptMatches} in-container=${L.handshakeInContainer.stdout.slice(0, 160)}`);

  const page = await openPlayer(app, window, profile, A);
  try {
    await pressPlay(page, A);
    await page.waitForTimeout(2000);
    const sdir = dir;
    const idleA = await canvasRaw(page); saveRaw(sdir, '10-idle-a', idleA, record, 'canvas');
    await page.waitForTimeout(3000);
    const idleB = await canvasRaw(page); saveRaw(sdir, '11-idle-b', idleB, record, 'canvas');

    const C = record.causality = { samples: [] };
    for (let i = 0; i < 6; i++) {
      const [h, m] = await Promise.all([getHealth(A.port), page.evaluate(() => window.__gcProbe.canvasMatch())]);
      C.samples.push({ healthFrame: h.body?.frame ?? null, healthAt: h.at, canvasFrame: m.matchedFrame, newestReceived: m.newestFrame, canvasAt: new Date(m.at).toISOString() });
      await page.waitForTimeout(400);
    }

    const I = record.input = {};
    const startAt = await hold(page, profile.keys.start, 200, A, 'start');
    await page.waitForTimeout(500);
    I.startContainerResponse = await page.evaluate(([at, s]) => window.__gcProbe.firstChangeAfter(at, s), [startAt, T.sceneMin]);
    const afterStart = await canvasRaw(page); saveRaw(sdir, '20-after-start', afterStart, record, 'canvas');
    I.idleControl = rgbaDiff(idleA, idleB);
    I.startChange = rgbaDiff(idleB, afterStart);
    I.shipBlobTitle = shipBlob(idleB, profile.ship);
    I.shipBlobAfterStart = shipBlob(afterStart, profile.ship);
    const gameMark = await page.evaluate(() => window.__gcProbe.mark('in-game'));

    // Held-input checks run within ~5 s of Start (VOID LANCER ends an idle game ~8 s after Start).
    const track = (from, to) => page.evaluate(([s, f, t]) => window.__gcProbe.colourTrack(s.rgb, s.y0, s.y1, f, t), [profile.ship, from, to]);
    const sb = profile.scoreBox;
    const gameIdleA = await canvasRaw(page); saveRaw(sdir, '21-ingame-idle-a', gameIdleA, record, 'canvas');
    const scoreIdleFirstFrame = await page.evaluate(() => window.__gcProbe.latest()?.frame ?? null);
    const idleFrom = Date.now();
    await page.waitForTimeout(700);
    I.shipIdle = summariseShip(await track(idleFrom, Date.now()), profile.ship);
    const gameIdleB = await canvasRaw(page); saveRaw(sdir, '22-ingame-idle-b', gameIdleB, record, 'canvas');
    // Full-frame drift between two ordinary idle frames of the scrolling game;
    // this is the calibration baseline for the save/restore pixel threshold.
    I.inGameIdleDrift = rgbaDiff(gameIdleA, gameIdleB);
    const scoreIdleLastFrame = await page.evaluate(() => window.__gcProbe.latest()?.frame ?? null);
    const scoreMidFrame = Math.floor((scoreIdleFirstFrame + scoreIdleLastFrame) / 2);
    const stableScoreCrop = (from, to) => page.evaluate(([f, t, box]) => window.__gcProbe.stableCrop(f, t, box), [from, to, sb]);
    const scoreIdleWindowA = await stableScoreCrop(scoreIdleFirstFrame, scoreMidFrame);
    const scoreIdleWindowB = await stableScoreCrop(scoreMidFrame + 1, scoreIdleLastFrame);
    I.scoreIdleControl = stableCropChange(scoreIdleWindowA, scoreIdleWindowB);
    const startFrame = I.startContainerResponse.frame;
    await waitForHealthFrame(A.port, startFrame + profile.leftFrameOffset);
    const left = await holdForFrames(page, profile.keys.left, profile.inputHoldFrames, A.port, A, 'dpad.left');
    I.shipAfterLeft = summariseShip(await track(left.at, Date.now()), profile.ship);
    saveRaw(sdir, '23-after-hold-left', await canvasRaw(page), record, 'canvas');
    // The leftmost compact blob during the hold is the directional-reach
    // endpoint; persist that exact container-stamped frame as evidence.
    if (I.shipAfterLeft.minXFrame != null) {
      const reached = await page.evaluate((n) => window.__gcProbe.frameByNumber(n), I.shipAfterLeft.minXFrame);
      if (reached?.b64) saveRaw(sdir, '23-left-reached', Buffer.from(reached.b64, 'base64'), record,
        `container frame ${I.shipAfterLeft.minXFrame} at leftmost ship x=${I.shipAfterLeft.minX}`);
    }
    await waitForHealthFrame(A.port, startFrame + profile.rightFrameOffset);
    const right = await holdForFrames(page, profile.keys.right, profile.inputHoldFrames, A.port, A, 'dpad.right');
    I.shipAfterRight = summariseShip(await track(right.at, Date.now()), profile.ship);
    // The rolling track continues past RIGHT-up, so its last-10 median samples
    // the approach (~x=124) instead of the settled endpoint (~x=128). Measure
    // the final canvas frame at release, which assertion 3 ties to a stamped frame.
    const rightFinal = await canvasRaw(page);
    I.shipAtRightRelease = {
      ...shipBlob(rightFinal, profile.ship),
      frame: await page.evaluate(() => window.__gcProbe.latest()?.frame ?? null),
      heldUntilFrame: right.endFrame, releaseObserved: right.releaseObserved,
      lastCompactX: I.shipAfterRight.lastCompactX, lastCompactFrame: I.shipAfterRight.lastCompactFrame,
    };
    saveRaw(sdir, '24-after-hold-right', rightFinal, record, 'canvas');
    // The canvas at release can land on a non-rendering (blink) frame, so also
    // persist the last stamped frame of the hold that actually has the blob.
    if (I.shipAfterRight.lastCompactFrame != null) {
      const released = await page.evaluate((n) => window.__gcProbe.frameByNumber(n), I.shipAfterRight.lastCompactFrame);
      if (released?.b64) {
        const bytes = Buffer.from(released.b64, 'base64');
        saveRaw(sdir, '24-right-released', bytes, record, `container frame ${I.shipAfterRight.lastCompactFrame} at final compact ship x=${I.shipAfterRight.lastCompactX}`);
        I.shipAtRightRelease.releasedBlob = { ...shipBlob(bytes, profile.ship), frame: I.shipAfterRight.lastCompactFrame };
      }
    }
    await waitForHealthFrame(A.port, startFrame + profile.aFrameOffset);
    const a = await holdForFrames(page, profile.keys.a, profile.inputHoldFrames, A.port, A, 'a (hold, fire)');
    I.aContainerResponse = await page.evaluate(([at]) => window.__gcProbe.firstChangeAfter(at, 0.0002), [a.at]);
    const afterA = await canvasRaw(page); saveRaw(sdir, '25-after-hold-a', afterA, record, 'canvas');
    const scoreBeforeFire = await stableScoreCrop(a.startFrame - profile.scoreWindowFrames, a.startFrame - 1);
    const scoreAfterFire = await stableScoreCrop(a.endFrame - profile.scoreWindowFrames + 1, a.endFrame);
    const scoreWindows = stableCropChange(scoreBeforeFire, scoreAfterFire);
    // A hit can score only in the last few frames of the hold; a modal over the
    // whole window would keep the old majority glyph. Sample the final frame
    // (tied to a container stamp by assertion 3) for the post-fire glyph count.
    const afterAGlyphs = scoreGlyphCount(cropBox(afterA, sb));
    I.scoreAfterA = {
      comparable: true,
      glyphPixels: { before: scoreWindows.glyphPixels.before, after: afterAGlyphs, delta: afterAGlyphs - scoreWindows.glyphPixels.before },
      windows: scoreWindows, finalCanvasGlyphs: afterAGlyphs,
      finalFrame: await page.evaluate(() => window.__gcProbe.latest()?.frame ?? null),
      source: 'near-white score glyphs: modal crop before held A vs final canvas frame after A (canvas matched to a stamped frame by assertion 3)',
    };
    I.sent = await page.evaluate(() => window.__gcProbe.sent.slice());
    I.healthFieldNames = Object.keys(L.healthPageClosed[1]?.body || {});
    I.healthBeforeInputs = L.healthPageClosed[1] || null;
    I.healthAfterInputs = await getHealth(A.port);

    record.video = await measureVideo(page, gameMark.at);
    record.audio = await measureAudio(page, gameMark, dir, record);
    console.log(`  start=${I.startChange.changedShare} idle=${I.idleControl.changedShare} fps=${record.video.distinctFramesPerSecond} rms=${record.audio.wavWindow?.rms}`);

    record.save = await pressSave(page, path.join(ROOT, profile.savePath), dir, record);
    console.log(`  save changed=${record.save.changed} msg=${Boolean(record.save.savedMessage)}`);
  } catch (error) {
    record.streamErrorA = String(error.message || error);
    A.consoleErrorsAtStreamFailure = [...A.consoleErrors];
    console.error(`  stream phase A failed: ${record.streamErrorA}; continuing with sandbox/stop evidence`);
  }
  record.probeA = await page.evaluate(() => window.__gcProbe.summary());
  await page.close();
  record.kiriLogsA = kiriRaw(['logs', '--tail', '2000', container]);
  await clickDown(window, profile, container, A);
  await appShot(window, path.join(dir, 'container-A'), '03-after-down', A);

  // ---- container B (fresh) -----------------------------------------------
  const B = record.containerB = await upContainer(window, profile, container, path.join(dir, 'container-B'), 'B');
  B.newId = Boolean(B.info?.id && A.info?.id && B.info.id !== A.info.id);
  B.healthPageClosed = await getHealth(B.port);
  const page2 = await openPlayer(app, window, profile, B);
  B.handshakeFromHost = await handshakeFromHost(B.port);
  try {
    await pressPlay(page2, B);
    await page2.waitForTimeout(1500);
    if (!record.save) throw new Error('no save from container A to restore');
    record.restore = await loadAndVerify(page2, record.save, dir, T.restoreMax, record);
    record.reload = await verifyDeterministicReload(page2, dir, record);
    console.log(`  restore ok=${record.restore.ok} diff=${record.restore.restoredVsPreSave?.changedShare} canvas=${record.restore.canvasVsPreSave?.changedShare} reload=${record.reload.ok} reloadDiff=${record.reload.diff?.changedPixels ?? 'n/a'}`);
  } catch (error) {
    record.streamErrorB = String(error.message || error);
    console.error(`  stream phase B failed: ${record.streamErrorB}`);
  }

  // ---- stop causality (throwaway step on container B) --------------------
  const S = record.stopCheck = {};
  S.healthBefore = await getHealth(B.port);
  S.canvasBefore = await page2.evaluate(() => window.__gcProbe.canvasMatch());
  S.videoCountBefore = await page2.evaluate(() => window.__gcProbe.video.length);
  S.stopIssuedAt = iso();
  S.kiriStop = kiriRaw(['stop', container], 90_000);
  const closeDeadline = Date.now() + 15_000;
  while (Date.now() < closeDeadline) {
    const closed = await page2.evaluate(() => { const s = window.__gcProbe.sockets; return s.length && s[s.length - 1].closedAt; });
    if (closed) break;
    await page2.waitForTimeout(200);
  }
  S.socket = await page2.evaluate(() => { const s = window.__gcProbe.sockets; return s[s.length - 1]; });
  const c1 = await canvasRaw(page2);
  const v1 = await page2.evaluate(() => window.__gcProbe.video.length);
  await page2.waitForTimeout(3000);
  const c2 = await canvasRaw(page2);
  const v2 = await page2.evaluate(() => window.__gcProbe.video.length);
  saveRaw(dir, '60-after-stop-a', c1, record, 'canvas');
  saveRaw(dir, '61-after-stop-b', c2, record, 'canvas');
  S.canvasIdenticalOver3s = Buffer.compare(Buffer.from(c1), Buffer.from(c2)) === 0;
  S.canvasDiffOver3s = rgbaDiff(c1, c2);
  S.videoMessagesAfterClose = v2 - v1;
  S.healthAfter = await getHealth(B.port);
  S.inspectAfter = kiriRaw(['container', 'inspect', '--format', '{{.State.Status}} {{.State.FinishedAt}}', container]);
  S.statusText = await page2.locator('#status').innerText().catch(() => null);
  record.probeB = await page2.evaluate(() => window.__gcProbe.summary());
  await page2.close();
  record.kiriLogsB = kiriRaw(['logs', '--tail', '60', container]);
  await clickDown(window, profile, container, B);
  await appShot(window, path.join(dir, 'container-B'), '03-after-down', B).catch(() => {});
}

function assessSandbox(profile, r, prior) {
  const T = profile.thresholds;
  const A = r.containerA || {};
  const B = r.containerB || {};
  const L = r.emulatorLocation || {};
  const I = r.input || {};
  const C = r.causality || {};
  const S = r.stopCheck || {};
  const has = (v) => v !== undefined && v !== null;
  const nc = (why) => check(why, NC, `not reached${r.error ? `: ${r.error}` : ''}`);
  const out = {};

  // 1. Sandbox
  const c1 = [];
  c1.push(has(A.info) ? check('container A absent before Up, running after, StartedAt > Up click', okOr(r.containerAbsentBefore && A.absentBefore && A.running && A.startedAfterClick),
    { absentBefore: r.containerAbsentBefore && A.absentBefore, inspectBeforeUp: A.inspectBeforeUp, upClickedAt: A.launchClickedAt, id: A.info.id, state: A.info.state, startedAt: A.info.startedAt, image: A.info.imageTag })
    : nc('container A up'));
  c1.push(has(B.info) ? check('container B (after Down) absent before Up, running after, StartedAt > Up click, new id', okOr(A.absentAfterDown && B.absentBefore && B.running && B.startedAfterClick && B.newId),
    { absentAfterDownA: A.absentAfterDown, absentBefore: B.absentBefore, upClickedAt: B.launchClickedAt, id: B.info.id, state: B.info.state, startedAt: B.info.startedAt, newId: B.newId })
    : nc('container B up'));
  if (prior) {
    const ids = [A.info?.id, B.info?.id];
    const fresh = ids.every((id) => id && !prior.includes(id));
    c1.push(check('container ids fresh vs previous session(s)', okOr(fresh), { thisSession: ids, previous: prior }));
  }
  out['1-sandbox'] = rollup(c1);

  // 2. Emulator location
  const c2 = [];
  const ps = L.kiriExecPs;
  if (!ps) c2.push(nc('kiri exec ps'));
  else if (ps.status === 0 && /emulator-host\.mjs/.test(ps.stdout)) {
    const pid = L.healthPageClosed?.[1]?.body?.pid;
    const pidLine = ps.stdout.split('\n').find((line) => /emulator-host\.mjs/.test(line));
    c2.push(check('kiri exec <container> ps shows the node emulator host', OBS, { ...ps, healthPid: pid, psLine: pidLine,
      pidMatchesHealth: pid !== undefined && new RegExp(`^\\s*${pid}\\s`).test(pidLine || '') }));
  } else c2.push(check('kiri exec <container> ps', ps.status === 0 ? FAIL : NC, { ...ps, note: ps.status === 0 ? 'ps ran but no emulator-host.mjs process listed' : 'exec unsupported/failed: recorded verbatim; health+stop fallback below' }));
  const h = L.healthPageClosed || [];
  c2.push(h.length === 2 ? check('GET /health with no player page open: frame advances, clients=0', okOr(h[0].ok && h[1].ok && h[1].body.frame > h[0].body.frame && h[1].body.clients === 0 && h[1].body.pausedReason === null && L.windowsWhileHealthProbed === 1),
    { samples: h, appWindowsOpen: L.windowsWhileHealthProbed }) : nc('health while page closed'));
  const auth = A.playerState ? profile.authenticity(A) : null;
  c2.push(auth ? check('page carries no emulator (no /jsnes*.js, no /rom, typeof window.jsnes === "undefined")', okOr(auth.ok), { ...auth, scripts: A.playerState.scripts, resources: A.playerResources }) : nc('page authenticity'));
  const closedByStop = Boolean(S.socket?.openedAt && S.socket?.closedAt && S.socket.closedAt >= Date.parse(S.stopIssuedAt));
  const stopOk = S.kiriStop && S.kiriStop.status === 0 && closedByStop && S.canvasIdenticalOver3s && S.healthBefore?.ok && !S.healthAfter?.ok;
  c2.push(S.kiriStop ? check('kiri stop causality (throwaway step on container B)', okOr(stopOk), 'see 3-causality stop check') : nc('kiri stop causality'));
  out['2-emulator-location'] = rollup(c2);

  // 3. Causality
  const c3 = [];
  const samples = C.samples || [];
  if (samples.length) {
    const matched = samples.filter((s) => s.canvasFrame !== null);
    const increasing = matched.every((s, i) => i === 0 || s.canvasFrame > matched[i - 1].canvasFrame);
    const close = matched.every((s) => s.healthFrame !== null && Math.abs(s.healthFrame - s.canvasFrame) <= 30);
    c3.push(check('canvas pixels equal a container-stamped frame; stamps advance and track /health frame (|delta| <= 30)', okOr(matched.length >= 4 && increasing && close), { samples, matched: matched.length, increasing, close }));
  } else c3.push(nc('frame correlation'));
  c3.push(S.kiriStop ? check('kiri stop freezes canvas and closes the socket; /health unreachable', okOr(stopOk && S.videoMessagesAfterClose === 0),
    { kiriStop: S.kiriStop, stopIssuedAt: S.stopIssuedAt, socket: S.socket, canvasIdenticalOver3s: S.canvasIdenticalOver3s, canvasDiffOver3s: S.canvasDiffOver3s,
      closedByStop, videoMessagesBeforeStop: S.videoCountBefore, videoMessagesAfterClose: S.videoMessagesAfterClose, healthBefore: S.healthBefore, healthAfter: S.healthAfter, inspectAfter: S.inspectAfter, pageStatus: S.statusText })
    : nc('stop freeze'));
  out['3-causality'] = rollup(c3);

  // 4. Input
  const c4 = [];
  const sent = (I.sent || []).map((s) => s.data);
  const sentHas = (b) => sent.includes(`{"t":"down","b":"${b}"}`) && sent.includes(`{"t":"up","b":"${b}"}`);
  if (I.startChange) {
    c4.push(check(`title idle control <= ${T.idleMax}`, okOr(I.idleControl.changedShare <= T.idleMax), I.idleControl));
    c4.push(check(`Start: page sent START, container frames changed, canvas change >= ${T.sceneMin}, compact ship blob in play (none on title)`,
      okOr(sentHas('START') && I.startContainerResponse?.frame && I.startChange.changedShare >= T.sceneMin && I.shipBlobAfterStart?.compact && !I.shipBlobTitle?.compact),
      { sentStart: sentHas('START'), containerResponse: I.startContainerResponse, canvasChange: I.startChange, shipBlobTitle: I.shipBlobTitle, shipBlobAfterStart: I.shipBlobAfterStart }));
    const d = profile.shipMinDisplacement;
    const si = I.shipIdle; const sl = I.shipAfterLeft; const sr = I.shipAfterRight;
    const idleSteady = Boolean(si && si.framesWithShip >= 10 && si.maxX - si.minX <= 1);
    // Use the leftmost compact blob reached during the held Left window: the
    // ship can drift right again before release, so the last-10 median is not
    // the directional-reach endpoint. The reached frame is saved as evidence.
    const leftReachedX = sl?.minX ?? null;
    const leftMoved = Boolean(idleSteady && leftReachedX !== null && sl.framesWithShip >= 5 && si.medianX - leftReachedX >= profile.leftShipMinDisplacement);
    const leftNearBoundary = Boolean(leftReachedX !== null && leftReachedX <= profile.leftShipMaxX);
    // The track window extends past RIGHT-up, so its last-10 median is still
    // sampling the approach. Use the final canvas frame at release instead.
    const rr = I.shipAtRightRelease;
    // Prefer the last stamped frame with a visible compact blob; a bare canvas
    // read at release can land on a blink frame with no ship pixels at all.
    const rightFinalX = rr?.releasedBlob?.compact && Number.isInteger(rr.releasedBlob.minX) ? rr.releasedBlob.minX
      : rr?.compact && Number.isInteger(rr.minX) ? rr.minX
        : Number.isInteger(rr?.lastCompactX) ? rr.lastCompactX : null;
    const directionalDisplacement = Boolean(leftNearBoundary && rightFinalX !== null && rightFinalX - leftReachedX >= d);
    c4.push(check(`D-pad: held Left reaches x <= ${profile.leftShipMaxX} (>= ${profile.leftShipMinDisplacement} px left of idle), then held Right displaces ship >= ${d} px (final compact RIGHT frame x=${rightFinalX ?? 'n/a'})`,
      okOr(sentHas('LEFT') && sentHas('RIGHT') && idleSteady && leftMoved && leftNearBoundary && directionalDisplacement),
      { sentLeft: sentHas('LEFT'), sentRight: sentHas('RIGHT'), shipIdle: si, shipAfterHoldLeft: sl, shipAfterHoldRight: sr, shipAtRightRelease: rr,
        leftReachedX, rightFinalX, idleSteady, leftMoved, leftNearBoundary, directionalDisplacement,
        method: 'exact-colour ship blob (#18e2e5, rows 190-230, <= 24 px wide); Left endpoint = leftmost compact blob in the held window, Right endpoint = last compact stamped frame before/at release (both frames saved as evidence); no state injected' }));
    // Transient sprites crossing the HUD can dominate a per-pixel modal, so
    // judge the stable white score glyphs rather than raw crop pixels.
    const scoreWindowsStable = Boolean(I.scoreIdleControl?.comparable && I.scoreIdleControl.before?.frameCount >= profile.scoreMinFrames
      && I.scoreIdleControl.after?.frameCount >= profile.scoreMinFrames && I.scoreIdleControl.glyphPixels?.delta === 0);
    const scoreChangedAfterFire = Boolean(I.scoreAfterA?.comparable && I.scoreAfterA.windows?.before?.frameCount >= profile.scoreMinFrames
      && I.scoreAfterA.windows?.after?.frameCount >= profile.scoreMinFrames && I.scoreAfterA.glyphPixels?.delta !== 0);
    c4.push(check('A (held fire): multi-frame modal score crop has stable white glyphs across idle windows and a changed glyph count after A',
      okOr(sentHas('A') && scoreWindowsStable && scoreChangedAfterFire),
      { sentA: sentHas('A'), scoreWindowsStable, scoreChangedAfterFire, scoreIdleControl: I.scoreIdleControl, scoreAfterHoldA: I.scoreAfterA, containerResponse: I.aContainerResponse,
        method: 'idle: per-pixel modal RGB over two 30-stamped-frame windows; after A: same pre-fire modal vs the final post-fire frame; count near-white score glyph pixels so coloured transient sprites are excluded' }));
    // Container-side input: `kiri logs` lines "emulator-host: input down|up <BUTTON> frame=<n>"
    // plus /health inputEvents/lastInput before vs after the inputs.
    const logs = `${r.kiriLogsA?.stdout || ''}\n${r.kiriLogsA?.stderr || ''}`;
    const inputLines = [...logs.matchAll(/emulator-host: input (down|up) ([A-Z]+) frame=(\d+)/g)].map((m) => ({ kind: m[1], button: m[2], frame: Number(m[3]) }));
    const logged = (b) => inputLines.some((l) => l.kind === 'down' && l.button === b) && inputLines.some((l) => l.kind === 'up' && l.button === b);
    const loggedButtons = Object.fromEntries(['START', 'A', 'LEFT', 'RIGHT'].map((b) => [b, logged(b)]));
    const hb = I.healthBeforeInputs?.body;
    const ha = I.healthAfterInputs?.body;
    const healthOk = Boolean(hb && ha && Number.isFinite(ha.inputEvents) && ha.inputEvents > (hb.inputEvents ?? 0) && ha.lastInput && Number.isFinite(ha.lastInput.frame));
    const allLogged = Object.values(loggedButtons).every(Boolean);
    const startLine = inputLines.find((l) => l.kind === 'down' && l.button === 'START');
    const startOrdered = Boolean(startLine && I.startContainerResponse?.frame && startLine.frame <= I.startContainerResponse.frame);
    c4.push(check('container-side button events: kiri logs "emulator-host: input down|up <BUTTON> frame=<n>" for START/A/LEFT/RIGHT, /health inputEvents rises, START logged at or before the first changed container frame',
      okOr(allLogged && healthOk && startOrdered),
      { loggedButtons, inputLines: inputLines.slice(0, 40), inputLineCount: inputLines.length, healthBeforeInputs: hb ? { frame: hb.frame, inputEvents: hb.inputEvents, lastInput: hb.lastInput, held: hb.held } : null,
        healthAfterInputs: ha ? { frame: ha.frame, inputEvents: ha.inputEvents, lastInput: ha.lastInput, held: ha.held } : I.healthAfterInputs,
        startDownLoggedFrame: startLine?.frame ?? null, firstChangedContainerFrameAfterStart: I.startContainerResponse?.frame ?? null, startOrdered, kiriLogsCommand: r.kiriLogsA?.command, kiriLogsStatus: r.kiriLogsA?.status }));
  } else c4.push(nc('input'));
  out['4-input'] = rollup(c4);

  // 5. Video
  const V = r.video;
  out['5-video'] = rollup([V ? check(`>= ${T.fpsMin} distinct container-stamped frames/s from the binary stream`, okOr(V.distinctFramesPerSecond >= T.fpsMin && V.window?.durationMs >= 3000), V) : nc('video')]);

  // 6. Audio
  const Au = r.audio;
  out['6-audio'] = rollup([Au && !Au.error
    ? check('int16 PCM received at the page boundary is non-silent (AC RMS >= 1 in the WAV window); 2 s WAV stored', okOr(Au.wavWindow.acRms >= T.rmsMin && Au.wavWindow.distinctValues > 2), Au)
    : Au ? check('audio capture', FAIL, Au) : nc('audio')]);
  if (out['6-audio']) out['6-audio'].humanListenCheck = 'ABSENT — not performed, not claimed';

  // 7. Saves
  const c7 = [];
  const sv = r.save;
  c7.push(sv ? check('Save in container A changes host checkpoint.json (mtime/size)', okOr(sv.changed && sv.savedMessage), { ...sv, preSave: undefined }) : nc('save'));
  const rs = r.restore;
  const rl = r.reload || {};
  // 0.01 was calibrated on static Table Tennis. In VOID LANCER two ordinary
  // idle frames already differ by ~0.104, and the canvas read ~400 ms after
  // Load has scrolled further (~0.127); a wrong state differs by ~0.174.
  // A relaxed pixel bound is only admissible with deterministic reload.
  const restoreStateCloser = Boolean(rs?.restoredVsPreSave?.changedPixels < rs?.controlPreLoadVsPreSave?.changedPixels);
  const canvasIsStampedFrame = Boolean(rs?.canvasMatch?.matchedFrame !== null && Number.isFinite(rs?.canvasMatch?.newestFrame)
    && Math.abs(rs.canvasMatch.newestFrame - rs.canvasMatch.matchedFrame) <= 30);
  c7.push(rs ? check(`Load in fresh container B restores the pre-save frame (diff < ${T.restoreMax}, above the ~0.104 idle-frame drift) without NES Start; a second Load of the same checkpoint reproduces it exactly`,
    okOr(rs.ok && B.newId && rl.ok && restoreStateCloser && canvasIsStampedFrame),
    { ...rs, idleDriftCalibration: I.inGameIdleDrift, reload: rl, restoreStateCloser, canvasIsStampedFrame,
      thresholdJustification: 'restoreMax raised from 0.01 to 0.14 because two ordinary in-game idle frames differ by 0.10412; 0.14 stays below the 0.17432 wrong-state control; determinism enforced by exact byte equality on a second real Load' }) : nc('restore'));
  out['7-saves'] = rollup(c7);

  if (r.streamErrorA || r.streamErrorB) {
    out.streamFailure = { streamErrorA: r.streamErrorA || null, streamErrorB: r.streamErrorB || null, pageConsoleErrorsA: A.consoleErrors, pageConsoleErrorsB: B.consoleErrors,
      handshakeFromHostA: L.handshakeFromHost, handshakeInContainerA: L.handshakeInContainer, containerFilesA: L.containerEnvPort, handshakeFromHostB: B.handshakeFromHost, status: FAIL };
  }
  const statuses = Object.values(out).map((a) => a.status);
  const verdict = statuses.includes(FAIL) || r.error || r.streamErrorA || r.streamErrorB ? 'FAIL' : statuses.includes(NC) ? 'INCONCLUSIVE' : 'PASS';
  return { assertions: out, verdict };
}

async function runSandboxSession(profile, n, outDir, priorIds) {
  const dir = path.join(outDir, `session-${n}`);
  fs.mkdirSync(dir, { recursive: true });
  const configPath = path.join(ROOT, profile.configPath);
  const container = `gc-${projectId(configPath)}-${profile.service}`;
  const record = { session: n, startedAt: iso(), container, steps: [], appScreenshots: [], streamFrames: [], consoleErrors: [] };
  console.log(`[${profile.id} s${n}] container ${container}`);
  const preexisting = containerInfo(container);
  record.containerAbsentBefore = !preexisting;
  if (preexisting) {
    record.error = `${container} already exists (${preexisting.state}) before the session; not touched`;
  } else {
    const { app, window } = await launchApp(record, profile.initScript, path.join(outDir, `user-data-${n}`));
    try {
      await sandboxFlow(app, window, profile, dir, container, record);
    } catch (error) {
      record.error = String(error.message || error);
      console.error(`  session error: ${error.stack}`);
      await appShot(window, dir, '99-error', record).catch(() => {});
    } finally {
      await app.close().catch(() => {});
      if (containerInfo(container)) {
        record.cleanupForced = kiriRaw(['rm', '-f', container]);
      }
    }
  }
  record.endedAt = iso();
  Object.assign(record, assessSandbox(profile, record, priorIds.length ? priorIds : null));
  for (const sub of [record.containerA, record.containerB]) if (sub) { delete sub.requests; sub.playerResources = sub.playerResources?.slice(0, 60); }
  fs.writeFileSync(path.join(dir, 'session.json'), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`  session ${n} verdict ${record.verdict}: ${Object.entries(record.assertions).map(([k, v]) => `${k}=${v.status}`).join(' ')}`);
  return record;
}

async function sandboxMain(profile, count) {
  const outDir = path.join(ARTIFACTS_ROOT, profile.id);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    test: profile.title, generatedAt: iso(), commit: git(['rev-parse', 'HEAD']),
    dirtyFiles: git(['status', '--porcelain']).split('\n').filter(Boolean),
    command: `node tests/e2e-desktop/run.cjs ${profile.id} ${count}`,
    env: { GAMECOMPOSER_PYTHON: PYTHON, PLAYWRIGHT_CORE: process.env.PLAYWRIGHT_CORE || null, GAMECOMPOSER_ELECTRON: process.env.GAMECOMPOSER_ELECTRON || null, userDataRoot: ARTIFACTS_ROOT },
    desktopPackageVersion: require(path.join(DESKTOP, 'package.json')).version,
    configPath: profile.configPath, openedVia: profile.open, controlsMapping: profile.mapping, thresholds: profile.thresholds,
    disclosedStub: 'shell.openExternal is overridden to open the player URL in an Electron BrowserWindow (instead of the system browser) so Playwright can drive it; the stream probe is a Playwright context init script that wraps the page WebSocket/AudioContext (observes only).',
    hostSaveFile: profile.savePath, hostSaveBefore: hostSaveStat(path.join(ROOT, profile.savePath)),
    sessions: [],
  };
  const ids = [];
  for (let n = 1; n <= count; n++) {
    let record;
    try {
      record = await runSandboxSession(profile, n, outDir, [...ids]);
    } catch (error) {
      console.error(`[${profile.id} s${n}] ${error.stack}`);
      record = { session: n, error: String(error.message || error), verdict: 'FAIL', at: iso() };
    }
    ids.push(record.containerA?.info?.id, record.containerB?.info?.id);
    report.sessions.push(record);
  }
  const verdicts = report.sessions.map((s) => s.verdict);
  const twoSessions = count >= 2 && verdicts.length >= 2;
  report.assertionTable = Object.fromEntries(['1-sandbox', '2-emulator-location', '3-causality', '4-input', '5-video', '6-audio', '7-saves']
    .map((k) => [k, report.sessions.map((s) => s.assertions?.[k]?.status ?? NC)]));
  report.assertionTable['8-two-sessions'] = [twoSessions && verdicts.every((v) => v === 'PASS') ? OBS : verdicts.includes('FAIL') ? FAIL : NC];
  report.verdict = !twoSessions ? 'INCONCLUSIVE' : verdicts.every((v) => v === 'PASS') ? 'PASS' : verdicts.includes('FAIL') ? 'FAIL' : 'INCONCLUSIVE';
  report.hostSaveAfter = hostSaveStat(path.join(ROOT, profile.savePath));
  fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${profile.id}: ${report.verdict} (${verdicts.join(', ')})`);
  console.log(JSON.stringify(report.assertionTable));
}

main().catch((error) => { console.error(error); process.exit(1); });
