// Owner-acceptance E2E: drives the real Game Composer desktop app with
// Playwright's Electron driver, launches a real Kiri sandbox from the UI,
// opens the player link the app shows, and records idle-vs-input frames.
//
//   node tests/e2e-desktop/run.cjs <snes|nes> [sessions=2]
//
// Env: GAMECOMPOSER_PYTHON (default: <repo>/.venv/bin/python),
//      PLAYWRIGHT_CORE (default: /private/tmp/gc2-e2e-playwright/node_modules/playwright-core).
// Only the container derived from this checkout's config path is touched.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { frameStats, pixelDiff } = require('./png.cjs');
const { PROFILES } = require('./profiles.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const DESKTOP = path.join(ROOT, 'desktop');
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

async function launchApp(record) {
  const electronBinary = require(path.join(DESKTOP, 'node_modules', 'electron'));
  const app = await _electron.launch({
    executablePath: electronBinary,
    args: [DESKTOP],
    cwd: DESKTOP,
    env: { ...process.env, GAMECOMPOSER_PYTHON: PYTHON },
  });
  const window = await app.firstWindow();
  record.app = await app.evaluate(({ app: electronApp }) => ({
    name: electronApp.getName(),
    version: electronApp.getVersion(),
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
  await window.locator(`tr[data-name="${profile.service}"]`).waitFor({ state: 'visible', timeout: 60_000 });
  record.steps.push({ step: 'sandboxes view shows the service row', at: iso() });
}

async function launchSandbox(window, profile, dir, record) {
  const row = window.locator(`tr[data-name="${profile.service}"]`);
  await window.locator(`button[aria-label="Up ${profile.service}"]:not([disabled])`).waitFor({ timeout: 60_000 });
  record.launchClickedAt = iso();
  record.steps.push({ step: `click "Up ${profile.service}"`, at: record.launchClickedAt });
  await window.locator(`button[aria-label="Up ${profile.service}"]`).click();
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
    health: await row.locator('td[data-label="Health"]').innerText(),
    notice: await window.locator('#sandbox-notice').innerText(),
  };
  await wait(2500);
  record.ui.health = await row.locator('td[data-label="Health"]').innerText();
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

  const { app, window } = await launchApp(record);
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
    await window.locator(`tr[data-name="${profile.service}"] button.link`).click();
    const page = await playerPromise;
    page.on('request', (request) => record.playerRequests.push(request.url()));
    page.on('console', (message) => { if (message.type() === 'error') record.consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => record.consoleErrors.push(`PAGEERROR ${error.message}`));
    await page.waitForLoadState('load');
    // Requests issued before the listener attached: read them from the page.
    record.playerResources = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
    record.openedUrls = await app.evaluate(() => globalThis.__gcOpened);
    record.playerUrl = page.url();
    await profile.prepare(page, record);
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
    await window.locator(`button[aria-label="Down ${profile.service}"]`).click();
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline && containerInfo(container)) await wait(1000);
    await wait(1500);
    record.uiAfterDown = await window.locator(`tr[data-name="${profile.service}"] .pill`).first().innerText();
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
  const outDir = path.join(__dirname, 'artifacts', profile.id);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    test: profile.title,
    generatedAt: iso(),
    commit: git(['rev-parse', 'HEAD']),
    dirtyFiles: git(['status', '--porcelain']).split('\n').filter(Boolean),
    desktopPackageVersion: require(path.join(DESKTOP, 'package.json')).version,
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

main().catch((error) => { console.error(error); process.exit(1); });
