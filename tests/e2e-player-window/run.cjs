// Item 186 owner-acceptance E2E: real Electron app from this worktree, real Kiri
// sandbox, real native player window and real overlay toggle screenshots.
//
//   node tests/e2e-player-window/run.cjs
//
// Env: GAMECOMPOSER_PYTHON (default <repo>/.venv/bin/python),
//      PLAYWRIGHT_CORE, GAMECOMPOSER_ELECTRON.
// Only the throwaway container derived from this checkout's config path is
// started; it is removed again at the end. No other sandbox is touched.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { _electron } = require(process.env.PLAYWRIGHT_CORE || '/private/tmp/gc2-e2e-playwright/node_modules/playwright-core');
const { streamProbe } = require('../e2e-desktop/profiles.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const DESKTOP = path.join(ROOT, 'desktop');
const { playerWindowOptions, PLAYER_WINDOW_TITLE } = require(path.join(DESKTOP, 'src', 'player-window.cjs'));
const ARTIFACTS = path.join(__dirname, 'artifacts');
const PYTHON = process.env.GAMECOMPOSER_PYTHON || path.join(ROOT, '.venv', 'bin', 'python');
const ELECTRON = process.env.GAMECOMPOSER_ELECTRON || require(path.join(DESKTOP, 'node_modules', 'electron'));
const CONFIG = path.join(ROOT, 'templates', '02-nes-local-homebrew', 'gamecomposer.yml');
const SERVICE = 'nes';
const PROJECT_ID = crypto.createHash('sha256').update(fs.realpathSync(CONFIG)).digest('hex').slice(0, 12);
const CONTAINER = `gc-${PROJECT_ID}-${SERVICE}`;
const iso = () => new Date().toISOString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function kiri(args) {
  try { return execFileSync('kiri', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return null; }
}

function containerInfo() {
  const raw = kiri(['container', 'inspect', CONTAINER]);
  if (!raw) return null;
  return JSON.parse(raw)[0];
}

async function shot(page, name, record) {
  const file = path.join(ARTIFACTS, `${name}.png`);
  await page.screenshot({ path: file });
  const bytes = fs.readFileSync(file);
  const entry = {
    name, file: path.relative(ROOT, file), bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'), at: iso(),
  };
  record.screenshots.push(entry);
  console.log(`  screenshot ${name}.png ${entry.sha256} (${entry.bytes} bytes)`);
  return entry;
}

function check(record, name, ok, detail) {
  record.checks.push({ name, ok, detail });
  assert.ok(ok, `${name}: ${JSON.stringify(detail)}`);
  console.log(`  ok ${name}`);
}

async function run() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const record = {
    startedAt: iso(), container: CONTAINER, projectId: PROJECT_ID, electron: ELECTRON,
    checks: [], screenshots: [], steps: [],
  };
  if (containerInfo()) throw new Error(`Throwaway container ${CONTAINER} already exists; refusing to touch it.`);

  let app;
  let mainWindow;
  let row;
  try {
    app = await _electron.launch({
      executablePath: ELECTRON, args: [DESKTOP], cwd: DESKTOP,
      env: { ...process.env, GAMECOMPOSER_PYTHON: PYTHON },
    });
    mainWindow = await app.firstWindow();
    await app.context().addInitScript(streamProbe);
    record.app = await app.evaluate(({ app: electronApp }) => ({ name: electronApp.getName(), electron: process.versions.electron, chrome: process.versions.chrome }));

    // Real UI path: open the template, bring the sandbox up, click "Open player".
    await mainWindow.waitForSelector('#runtime-chip[data-state="ready"], #runtime-chip[data-state="ok"]', { timeout: 60_000 }).catch(() => {});
    // Kiri auto-restores other owners' projects on startup; let that settle so
    // it cannot replace our just-opened project state, and dismiss the tour.
    await mainWindow.waitForFunction(() => /Reopened \d+ project/.test(document.querySelector('#sandbox-notice')?.textContent || ''), null, { timeout: 60_000 }).catch(() => {});
    if (await mainWindow.locator('#tour-skip').isVisible().catch(() => false)) await mainWindow.locator('#tour-skip').click();
    const template = mainWindow.locator('button.template[data-id="02-nes-local-homebrew"]');
    await template.waitFor({ state: 'visible', timeout: 60_000 });
    await mainWindow.waitForFunction(() => !document.querySelector('button.template[data-id="02-nes-local-homebrew"]').disabled, null, { timeout: 60_000 });
    await template.click();
    await mainWindow.locator('section.world-card[data-project*="gc-player-window"]').waitFor({ state: 'attached', timeout: 60_000 });
    record.steps.push({ step: 'opened 02-nes-local-homebrew template', at: iso() });

    // Scope every click to this worktree's own project card; owner sandboxes
    // restored from Kiri are visible in the same view and must stay untouched.
    row = mainWindow.locator(`section.world-card[data-project*="gc-player-window"] .svc[data-name="${SERVICE}"]`);
    await row.waitFor({ state: 'visible', timeout: 60_000 });
    await row.locator(`button[aria-label^="Start ${SERVICE}"]:not([disabled])`).waitFor({ timeout: 60_000 });
    await row.locator(`button[aria-label^="Start ${SERVICE}"]`).click();
    record.steps.push({ step: `Start ${SERVICE} (throwaway sandbox)`, at: iso() });
    const deadline = Date.now() + 420_000;
    while (Date.now() < deadline) {
      const status = await row.getAttribute('data-status');
      if (status === 'running' && await row.locator('button.link').count()) break;
      if (status === 'error') throw new Error(`UI error after Up: ${await mainWindow.locator('#sandbox-error').innerText().catch(() => '')}`);
      await wait(1000);
    }
    check(record, 'sandbox is running from this worktree', Boolean(containerInfo()), { container: CONTAINER, state: containerInfo()?.State?.Status });
    record.sandboxUrl = await row.locator('button.link').innerText();

    const playerPromise = app.waitForEvent('window', { timeout: 30_000 });
    await row.locator('button.link').click();
    const player = await playerPromise;
    await player.waitForLoadState('load');
    record.steps.push({ step: 'clicked Open player; native window appeared', at: iso() });

    // (a) Native window: single purpose, correct title/icon policy and game size.
    const { windows, workArea } = await app.evaluate(({ BrowserWindow, screen }) => ({
      windows: BrowserWindow.getAllWindows().map((w) => ({
        title: w.getTitle(), content: w.getContentSize(), outer: w.getSize(), url: w.webContents.getURL(),
      })),
      workArea: screen.getPrimaryDisplay().workAreaSize,
    }));
    record.windows = windows;
    record.workArea = workArea;
    const native = windows.find((w) => w.title === PLAYER_WINDOW_TITLE);
    check(record, 'Open player creates a native Kitty player window', Boolean(native), windows);
    const policy = playerWindowOptions();
    check(record, 'requested game-view window is 1024x960 with brand icon',
      policy.width === 1024 && policy.height === 960 && policy.useContentSize === true && fs.existsSync(policy.icon), policy);
    check(record, 'native window title stays Kitty player after page load', native.title === PLAYER_WINDOW_TITLE, native.title);
    // This host's display work area is 1440x812, so macOS clamps the 960px
    // content height to what fits. Width and aspect ratio stay exact.
    record.sizeClamp = { requested: [policy.width, policy.height], workArea, actual: native.content };
    check(record, 'native window uses the game width and all available height',
      native.content[0] === 1024 && native.content[1] > 700 && native.content[1] <= 960 && native.content[1] <= workArea.height, record.sizeClamp);
    check(record, 'native window loads the loopback player URL', /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])/.test(native.url), native.url);
    check(record, 'only one dedicated player window', windows.filter((w) => w.title === PLAYER_WINDOW_TITLE).length === 1, windows.map((w) => w.title));
    const display = await player.evaluate(() => {
      const rect = document.querySelector('#screen').getBoundingClientRect();
      return { width: rect.width, height: rect.height, inner: [innerWidth, innerHeight], canvas: [document.querySelector('#screen').width, document.querySelector('#screen').height] };
    });
    record.canvasDisplay = display;
    check(record, '256x240 canvas fills the available native game view at its native aspect ratio',
      display.canvas[0] === 256 && display.canvas[1] === 240
      && Math.abs(display.width / display.height - 256 / 240) < 0.01
      && display.height >= native.content[1] - 2 && display.width <= native.content[0] + 2, { display, native });
    await shot(player, 'a-native-player-window', record);

    // (b) Overlay visible with Play / Save / Load and a live stream.
    await player.locator('#start').click();
    await player.waitForFunction(() => window.__gcProbe && window.__gcProbe.video.length > 3 && document.querySelector('#status').textContent.includes('Playing'), null, { timeout: 60_000 });
    const probeVisible = await player.evaluate(() => ({ ...window.__gcProbe.summary(), status: document.querySelector('#status').textContent }));
    check(record, 'stream and audio are running with overlay visible',
      probeVisible.videoCount > 3 && probeVisible.audioMsgCount > 0 && probeVisible.audioContextStates.some((s) => s.state === 'running'),
      { videoCount: probeVisible.videoCount, audioMsgCount: probeVisible.audioMsgCount, audioContextStates: probeVisible.audioContextStates });
    const visibleButtons = await player.evaluate(() => ({
      start: Boolean(document.querySelector('#start')?.offsetParent), save: Boolean(document.querySelector('#save')?.offsetParent),
      load: Boolean(document.querySelector('#load')?.offsetParent), controlsHidden: document.querySelector('#controls').hidden,
    }));
    check(record, 'overlay visibly shows Play, Save and Load', visibleButtons.start && visibleButtons.save && visibleButtons.load && !visibleButtons.controlsHidden, visibleButtons);
    await shot(player, 'b-overlay-visible', record);

    // (c) Hide via the H shortcut: game keeps streaming and playing.
    const beforeHide = await player.evaluate(() => ({ video: window.__gcProbe.video.length, audio: window.__gcProbe.audio.length }));
    await player.keyboard.press('h');
    await player.waitForFunction(() => document.body.dataset.controls === 'hidden' && document.querySelector('#controls').hidden, null, { timeout: 5_000 });
    const hiddenState = await player.evaluate(() => ({
      toggle: document.querySelector('#toggle-controls').textContent, expanded: document.querySelector('#toggle-controls').getAttribute('aria-expanded'),
      hintVisible: Boolean(document.querySelector('#hidden-hint').offsetParent), startVisible: Boolean(document.querySelector('#start').offsetParent),
    }));
    check(record, 'H hides the overlay and keeps a restore hint', hiddenState.toggle === 'Show controls (H)' && hiddenState.expanded === 'false' && hiddenState.hintVisible && !hiddenState.startVisible, hiddenState);
    await player.waitForTimeout(1800);
    const afterHide = await player.evaluate(() => ({
      video: window.__gcProbe.video.length, audio: window.__gcProbe.audio.length,
      socketClosedAt: window.__gcProbe.sockets.at(-1)?.closedAt,
      audioStates: window.__gcProbe.summary().audioContextStates.map((s) => s.state),
    }));
    check(record, 'video frames keep arriving while controls are hidden', afterHide.video > beforeHide.video + 20, { beforeHide, afterHide });
    check(record, 'audio keeps arriving while controls are hidden', afterHide.audio > beforeHide.audio, { beforeHide, afterHide });
    check(record, 'stream socket and AudioContext stay open while hidden', !afterHide.socketClosedAt && afterHide.audioStates.includes('running'), afterHide);
    await shot(player, 'c-overlay-hidden-game-running', record);

    // (d) Show again via the always-visible toggle button.
    await player.locator('#toggle-controls').click();
    await player.waitForFunction(() => document.body.dataset.controls === 'visible' && !document.querySelector('#controls').hidden, null, { timeout: 5_000 });
    const restored = await player.evaluate(() => ({
      start: Boolean(document.querySelector('#start').offsetParent), save: Boolean(document.querySelector('#save').offsetParent),
      load: Boolean(document.querySelector('#load').offsetParent), hintVisible: Boolean(document.querySelector('#hidden-hint').offsetParent),
      toggle: document.querySelector('#toggle-controls').textContent,
    }));
    check(record, 'toggle restores Play, Save and Load', restored.start && restored.save && restored.load && !restored.hintVisible && restored.toggle === 'Hide controls (H)', restored);
    await shot(player, 'd-overlay-shown-again', record);
    record.endedAt = iso();
  } catch (error) {
    record.error = String(error?.stack || error);
    console.error(record.error);
    if (mainWindow) await shot(mainWindow, '99-error', record).catch(() => {});
  } finally {
    // Stop only the throwaway sandbox created by this run.
    if (containerInfo()) {
      record.steps.push({ step: `Down ${SERVICE} (throwaway)`, at: iso() });
      await row.locator(`button[aria-label^="More actions for ${SERVICE}"]`).click().catch(() => {});
      await row.locator('button[role="menuitem"]', { hasText: 'Remove containers' }).click().catch(() => {});
      await mainWindow.locator('#worlds-confirm-ok').click().catch(() => {});
      const cleanupDeadline = Date.now() + 90_000;
      while (Date.now() < cleanupDeadline && containerInfo()) await wait(1000);
    }
    record.containerRemoved = !containerInfo();
    await app?.close().catch(() => {});
    fs.writeFileSync(path.join(ARTIFACTS, 'report.json'), `${JSON.stringify(record, null, 2)}\n`);
  }
  if (record.error || !record.containerRemoved) process.exitCode = 1;
  else console.log(`PASS ${record.checks.length} checks, ${record.screenshots.length} screenshots, throwaway container removed`);
}

run();
