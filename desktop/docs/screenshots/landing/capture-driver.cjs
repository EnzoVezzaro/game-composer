// Landing fix pass: single-window capture driver (copy of port-settings/capture-driver.cjs).
// the app on *every* browser-window-created event, so a tray-opened player
// window can end a verification run early. This driver only follows the app's
// file:// window; the QA launcher still blocks up/stop/down.
//   GC_QA_USER_DATA=/tmp/gc-port-qa npx electron docs/screenshots/landing/capture-driver.cjs
const path = require('node:path');
const fs = require('node:fs');
const { app } = require('electron');

const HERE = __dirname;
const OUT = path.join(HERE, 'app');
const steps = require(process.env.GC_STEPS ? path.resolve(process.env.GC_STEPS) : path.join(HERE, 'app-capture-steps.cjs'));
if (process.env.GC_QA_USER_DATA) app.setPath('userData', path.resolve(process.env.GC_QA_USER_DATA));
require(path.join(HERE, '..', '..', '..', 'scripts', 'qa-launch.cjs'));

let attached = false;
app.on('browser-window-created', (_event, win) => {
  if (attached) return;
  win.webContents.once('did-finish-load', async () => {
    if (!win.webContents.getURL().startsWith('file://')) return;
    attached = true;
    fs.mkdirSync(OUT, { recursive: true });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const shot = async (name, width = 1280, height = 800) => {
      win.setContentSize(width, height);
      await wait(500);
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, `${name}.png`), image.toPNG());
      console.log('wrote', name);
    };
    const js = (code) => win.webContents.executeJavaScript(code, true);
    try {
      await steps.run({ shot, js, wait, win });
    } catch (error) {
      console.error('capture failed', error);
      process.exitCode = 1;
    } finally {
      app.exit(process.exitCode || 0);
    }
  });
});
