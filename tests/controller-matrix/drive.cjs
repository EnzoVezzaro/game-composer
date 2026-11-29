// Drives one Kitty player page through every local input path and records
// engine-level evidence: what the engine received, plus canvas frames before
// and after the input. Shared by run.cjs (browsers, Electron) and phone.cjs.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let PNG = null;
for (const candidate of [process.env.PLAYWRIGHT_CORE, '/Users/mac/.local/lib/node_modules/playwright/node_modules/playwright-core']) {
  if (!candidate) continue;
  try { ({ PNG } = require(path.join(candidate, 'lib', 'utilsBundle'))); break; } catch { /* try next */ }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

// Engine codes a Kitty button must reach, read from the shipped player shell:
// templates/_shared/player-shell/build.cjs EJS_INPUT_HOOK (BUTTON_2=0,
// BUTTON_4=1, BUTTON_1=8, BUTTON_3=9) and the jsnes NES_CONTROLLER constants.
// The shell input boundary is logged for every engine; engine indexes below are
// corroborating evidence, not the pass criterion.
const EXPECTED = {
  emulatorjs: { A: 0, B: 1, SELECT: 2, START: 3, UP: 4, DOWN: 5, LEFT: 6, RIGHT: 7, X: 8, Y: 9, L: 10, R: 11 },
  jsnes: { A: 0, B: 1, SELECT: 2, START: 3, UP: 4, DOWN: 5, LEFT: 6, RIGHT: 7 },
};
// W3C "standard" gamepad layout the synthetic pad reports.
const STANDARD_PAD = { A: 0, B: 1, X: 2, Y: 3, L: 4, R: 5, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// Installed before any page script. The synthetic pad is invisible until a
// test enables it, so engines see "no gamepad" unless the gamepad path runs.
const INIT_SCRIPT = `(() => {
  const pad = { id: 'Kitty synthetic standard gamepad', index: 0, connected: true, mapping: 'standard',
    timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  const state = { enabled: false, pad };
  state.set = (i, down) => { pad.buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 }; pad.timestamp = performance.now(); };
  state.axis = (i, v) => { pad.axes[i] = v; pad.timestamp = performance.now(); };
  window.__MX_PAD__ = state;
  const original = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : null;
  try {
    Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: function () {
      return state.enabled ? [pad, null, null, null] : (original ? original() : []);
    } });
  } catch (error) { window.__MX_PAD_ERROR__ = String(error); }
  window.__MX_LOG__ = [];
  const log = (entry) => window.__MX_LOG__.push(Object.assign({ at: Math.round(performance.now()) }, entry));
  window.__MX_PUSH__ = log;
  const send = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    if (typeof data === 'string' && data.length < 200) {
      try { const msg = JSON.parse(data); if (msg.t === 'down' || msg.t === 'up') log({ engine: 'stream', t: msg.t, b: msg.b, url: this.url }); } catch (_) {}
    }
    return send.call(this, data);
  };
  const fetchImpl = window.fetch;
  window.fetch = function (input, init) {
    const url = String(input && input.url || input);
    const promise = fetchImpl.apply(this, arguments);
    if (/\\/input$/.test(url)) {
      promise.then((r) => log({ engine: 'frame', body: init && init.body, status: r.status }),
        (e) => log({ engine: 'frame', body: init && init.body, error: String(e) }));
    }
    return promise;
  };
})();`;

// Wraps the engine entry points once the engine object exists.
async function instrumentEngine(page, engine) {
  return page.evaluate((kind) => {
    const log = window.__MX_PUSH__;
    if (kind === 'emulatorjs') {
      const gm = window.EJS_emulator && window.EJS_emulator.gameManager;
      if (!gm || gm.__mx) return Boolean(gm);
      const original = gm.simulateInput.bind(gm);
      window.__MX_SRC__ = 'ejs-native';
      gm.simulateInput = function (player, index, value) {
        log({ engine: 'emulatorjs', src: window.__MX_SRC__, player, index, value });
        return original(player, index, value);
      };
      for (const hook of ['__GC_INPUT__', '__GC_SNES_INPUT__']) {
        const fn = window[hook];
        if (typeof fn !== 'function') continue;
        window[hook] = function () {
          window.__MX_SRC__ = 'kitty';
          try { return fn.apply(this, arguments); } finally { window.__MX_SRC__ = 'ejs-native'; }
        };
      }
      gm.__mx = true;
      return true;
    }
    if (kind === 'jsnes') {
      const proto = window.jsnes && window.jsnes.NES && window.jsnes.NES.prototype;
      if (!proto || proto.__mx) return Boolean(proto);
      const down = proto.buttonDown; const up = proto.buttonUp;
      proto.buttonDown = function (player, code) { log({ engine: 'jsnes', t: 'down', player, index: code }); return down.call(this, player, code); };
      proto.buttonUp = function (player, code) { log({ engine: 'jsnes', t: 'up', player, index: code }); return up.call(this, player, code); };
      proto.__mx = true;
      return true;
    }
    return true;
  }, engine);
}

function screenSelector(engine) {
  if (engine === 'emulatorjs') return '#game canvas';
  if (engine === 'frame') return '#frame';
  if (engine === 'jsnes') return '#screen canvas';
  return '#screen';
}

async function frame(page, engine) {
  const locator = page.locator(screenSelector(engine)).last();
  const png = await locator.screenshot({ timeout: 10_000 });
  return png;
}

function diffFraction(a, b) {
  if (!PNG) return a.equals(b) ? 0 : null;
  const x = PNG.sync.read(a); const y = PNG.sync.read(b);
  if (x.width !== y.width || x.height !== y.height) return 1;
  let changed = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 24) changed++;
  }
  return changed / (x.width * x.height);
}

async function startEngine(page, target, log) {
  const { engine } = target;
  await page.waitForSelector('#start', { timeout: 30_000 });
  if (engine === 'emulatorjs') {
    await page.waitForFunction(() => window.EJS_emulator && document.querySelector('.ejs_start_button'), null, { timeout: 60_000 });
  }
  if (engine === 'jsnes') {
    await page.waitForFunction(() => window.jsnes && window.jsnes.NES, null, { timeout: 30_000 });
    await instrumentEngine(page, engine);
  }
  await page.click('#start');
  log('clicked Play');
  if (engine === 'emulatorjs') {
    await page.waitForFunction(() => window.EJS_emulator && EJS_emulator.started && EJS_emulator.gameManager, null, { timeout: 120_000 });
    await sleep(5000);
    await instrumentEngine(page, engine);
  } else if (engine === 'stream') {
    await page.waitForFunction(() => /Playing/.test(document.querySelector('#status')?.textContent || ''), null, { timeout: 30_000 });
    await sleep(1500);
  } else if (engine === 'jsnes') {
    await page.waitForSelector('#screen canvas', { timeout: 30_000 });
    await sleep(2500);
  } else if (engine === 'frame') {
    await page.waitForFunction(() => { const i = document.querySelector('#frame'); return i && i.naturalWidth > 0; }, null, { timeout: 120_000 });
    await sleep(3000);
  }
  // Universal, engine-independent evidence: every path (keyboard, Gamepad API,
  // on-screen pad) ends at KittyPlayerShell.adapter.press(name, down). Instrument
  // that boundary so jsnes (whose NES.prototype hooks are not reachable from
  // the page after the bundle loads) still has engine-level evidence.
  const hooked = await page.evaluate(() => {
    const shell = window.KittyPlayerShell;
    const adapter = shell && shell.adapter;
    if (!adapter || adapter.__mx) return false;
    const original = adapter.press;
    adapter.press = function (name, down) {
      window.__MX_PUSH__({ engine: 'shell', t: down ? 'down' : 'up', b: name });
      return original.call(this, name, down);
    };
    adapter.__mx = true;
    return true;
  });
  log(`engine ${engine} running; shell input probe ${hooked ? 'installed' : 'ALREADY INSTALLED'}`);
}

async function playerConfig(page) {
  return page.evaluate(() => (window.KittyPlayerShell && window.KittyPlayerShell.config) || window.__GC_PLAYER_CONFIG__ || {});
}

async function clearLog(page) { await page.evaluate(() => { window.__MX_LOG__.length = 0; }); }
async function readLog(page) { return page.evaluate(() => window.__MX_LOG__.slice()); }

// Expected evidence for one Kitty button name on this engine.
function expectation(engine, name) {
  if (engine === 'emulatorjs') return { shell: name, index: EXPECTED.emulatorjs[name] };
  if (engine === 'jsnes') return { shell: name, index: EXPECTED.jsnes[name] };
  if (engine === 'stream') return { shell: name, b: name };
  if (engine === 'frame') return { shell: name, key: name.toLowerCase() };
  return { shell: name };
}

// A controller path passes when the button reaches the shell input boundary
// with the right name and no other button fires at the same time. Engine codes
// (WebSocket message, EJS simulateInput index) are corroborating evidence.
// Extra EJS-native codes are recorded separately: they come from EmulatorJS's
// own keyboard handling, not from the Kitty input path under test.
function judgePress(engine, name, entries) {
  const want = expectation(engine, name);
  const shellDowns = entries.filter((e) => e.engine === 'shell' && e.t === 'down');
  const reached = shellDowns.some((e) => e.b === name);
  const conflicting = [...new Set(shellDowns.filter((e) => e.b !== name).map((e) => e.b))];
  let engineHit = null;
  let nativeExtras = [];
  if (engine === 'stream') {
    engineHit = entries.some((e) => e.engine === 'stream' && e.t === 'down' && e.b === name);
  } else if (engine === 'emulatorjs') {
    engineHit = entries.some((e) => e.engine === 'emulatorjs' && e.value !== 0 && e.index === want.index);
    nativeExtras = [...new Set(entries.filter((e) => e.engine === 'emulatorjs' && e.value !== 0
      && e.index !== undefined && e.index !== want.index).map((e) => e.index))];
  }
  return { button: name, expected: want, reached, conflicting, engineHit, nativeExtras, entries };
}

async function pressSequence(page, target, pathName, buttons, act) {
  const results = [];
  for (const name of buttons) {
    await clearLog(page);
    await act(name, true);
    await sleep(260);
    await act(name, false);
    await sleep(160);
    results.push(judgePress(target.engine, name, await readLog(page)));
  }
  return results;
}

async function runPath(page, target, pathName, buttons, act, evidenceDir, prefix) {
  const before = await frame(page, target.engine);
  await sleep(700);
  const idle = await frame(page, target.engine);
  // Hold RIGHT and press START/A first so frame evidence is about input, not idle animation.
  const presses = await pressSequence(page, target, pathName, buttons, act);
  await sleep(600);
  const after = await frame(page, target.engine);
  const files = {};
  for (const [label, png] of Object.entries({ before, idle, after })) {
    const file = path.join(evidenceDir, `${prefix}-${pathName}-${label}.png`);
    fs.writeFileSync(file, png);
    files[label] = { file: path.basename(file), sha256: sha256(png) };
  }
  const idleDiff = diffFraction(before, idle);
  const inputDiff = diffFraction(idle, after);
  const missing = presses.filter((p) => !p.reached).map((p) => p.button);
  const conflicts = presses.filter((p) => p.conflicting.length).map((p) => ({ button: p.button, extra: p.conflicting }));
  const engineMisses = presses.filter((p) => p.engineHit === false).map((p) => p.button);
  const nativeExtras = presses.filter((p) => p.nativeExtras.length).map((p) => ({ button: p.button, indexes: p.nativeExtras }));
  const frameChanged = inputDiff !== null && inputDiff > Math.max(0.002, (idleDiff || 0) * 1.5);
  const status = !missing.length && !conflicts.length ? 'PASS' : 'FAIL';
  return { path: pathName, status, missing, conflicts, engineMisses, nativeExtras, idleDiff, inputDiff, frameChanged, frames: files, presses };
}

function orderButtons(names) {
  const priority = ['START', 'RIGHT', 'A', 'UP', 'DOWN', 'LEFT', 'B', 'X', 'Y', 'L', 'R', 'Z', 'SELECT'];
  return [...new Set(names)].sort((a, b) => priority.indexOf(a) - priority.indexOf(b));
}

async function keyboardPath(page, target, config, evidenceDir, prefix) {
  const keys = config.keys || [];
  const byName = Object.fromEntries(keys.map(([code, name]) => [name, code]));
  // Users click the game before playing; focus inside the emulator element is
  // exactly where a second keyboard handler can also fire.
  await page.locator(screenSelector(target.engine)).last().click({ position: { x: 5, y: 5 } }).catch(() => {});
  const names = orderButtons(keys.map((pair) => pair[1]).filter((n) => target.engine !== 'jsnes' && target.engine !== 'stream' || EXPECTED.jsnes[n] !== undefined));
  return runPath(page, target, 'keyboard', names, async (name, down) => {
    const code = byName[name];
    if (down) await page.keyboard.down(code); else await page.keyboard.up(code);
  }, evidenceDir, prefix);
}

async function gamepadPath(page, target, config, evidenceDir, prefix) {
  await page.evaluate(() => { window.__MX_PAD__.enabled = true; window.dispatchEvent(new Event('gamepadconnected')); });
  await sleep(500);
  const status = await page.evaluate(() => document.querySelector('#gamepad-status')?.textContent || '');
  const platformButtons = new Set((config.keys || []).map((pair) => pair[1]));
  const names = orderButtons(Object.keys(STANDARD_PAD).filter((n) => platformButtons.has(n)));
  const result = await runPath(page, target, 'gamepad', names, async (name, down) => {
    await page.evaluate(([i, d]) => window.__MX_PAD__.set(i, d), [STANDARD_PAD[name], down]);
  }, evidenceDir, prefix);
  await page.evaluate(() => { window.__MX_PAD__.enabled = false; });
  return { ...result, gamepadStatus: status, padId: 'Kitty synthetic standard gamepad (navigator.getGamepads stub)' };
}

async function padPath(page, target, config, evidenceDir, prefix) {
  await page.evaluate(() => window.KittyPlayerShell && window.KittyPlayerShell.setControlsHidden(false));
  const available = await page.$$eval('#virtual-pad [data-button]', (nodes) => nodes.map((n) => n.dataset.button));
  const platformButtons = new Set((config.keys || []).map((pair) => pair[1]));
  const names = orderButtons(available.filter((n) => platformButtons.has(n)));
  const result = await runPath(page, target, 'pad', names, async (name, down) => {
    await page.evaluate(() => window.KittyPlayerShell.setControlsHidden(false));
    const box = await page.locator(`#virtual-pad [data-button="${name}"]`).boundingBox();
    if (!box) throw new Error(`on-screen ${name} is not visible`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    if (down) await page.mouse.down(); else await page.mouse.up();
  }, evidenceDir, prefix);
  const unmapped = [...platformButtons].filter((n) => !available.includes(n));
  return { ...result, onScreenButtons: available, platformButtonsWithoutOnScreenControl: unmapped };
}

async function drive(page, target, { evidenceDir, prefix, paths = ['keyboard', 'gamepad', 'pad'], log = () => {} }) {
  fs.mkdirSync(evidenceDir, { recursive: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await startEngine(page, target, log);
  const config = await playerConfig(page);
  const results = [];
  for (const name of paths) {
    try {
      if (name === 'keyboard') results.push(await keyboardPath(page, target, config, evidenceDir, prefix));
      if (name === 'gamepad') results.push(await gamepadPath(page, target, config, evidenceDir, prefix));
      if (name === 'pad') results.push(await padPath(page, target, config, evidenceDir, prefix));
      log(`${name}: ${results[results.length - 1].status}`);
    } catch (error) {
      results.push({ path: name, status: 'FAIL', error: String(error && error.stack || error) });
      log(`${name}: FAIL ${error.message}`);
    }
  }
  return { config: { engine: config.engine, platform: config.platform, core: config.core, keys: config.keys }, results, pageErrors: errors };
}

module.exports = { drive, INIT_SCRIPT, EXPECTED, STANDARD_PAD, startEngine, instrumentEngine, frame, diffFraction,
  clearLog, readLog, judgePress, runPath, orderButtons, sha256, sleep };
