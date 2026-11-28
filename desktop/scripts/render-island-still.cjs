// Renders the Studio hero island once with the real scene module and writes
// the still used when WebGL is unavailable:
//   npx electron scripts/render-island-still.cjs
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const SRC = path.join(__dirname, '..', 'src');
const OUT = path.join(__dirname, '..', 'assets', 'brand', 'pixel', 'island.png');
const page = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:transparent">
<canvas id="c" width="1440" height="920" style="width:720px;height:460px"></canvas>
<script src="${path.join(SRC, 'assets', 'vendor', 'three.min.js')}"></script>
<script src="${path.join(SRC, 'scenes', 'voxel-island.js')}"></script>
<script>
  window.devicePixelRatio = 2;
  const scene = GCVoxelIsland.createIslandScene({ canvas: document.getElementById('c'), width: 720, height: 460, reducedMotion: true, extent: 11.5, preserveDrawingBuffer: true });
  window.still = scene.available ? document.getElementById('c').toDataURL('image/png') : '';
</script>`;

app.whenReady().then(async () => {
  const file = path.join(app.getPath('temp'), 'kitty-island-still.html');
  fs.writeFileSync(file, page);
  const win = new BrowserWindow({ width: 760, height: 500, show: false, webPreferences: { offscreen: false } });
  await win.loadFile(file);
  const data = await win.webContents.executeJavaScript('window.still');
  if (!data) { console.error('WebGL unavailable; still not written'); app.exit(1); return; }
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  console.log('wrote', path.relative(process.cwd(), OUT));
  app.exit(0);
});
