// Real browser session against one running Game Composer sandbox.
// Starts the pinned EmulatorJS player, delivers deterministic input through the
// page boundary, and captures before/after canvas frames with SHA-256.
// Inputs (env): PLAYER_URL, EVIDENCE_DIR, ENTRY_ID, PLATFORM, CORE, GAME_TITLE.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const iso = () => new Date().toISOString();
const dir = process.env.EVIDENCE_DIR;
const id = process.env.ENTRY_ID || 'entry';
fs.mkdirSync(dir, { recursive: true });

const FRAME_FN = `(() => {
  const f = window.EJS_emulator && EJS_emulator.gameManager &&
    EJS_emulator.gameManager.functions && EJS_emulator.gameManager.functions.getFrameNum;
  return typeof f === 'function' ? f() : null;
})()`;

async function canvasShot(page, name) {
  const file = path.join(dir, `${id}-${name}.png`);
  const canvas = page.locator('#game canvas').last();
  await canvas.screenshot({ path: file });
  const bytes = fs.readFileSync(file);
  return { file, bytes: bytes.length, sha256: sha(bytes) };
}

(async () => {
  const events = [];
  const errors = [];
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  const response = await page.goto(process.env.PLAYER_URL, { waitUntil: 'load' });
  events.push({ at: iso(), event: 'goto', status: response && response.status() });
  await page.locator('.ejs_start_button').waitFor({ state: 'visible', timeout: 45000 });
  await page.locator('.ejs_start_button').click();
  events.push({ at: iso(), event: 'start-click' });
  await page.waitForFunction(() => window.EJS_emulator && EJS_emulator.started && !EJS_emulator.paused,
                             null, { timeout: 90000 });
  await page.waitForTimeout(3500);
  const state = await page.evaluate(`({ started: EJS_emulator.started, paused: EJS_emulator.paused,
    failedToStart: EJS_emulator.failedToStart, ejsVersion: EJS_emulator.ejsVersion,
    system: EJS_emulator.config && EJS_emulator.config.system,
    gameUrl: EJS_emulator.config && EJS_emulator.config.gameUrl, frameCount: ${FRAME_FN} })`);
  const before = await canvasShot(page, 'before');
  events.push({ at: iso(), event: 'before-frame', sha256: before.sha256, frameCount: state.frameCount });

  const keys = ['START', 'BUTTON_2', 'DPAD_UP', 'DPAD_RIGHT', 'BUTTON_1'];
  const inputs = [];
  for (const key of keys) {
    const ok = await page.evaluate((k) => window.__GC_INPUT__(k, true), key);
    await page.waitForTimeout(180);
    await page.evaluate((k) => window.__GC_INPUT__(k, false), key);
    inputs.push({ button: key, accepted: !!ok });
    await page.waitForTimeout(220);
  }
  await page.waitForTimeout(1800);
  const after = await canvasShot(page, 'after');
  const finalState = await page.evaluate(`({ started: EJS_emulator.started, paused: EJS_emulator.paused,
    frameCount: ${FRAME_FN}, inputLog: window.__GC_INPUT_LOG__ || [] })`);
  events.push({ at: iso(), event: 'after-frame', sha256: after.sha256, frameCount: finalState.frameCount,
                inputCount: finalState.inputLog.length });

  const checks = {
    player_http_ok: !!response && response.ok(),
    emulator_started: state.started === true && state.paused === false,
    core_matches: state.system === process.env.CORE,
    frame_captured: before.bytes > 100,
    input_reached_core: inputs.some((i) => i.accepted) && finalState.inputLog.some((x) => x.ok),
    frame_changed: before.sha256 !== after.sha256,
    frames_advanced: typeof finalState.frameCount === 'number' && typeof state.frameCount === 'number'
      && finalState.frameCount > state.frameCount,
  };
  const report = {
    at: iso(), entryId: id, platform: process.env.PLATFORM, core: process.env.CORE,
    game: process.env.GAME_TITLE, playerUrl: process.env.PLAYER_URL,
    state, finalState, inputs, events, consoleErrors: errors,
    frames: { before, after }, checks,
    status: Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL',
  };
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(report, null, 2) + '\n');
  console.log(`${id} ${report.status} core=${state.system} frames=${state.frameCount}->${finalState.frameCount} ` +
              `inputs=${finalState.inputLog.length} sha=${before.sha256.slice(0, 10)}->${after.sha256.slice(0, 10)}`);
  await browser.close();
  if (report.status !== 'PASS') process.exitCode = 1;
})().catch((e) => {
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ at: iso(), entryId: id,
    status: 'BLOCKED', error: String(e && e.stack || e) }, null, 2) + '\n');
  console.error(`${id} BLOCKED ${e && e.message || e}`);
  process.exit(2);
});
