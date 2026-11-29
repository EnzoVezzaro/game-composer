// Worlds redesign evidence: boots the real app (real preload, IPC, Python
// bridge and Kiri) in its own Electron process with a throwaway userData
// folder, runs one disposable sandbox through Start / Logs / Stop / Start /
// Remove, and writes screenshots. Only the sandbox this script opens is
// touched; every other project Kiri reports is left alone.
//
//   GAMECOMPOSER_PYTHON=<python> npx electron scripts/evidence-worlds/capture.cjs <outDir> <userDataDir>
const path = require('node:path');
const fs = require('node:fs');
const { app } = require('electron');

const [outDir, userData] = process.argv.slice(-2);
const TEMPLATE = '02-nes-local-homebrew';
app.setPath('userData', path.resolve(userData));
process.env.GAMECOMPOSER_DESKTOP_NO_BOOT = '1';
const { boot } = require('../../src/app.cjs');

const log = (...parts) => console.log('[worlds-qa]', ...parts);

boot({
  onWindow: (win) => {
    win.webContents.once('did-finish-load', () => run(win).catch((error) => { console.error('[worlds-qa] failed', error); app.exit(1); }));
  },
});

async function run(win) {
  fs.mkdirSync(outDir, { recursive: true });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const until = async (label, code, timeoutMs = 240000) => {
    const start = Date.now();
    for (;;) {
      if (await js(code)) return;
      if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${label}`);
      await wait(1000);
    }
  };
  let revealKey = null;
  // Scrolls the disposable row to the middle so menus and states are in frame.
  const reveal = () => (revealKey ? js(`(() => { const r = [...document.querySelectorAll('[data-key]')].find((n) => n.dataset.key === ${JSON.stringify(revealKey)}); if (r) r.scrollIntoView({ block: 'center' }); return true; })()`) : null);
  const shot = async (name, width = 1280, height = 900) => {
    win.setContentSize(width, height);
    await wait(500);
    await reveal();
    await wait(300);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, `${name}.png`), image.toPNG());
    log('wrote', name);
  };
  const theme = (value) => js(`document.documentElement.dataset.theme = ${JSON.stringify(value)}; true`);
  // Finds a control by its data-focus-key (keys contain paths and '#').
  const click = (key) => js(`(() => { const b = [...document.querySelectorAll('[data-focus-key]')].find((n) => n.dataset.focusKey === ${JSON.stringify(key)}); if (!b || b.disabled) return false; b.click(); return true; })()`);
  const confirmOk = () => js(`(() => { const layer = document.getElementById('worlds-confirm'); if (layer.hidden) return false; document.getElementById('worlds-confirm-ok').click(); return true; })()`);
  const rowStatus = (key) => js(`(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).status || null`);
  const rowPending = (key) => js(`(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).pending || null`);

  win.setContentSize(1280, 900);
  await until('runtime', 'window.GCStudio && window.GCStudio.isReady && window.GCStudio.isReady()', 60000);
  await wait(3000); // restore from Kiri
  await js(`window.GCStudio.openTemplate(${JSON.stringify(TEMPLATE)}); true`);
  await until('template project', `window.GCStudio.snapshot().projects.some((p) => p.configPath.includes(${JSON.stringify(TEMPLATE)}))`, 60000);
  const configPath = await js(`window.GCStudio.snapshot().projects.find((p) => p.configPath.includes(${JSON.stringify(TEMPLATE)})).configPath`);
  const key = `${configPath}#1#nes`;
  revealKey = key;
  log('disposable project', configPath);
  await js(`window.GCStudio.navigate('sandboxes'); window.GCStudio.selectRow(${JSON.stringify(key)}); true`);
  await wait(1500);
  const before = await rowStatus(key);
  log('initial status', before);
  if (before === 'running') throw new Error('the disposable sandbox is already running; refusing to reuse it');

  await theme('light');
  await shot('01-light-1280-before-start');

  // Start: busy state, then the real result.
  if (!(await click(`${key}|up`))) throw new Error('Start was not offered for a stopped row');
  await wait(900);
  await shot('02-light-1280-busy-starting');
  await until('running', `(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).status === 'running'`);
  await wait(2500);
  log('after start', await rowStatus(key));

  await click(`${key}|logs`);
  await until('logs', `!(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).pending`, 60000);
  await wait(1200);
  await shot('03-light-1280-running');
  await shot('04-light-1024-running', 1024, 900);
  await theme('dark');
  await shot('05-dark-1280-running');
  await shot('06-dark-1024-running', 1024, 900);
  await theme('light');

  // Menu + confirmation for Stop; Cancel first, then confirm.
  await click(`row:${key}|menu`);
  await shot('07-light-1280-row-menu');
  await click(`${key}|stop`);
  await wait(400);
  await shot('08-light-1280-confirm-stop');
  await js("document.getElementById('worlds-confirm-cancel').click(); true");
  await wait(500);
  if ((await rowStatus(key)) !== 'running') throw new Error('Cancel changed the sandbox');
  await click(`${key}|stop`);
  await confirmOk();
  await until('stopped', `(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).status === 'stopped' && !(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).pending`, 120000);
  await wait(1500);
  log('after stop', await rowStatus(key));
  await shot('09-light-1280-stopped');
  await js(`[...document.querySelectorAll('[data-focus-key="filter|stopped"]')].forEach((b) => b.click()); true`);
  await wait(500);
  await shot('10-light-1280-filter-stopped');
  await js(`[...document.querySelectorAll('[data-focus-key="filter|all"]')].forEach((b) => b.click()); true`);
  await theme('dark');
  await shot('11-dark-1024-stopped', 1024, 900);
  await theme('light');

  // Start again, then Remove containers (down) with confirmation.
  await click(`${key}|up`);
  await until('running again', `(window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}).status === 'running'`);
  log('after second start', await rowStatus(key));
  await click(`${key}|down`);
  await wait(400);
  await theme('dark');
  await shot('12-dark-1280-confirm-down');
  await theme('light');
  await confirmOk();
  await until('removed', `(() => { const r = window.GCStudio.snapshot().rows[${JSON.stringify(key)}] || {}; return r.status === 'stopped' && !r.pending && r.lastAction === 'down'; })()`, 120000);
  await wait(1500);
  log('after down', await rowStatus(key), 'pending', await rowPending(key));
  await shot('13-light-1280-removed');
  await shot('14-light-860-compact', 860, 900);

  // Close only this project here (its containers are already removed).
  await click(`${configPath}|close`);
  await wait(300);
  await confirmOk();
  await wait(800);
  log('projects left open', JSON.stringify(await js('window.GCStudio.snapshot().projects.map((p) => p.name)')));
  log('done');
  app.exit(0);
}
