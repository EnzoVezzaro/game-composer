// Two fresh, headed-browser sessions against the unmodified shipped SNES player.
// Real START GAME click, then the upstream-correct START/A sequence followed by
// movement toward the garden's to_patch trigger. Canvas element frames only.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const ART = path.join(__dirname, 'artifacts');
const PLAYER_URL = process.env.PLAYER_URL || 'http://127.0.0.1:5601/';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const iso = () => new Date().toISOString();

// The frame counter is a WASM export exposed at gameManager.functions.getFrameNum.
const FRAME_FN = `(() => {
  const f = window.EJS_emulator && EJS_emulator.gameManager &&
    EJS_emulator.gameManager.functions && EJS_emulator.gameManager.functions.getFrameNum;
  return typeof f === 'function' ? f() : null;
})()`;

async function capture(page, session, name) {
  const canvas = page.locator('#game canvas').last();
  const file = path.join(session.dir, name + '.png');
  await canvas.screenshot({ path: file });
  const buf = fs.readFileSync(file);
  const meta = await page.evaluate(`({
    frameCount: ${FRAME_FN},
    canvas: (() => { const c = [...document.querySelectorAll('#game canvas')]
      .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      return c ? { width: c.width, height: c.height, clientWidth: c.clientWidth, clientHeight: c.clientHeight } : null; })(),
    started: EJS_emulator.started, paused: EJS_emulator.paused,
    activeElement: document.activeElement && document.activeElement.id,
  })`);
  // Independent rAF capture: confirms a blank is on the GL framebuffer, not a
  // screenshot artifact of a cleared preserveDrawingBuffer=false back buffer.
  let raf = null;
  try {
    const url = await page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => {
        const c = [...document.querySelectorAll('#game canvas')]
          .sort((a, b) => b.width * b.height - a.width * a.height)[0];
        resolve(c ? c.toDataURL('image/png') : null);
      });
    }));
    if (url) {
      const rbuf = Buffer.from(url.split(',')[1], 'base64');
      raf = { bytes: rbuf.length, sha256: sha(rbuf) };
    }
  } catch (e) { raf = { error: String(e) }; }
  const rec = {
    name, file: path.relative(ROOT, file), iso: iso(),
    bytes: buf.length, sha256: sha(buf), ...meta, raf,
  };
  session.frames.push(rec);
  session.events.push({ event: 'frame', name, iso: rec.iso, frameCount: rec.frameCount,
    sha256: rec.sha256, bytes: rec.bytes, raf });
  console.log(`[s${session.n}] frame ${name} sha=${rec.sha256.slice(0, 12)} fc=${rec.frameCount}`);
  return rec;
}

async function press(page, session, key, ms, label) {
  const before = await page.evaluate(`({ t: performance.now(), frameCount: ${FRAME_FN} })`);
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  const after = await page.evaluate(`({ t: performance.now(), frameCount: ${FRAME_FN} })`);
  const rec = { label, key, holdMs: ms, iso: iso(), before, after };
  session.presses.push(rec);
  session.events.push({ event: 'press', ...rec });
}

function installInputProbe(page, session) {
  return page.evaluate(() => {
    window.__inputLog = [];
    const gm = EJS_emulator.gameManager;
    const high = gm.simulateInput.bind(gm);
    gm.simulateInput = function (player, index, value) {
      window.__inputLog.push({ layer: 'gameManager.simulateInput', player, index, value,
        t: performance.now(), iso: new Date().toISOString() });
      return high(player, index, value);
    };
    const cwrap = gm.functions && gm.functions.simulateInput;
    if (cwrap) {
      gm.functions.simulateInput = function (player, index, value) {
        window.__inputLog.push({ layer: 'cwrap(simulate_input)', player, index, value,
          t: performance.now(), iso: new Date().toISOString() });
        return cwrap(player, index, value);
      };
    }
  });
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const sessions = [];
  for (const n of [1, 2]) {
    const dir = path.join(ART, `session-${n}`);
    fs.mkdirSync(dir, { recursive: true });
    const s = { n, dir, frames: [], presses: [], events: [], inputLog: [],
      consoleErrors: [], httpErrors: [], failedRequests: [] };
    const browser = await chromium.launch({ channel: 'chrome', headless: false });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    s.events.push({ event: 'browser-launched', iso: iso(), version: browser.version(),
      headless: false, context: `fresh-${n}` });
    page.on('console', m => { if (m.type() === 'error') s.consoleErrors.push(m.text()); });
    page.on('pageerror', e => s.consoleErrors.push('PAGEERROR: ' + e.message));
    page.on('response', r => { if (r.status() >= 400) s.httpErrors.push({ status: r.status(), url: r.url() }); });
    page.on('requestfailed', r => s.failedRequests.push({ url: r.url(), error: r.failure() && r.failure().errorText }));

    await page.goto(PLAYER_URL, { waitUntil: 'load' });
    await page.locator('.ejs_start_button').waitFor({ state: 'visible', timeout: 30000 });
    s.startButtonText = await page.locator('.ejs_start_button').innerText();
    s.events.push({ event: 'start-button-visible', iso: iso(), text: s.startButtonText });
    await page.locator('.ejs_start_button').click();
    s.events.push({ event: 'start-clicked', iso: iso() });
    await page.waitForFunction(() => window.EJS_emulator && EJS_emulator.started && !EJS_emulator.paused,
      { timeout: 60000 });
    await page.waitForTimeout(5000);
    s.state = await page.evaluate(() => ({
      started: EJS_emulator.started, paused: EJS_emulator.paused,
      failedToStart: EJS_emulator.failedToStart, ejsVersion: EJS_emulator.ejsVersion,
      gameUrl: EJS_emulator.config && EJS_emulator.config.gameUrl,
      keyMap: (() => {
        const c = EJS_emulator.defaultControllers && EJS_emulator.defaultControllers[0];
        const b = c && (Array.isArray(c) ? c : c.buttons);
        return b && b.map(x => Array.isArray(x) ? x.slice(0, 3) : [x.index, x.key, x.name]);
      })(),
    }));

    await installInputProbe(page, s);
    await capture(page, s, '00-after-start-click');

    // Upstream main.c: show_start_menu() breaks on START or A. Use START
    // (index 3), the documented affordance, then A (index 8) for the garden
    // intro dialogue and interactions.
    await press(page, s, 'Enter', 150, 'START (index 3)');
    await page.waitForTimeout(1200);
    await capture(page, s, '01-after-start');

    await press(page, s, 'z', 150, 'A / BUTTON_1 (index 8)');
    await page.waitForTimeout(1200);
    await capture(page, s, '02-after-a');

    // Intended in-game route: garden_hub -> to_patch trigger at y<16.
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1500);
    await capture(page, s, '03a-up-held');
    await page.waitForTimeout(1500);
    await page.keyboard.up('ArrowUp');
    s.events.push({ event: 'press', label: 'DPAD_UP hold (index 4)', key: 'ArrowUp', holdMs: 3000, iso: iso() });
    await page.waitForTimeout(1000);
    await capture(page, s, '03-after-up');

    await press(page, s, 'z', 150, 'A interact attempt (index 8)');
    await page.waitForTimeout(1200);
    await capture(page, s, '04-after-a-interact');

    await page.waitForTimeout(3000);
    await capture(page, s, '05-final');

    s.inputLog = await page.evaluate(() => window.__inputLog);
    s.finalState = await page.evaluate(`({ started: EJS_emulator.started, paused: EJS_emulator.paused,
      frameCount: ${FRAME_FN}, activeElement: document.activeElement && document.activeElement.id })`);
    s.events.push({ event: 'session-end', iso: iso(), finalState: s.finalState });
    fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(s, (k, v) => k === 'dir' ? undefined : v, 2) + '\n');
    fs.writeFileSync(path.join(dir, 'input-boundary.txt'),
      s.inputLog.map((x, i) => `${String(i + 1).padStart(3, '0')}  ${x.layer}  player=${x.player} index=${x.index} value=${x.value} t=${Math.round(x.t)}ms ${x.iso}\n`).join(''));
    console.log(`[s${n}] errors console=${s.consoleErrors.length} http=${s.httpErrors.length} failed=${s.failedRequests.length} inputs=${s.inputLog.length}`);
    sessions.push(s);
    await browser.close();
  }
  fs.writeFileSync(path.join(ART, 'sessions.json'), JSON.stringify(sessions.map(s => ({
    session: s.n, state: s.state, frames: s.frames.map(f => ({ name: f.name, sha256: f.sha256,
      bytes: f.bytes, frameCount: f.frameCount, raf: f.raf })),
    presses: s.presses, inputLogCount: s.inputLog.length,
    consoleErrors: s.consoleErrors, httpErrors: s.httpErrors, failedRequests: s.failedRequests,
    finalState: s.finalState,
  })), null, 2) + '\n');
})().catch(e => { console.error(e); process.exit(1); });
