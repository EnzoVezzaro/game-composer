// Capture real Kitty player-window evidence on a disposable Kiri sandbox.
//   node desktop/docs/screenshots/player-overlay/capture.cjs \
//     --url http://127.0.0.1:PORT/ --platform nes --prefix nes-jsnes
// Requires a Playwright-core install (PLAYWRIGHT_CORE) and an Electron binary
// (GAMECOMPOSER_ELECTRON). It only reads the given loopback URL.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const WORKTREE = path.resolve(__dirname, '..', '..', '..', '..');
const PLAYWRIGHT = process.env.PLAYWRIGHT_CORE || '/private/tmp/gc2-e2e-playwright/node_modules/playwright-core';
const ELECTRON = process.env.GAMECOMPOSER_ELECTRON || '/Users/mac/Desktop/Github/game-composer/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron';
const { _electron } = require(PLAYWRIGHT);

function args() {
  const out = {};
  for (let i = 2; i < process.argv.length; i += 2) out[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  return out;
}

function sha(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }

async function main() {
  const opts = args();
  const url = new URL(opts.url);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'loopback URL required');
  const platform = opts.platform || 'nes';
  const prefix = opts.prefix || platform;
  const out = path.join(__dirname, opts.out || '');
  fs.mkdirSync(out, { recursive: true });

  // A throwaway Electron app whose only job is to apply the shipped native
  // player policy to this one loopback URL.
  const appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-player-evidence-'));
  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({ name: 'gc-player-evidence', version: '1.0.0', main: 'main.cjs' }));
  fs.writeFileSync(path.join(appDir, 'main.cjs'), `
const { app, BrowserWindow, screen } = require('electron');
const { playerWindowOptions, PLAYER_WINDOW_TITLE } = require(${JSON.stringify(path.join(WORKTREE, 'desktop', 'src', 'player-window.cjs'))});
app.whenReady().then(() => {
  const requested = playerWindowOptions({ platform: ${JSON.stringify(platform)}, workArea: screen.getPrimaryDisplay().workAreaSize });
  const win = new BrowserWindow(requested);
  win.on('page-title-updated', (event) => { event.preventDefault(); win.setTitle(PLAYER_WINDOW_TITLE); });
  win.setMenuBarVisibility(false);
  win.setAspectRatio(requested.aspectRatio);
  win.setResizable(true);
  win.setFullScreenable(true);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(${JSON.stringify(url.href)});
});
`);

  const record = { at: new Date().toISOString(), url: url.href, platform, screenshots: [], checks: [] };
  const check = (name, ok, detail) => {
    record.checks.push({ name, ok, detail });
    console.log(`  ${ok ? 'ok' : 'FAIL'} ${name}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`);
  };
  let app;
  try {
    app = await _electron.launch({
      executablePath: ELECTRON,
      args: [appDir],
      cwd: appDir,
      env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
    });
    const window = await app.firstWindow();
    await window.waitForLoadState('load');
    await window.locator('#controls').waitFor({ state: 'visible', timeout: 30_000 });
    const shot = async (name) => {
      const file = path.join(out, `${prefix}-${name}.png`);
      const bytes = await window.screenshot({ path: file });
      record.screenshots.push({ name, file: path.relative(WORKTREE, file), sha256: sha(bytes), bytes: bytes.length });
      return bytes;
    };

    const native = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({
      title: w.getTitle(), content: w.getContentSize(), fullscreenable: w.isFullScreenable(), resizable: w.isResizable(),
    })));
    record.native = native;
    check('single native Kitty player window', native.length === 1 && native[0].title === 'Kitty player', native);
    check('native window is resizable and fullscreenable', native[0].resizable && native[0].fullscreenable, native[0]);

    // EmulatorJS bootstraps from its CDN loader asynchronously; wait for the
    // real emulator object before asking the shell to start a session.
    await window.waitForFunction(() => {
      const config = window.__GC_PLAYER_CONFIG__;
      return !config || config.engine !== 'emulatorjs' || Boolean(window.EJS_emulator);
    }, null, { timeout: 60_000 });

    // (a) overlay shown with a running game.
    await window.locator('#start').click();
    await window.waitForFunction(() => !document.querySelector('#status').textContent.includes('Connecting'), null, { timeout: 30_000 });
    await window.waitForTimeout(2500);
    const geometry = await window.evaluate(() => {
      const surface = document.querySelector('#screen') || document.querySelector('#game');
      const canvas = surface?.querySelector('canvas') || surface;
      const rect = canvas?.getBoundingClientRect();
      return {
        inner: [innerWidth, innerHeight],
        canvas: canvas ? [canvas.width, canvas.height] : null,
        display: rect ? [Math.round(rect.width), Math.round(rect.height)] : null,
        overlay: Boolean(document.querySelector('#controls')?.offsetParent),
        toggle: Boolean(document.querySelector('#toggle-controls')?.offsetParent),
      };
    });
    record.geometry = geometry;
    check('game picture fills the native player window', Boolean(geometry.display
      && geometry.display[0] >= geometry.inner[0] - 4 && geometry.display[1] >= geometry.inner[1] - 4), geometry);

    check('overlay visible with Play/Pause, Save and Load', await window.evaluate(() => ['start', 'save', 'load', 'virtual-pad'].every((id) => Boolean(document.getElementById(id)?.offsetParent))));
    await shot('a-overlay-shown');

    // (b) keyboard toggle hides the overlay; the game keeps running.
    await window.keyboard.press('h');
    await window.waitForFunction(() => document.body.dataset.controls === 'hidden', null, { timeout: 5_000 });
    check('overlay hidden via H while the canvas stays mounted', await window.evaluate(() =>
      !document.querySelector('#controls').offsetParent && Boolean(document.querySelector('canvas')) && Boolean(document.querySelector('#toggle-controls').offsetParent)));
    await shot('b-overlay-hidden-running');

    // (c) restore, exercise save/load and pause, capture the working overlay.
    await window.locator('#toggle-controls').click();
    await window.waitForFunction(() => document.body.dataset.controls === 'visible', null, { timeout: 5_000 });
    await window.locator('#save').click();
    await window.waitForTimeout(700);
    record.saveStatus = await window.locator('#status').innerText();
    await window.locator('#load').click();
    await window.waitForTimeout(700);
    record.loadStatus = await window.locator('#status').innerText();
    check('save and load actions report a result', /saved|restored|checkpoint|unavailable/i.test(record.saveStatus + ' ' + record.loadStatus),
      { save: record.saveStatus, load: record.loadStatus });
    await window.locator('#start').click(); // pause
    await window.waitForTimeout(300);
    record.pauseLabel = await window.locator('#start').innerText();
    await window.locator('#start').click(); // resume
    await shot('c-overlay-actions');

    // (d) virtual gamepad must change the actual game picture.
    const canvas = window.locator('canvas').first();
    const before = sha(await canvas.screenshot());
    const a = window.locator('#virtual-pad [data-button="START"]');
    await a.dispatchEvent('pointerdown', { pointerId: 1, button: 0 });
    await window.waitForTimeout(700);
    await a.dispatchEvent('pointerup', { pointerId: 1, button: 0 });
    const after = sha(await canvas.screenshot());
    record.frameChange = { before, after, changed: before !== after };
    check('virtual gamepad input changes the rendered frame', before !== after, record.frameChange);
    await shot('d-virtual-pad-input');

    record.outcome = 'passed';
  } catch (error) {
    record.outcome = 'failed';
    record.error = String(error?.stack || error);
    console.error(record.error);
  } finally {
    if (app) await app.close().catch(() => {});
    fs.writeFileSync(path.join(out, `${prefix}-record.json`), JSON.stringify(record, null, 2) + '\n');
    fs.rmSync(appDir, { recursive: true, force: true });
  }
  if (record.outcome !== 'passed') process.exitCode = 1;
  console.log(`${prefix}: ${record.outcome}`);
}

main();
