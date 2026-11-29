// Real native-player evidence for the design-3refs pass: loads the shipped
// player page in an Electron window, captures the lime/rounded control overlay,
// then presses H and captures the hidden state. Behaviour is asserted, not
// faked: the toggle updates aria-expanded and #controls[hidden].
//
//   npx electron scripts/capture-player-overlay.cjs docs/screenshots/design-3refs
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow } = require('electron');
const { PLAYER_WINDOW_WIDTH, PLAYER_WINDOW_HEIGHT, PLAYER_WINDOW_TITLE, playerWindowOptions } = require('../src/player-window.cjs');

const outDir = path.resolve(process.argv[2] || 'docs/screenshots/design-3refs');
const page = pathToFileURL(path.join(__dirname, '..', '..', 'templates', '02-nes-local-homebrew', 'image', 'player.html')).href;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const options = playerWindowOptions();
  if (options.width !== PLAYER_WINDOW_WIDTH || options.height !== PLAYER_WINDOW_HEIGHT || options.title !== PLAYER_WINDOW_TITLE) {
    throw new Error('player window policy changed');
  }
  const win = new BrowserWindow({ ...options, show: false, webPreferences: { ...options.webPreferences, backgroundThrottling: false } });
  await win.loadURL(page);
  await sleep(700);

  const visible = await win.webContents.executeJavaScript(`(() => ({
    hidden: document.getElementById('controls').hidden,
    expanded: document.getElementById('toggle-controls').getAttribute('aria-expanded'),
    label: document.getElementById('toggle-controls').textContent,
    hasScreen: Boolean(document.getElementById('screen')),
    buttons: [...document.querySelectorAll('#controls button')].map(b => b.id),
  }))()`);
  if (visible.hidden || visible.expanded !== 'true' || !visible.hasScreen) throw new Error(`overlay not visible: ${JSON.stringify(visible)}`);
  for (const id of ['start', 'save', 'load']) if (!visible.buttons.includes(id)) throw new Error(`overlay missing ${id}`);
  fs.writeFileSync(path.join(outDir, 'player-overlay-visible.png'), (await win.webContents.capturePage()).toPNG());

  await win.webContents.executeJavaScript(`document.getElementById('toggle-controls').click()`);
  await sleep(300);
  const hidden = await win.webContents.executeJavaScript(`(() => ({
    hidden: document.getElementById('controls').hidden,
    expanded: document.getElementById('toggle-controls').getAttribute('aria-expanded'),
    label: document.getElementById('toggle-controls').textContent,
    hint: getComputedStyle(document.getElementById('hidden-hint')).display,
    data: document.body.dataset.controls,
  }))()`);
  if (!hidden.hidden || hidden.expanded !== 'false' || hidden.hint === 'none' || hidden.data !== 'hidden') {
    throw new Error(`overlay hide failed: ${JSON.stringify(hidden)}`);
  }
  fs.writeFileSync(path.join(outDir, 'player-overlay-hidden.png'), (await win.webContents.capturePage()).toPNG());
  console.log('captured player overlay', JSON.stringify({ visible, hidden }));
  app.exit(0);
}).catch((error) => { console.error('player overlay capture failed', error); app.exit(1); });
