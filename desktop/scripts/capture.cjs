// Screenshot harness on top of the QA launcher: same guarded app, scripted
// steps, PNGs written with webContents.capturePage.
//   npx electron scripts/capture.cjs <outDir> <stepsModule>
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow } = require('electron');

const [outDir, stepsFile] = process.argv.slice(-2);
const steps = require(path.resolve(stepsFile));
// Optional isolated profile so a verification run never touches real settings.
if (process.env.GC_QA_USER_DATA) app.setPath('userData', path.resolve(process.env.GC_QA_USER_DATA));
require('./qa-launch.cjs');

// Only the first window is the app; later ones (player, hidden preview
// capture) must not re-run the steps or exit the app.
let stepsStarted = false;
app.on('browser-window-created', (_event, win) => {
  if (stepsStarted) return;
  stepsStarted = true;
  win.webContents.once('did-finish-load', async () => {
    fs.mkdirSync(outDir, { recursive: true });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const shot = async (name, width = 1280, height = 800) => {
      win.setContentSize(width, height);
      await wait(500);
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(outDir, `${name}.png`), image.toPNG());
      console.log('wrote', name);
    };
    const js = (code) => win.webContents.executeJavaScript(code, true);
    try {
      await steps.run({ shot, js, wait, win });
    } catch (error) {
      console.error('capture failed', error);
    }
    app.exit(0);
  });
});
