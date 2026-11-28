// usage: electron main.cjs <url> <out.png> <buttonText> <waitMs>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const [url, out, label, wait] = process.argv.slice(-4);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1000, height: 1000, show: false, webPreferences: { backgroundThrottling: false } });
  win.webContents.setAudioMuted(true);
  await win.loadURL(url);
  let rect = null;
  for (let i = 0; i < 40 && !rect; i += 1) {
    await sleep(500);
    rect = await win.webContents.executeJavaScript(`(() => {
      const want = ${JSON.stringify(label)}.toLowerCase();
      const el = [...document.querySelectorAll('button, div, a, span')].find((n) => n.offsetParent && n.textContent.trim().toLowerCase() === want);
      if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
  }
  if (rect) {
    for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  }
  await sleep(Number(wait));
  for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: 'Return' });
  await sleep(2500);
  await win.webContents.executeJavaScript("new Promise((resolve) => { const d = document.createElement('div'); d.textContent = 'Player URL: ' + location.href; d.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#b0f078;color:#000;font:600 16px monospace;padding:6px;z-index:2147483647'; document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(resolve)); })");
  const image = await win.webContents.capturePage();
  fs.writeFileSync(out, image.toPNG());
  console.log('captured', out, 'clicked', Boolean(rect));
  app.quit();
});
