// Diagnostic exploration of the shipped SNES player with real browser input.
// This is an unreleased probe: the bounded evidence run is run.js.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const OUT = path.join(__dirname, 'artifacts', 'diagnostic');
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const stamp = () => new Date().toISOString();
const URL = process.env.PLAYER_URL || 'http://127.0.0.1:5601/';

function evt(o) { log.push({ iso: stamp(), ...o }); console.log(JSON.stringify(log[log.length - 1])); }

const FRAME_FN = `(() => {
  const e = window.EJS_emulator;
  const paths = [
    e && e._get_current_frame_count,
    e && e.gameManager && e.gameManager._get_current_frame_count,
    e && e.gameManager && e.gameManager.functions && e.gameManager.functions._get_current_frame_count,
    window.Module && window.Module._get_current_frame_count,
  ];
  const f = paths.find(x => typeof x === 'function');
  return f ? f() : null;
})()`;

async function frame(page, name) {
  const canvases = await page.evaluate(() => [...document.querySelectorAll('#game canvas')].map(c => ({
    w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight,
  })));
  const loc = page.locator('#game canvas').last();
  const p = path.join(OUT, name + '.png');
  await loc.screenshot({ path: p });
  const b = fs.readFileSync(p);
  const fc = await page.evaluate(FRAME_FN);
  let du = null;
  try {
    du = await page.evaluate(() => new Promise(res => {
      requestAnimationFrame(() => {
        const c = [...document.querySelectorAll('#game canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
        res(c ? c.toDataURL('image/png') : null);
      });
    }));
  } catch (e) { du = 'ERR:' + e.message; }
  let duBuf = null, duSha = null;
  if (du && !du.startsWith('ERR:')) {
    duBuf = Buffer.from(du.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, name + '.raf.png'), duBuf);
    duSha = crypto.createHash('sha256').update(duBuf).digest('hex');
  }
  const rec = {
    event: 'frame', name, file: path.relative(__dirname, p), bytes: b.length,
    sha256: crypto.createHash('sha256').update(b).digest('hex'),
    frameCount: fc, canvases, rafSha256: duSha, rafBytes: duBuf ? duBuf.length : null,
  };
  evt(rec);
  return rec;
}

async function press(page, key, ms, label) {
  const before = await page.evaluate(`({ p: performance.now(), fc: ${FRAME_FN} })`);
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  evt({ event: 'press', label, key, holdMs: ms, atMs: before.p, frameCountBefore: before.fc });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const consoleErrors = [], httpErrors = [], failed = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push('PAGEERROR: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) httpErrors.push([r.status(), r.url()]); });
  page.on('requestfailed', r => failed.push([r.url(), r.failure() && r.failure().errorText]));
  evt({ event: 'launched', version: browser.version(), url: URL });
  await page.goto(URL, { waitUntil: 'load' });
  await page.locator('.ejs_start_button').waitFor({ state: 'visible', timeout: 30000 });
  evt({ event: 'start-button-visible', text: await page.locator('.ejs_start_button').innerText() });
  await page.locator('.ejs_start_button').click();
  evt({ event: 'start-clicked' });
  await page.waitForFunction(() => window.EJS_emulator && window.EJS_emulator.started && !window.EJS_emulator.paused, { timeout: 30000 });
  await page.waitForTimeout(5000);
  evt({ event: 'state', state: await page.evaluate(() => ({
    started: EJS_emulator.started, paused: EJS_emulator.paused,
    failedToStart: EJS_emulator.failedToStart, ejsVersion: EJS_emulator.ejsVersion,
    gameUrl: EJS_emulator.config && EJS_emulator.config.gameUrl,
    active: document.activeElement && document.activeElement.id,
    keymap: (() => {
      const c = EJS_emulator.defaultControllers && EJS_emulator.defaultControllers[0];
      if (!c) return null;
      const b = Array.isArray(c) ? c : c.buttons;
      return b && b.map(x => Array.isArray(x) ? x : [x.index, x.key, x.name]);
    })(),
  })) });
  await page.evaluate(() => {
    window.__inputLog = [];
    const gm = EJS_emulator.gameManager;
    const o1 = gm.simulateInput.bind(gm);
    gm.simulateInput = function (p, i, v) { window.__inputLog.push({ layer: 'gameManager.simulateInput', player: p, index: i, value: v, t: performance.now() }); return o1(p, i, v); };
    const f = gm.functions && gm.functions.simulateInput;
    if (f) {
      gm.functions.simulateInput = function (p, i, v) { window.__inputLog.push({ layer: 'cwrap(simulate_input)', player: p, index: i, value: v, t: performance.now() }); return f(p, i, v); };
    }
  });
  await frame(page, '00-after-start-click');
  await press(page, 'Enter', 150, 'START key');
  await page.waitForTimeout(1200);
  await frame(page, '01-after-start-key');
  await press(page, 'z', 150, 'A key (BUTTON_1)');
  await page.waitForTimeout(1200);
  await frame(page, '02-after-a-key');
  await press(page, 'ArrowRight', 900, 'DPAD_RIGHT held');
  await page.waitForTimeout(500);
  await frame(page, '03-after-right');
  await press(page, 'ArrowDown', 900, 'DPAD_DOWN held');
  await page.waitForTimeout(500);
  await frame(page, '04-after-down');
  await press(page, 'z', 150, 'A key second (interact)');
  await page.waitForTimeout(1200);
  await frame(page, '05-after-a-second');
  await page.waitForTimeout(3000);
  await frame(page, '06-settled');
  evt({ event: 'inputLog', log: await page.evaluate(() => window.__inputLog) });
  evt({ event: 'final-state', state: await page.evaluate(`({ started: EJS_emulator.started, paused: EJS_emulator.paused, fc: ${FRAME_FN} })`), consoleErrors, httpErrors, failed });
  fs.writeFileSync(path.join(OUT, 'diag.json'), JSON.stringify(log, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
