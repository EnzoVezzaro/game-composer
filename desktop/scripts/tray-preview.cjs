// Standalone Electron entry that shows only the menu bar item, backed by real
// Kiri data. Used to check the tray before it is wired into the main app:
//   npx electron scripts/tray-preview.cjs
// Stop/Down act on the one container id directly; Show in app / New sandbox
// only log here because there is no app window in the preview.
const { app, Tray, Menu, nativeImage, shell } = require('electron');
const { createInsight } = require('../src/insight.cjs');
const { createTrayController } = require('../src/tray.cjs');

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.hide();
  const insight = createInsight();
  const log = (...args) => console.log('[tray-preview]', ...args);
  const tray = createTrayController({
    Tray,
    Menu,
    nativeImage,
    insight,
    onError: (error) => log('error:', error.message),
    actions: {
      openApp: () => log('open app (not available in preview)'),
      newSandbox: () => log('new sandbox (not available in preview)'),
      openPlayer: (url) => shell.openExternal(url),
      showInApp: (sandbox) => log('show in app', sandbox.container),
      showLogs: async (sandbox) => log(`logs ${sandbox.container}\n${await insight.logs(sandbox.id)}`),
      stop: async (sandbox) => { log('stop', sandbox.container); await insight.stop(sandbox.id); },
      down: async (sandbox) => { log('down', sandbox.container); await insight.down(sandbox.id); },
      quit: () => app.quit(),
    },
  });
  tray.start();
  if (process.env.GAMECOMPOSER_TRAY_PREVIEW_OPEN) {
    setTimeout(() => tray.openMenu(), Number(process.env.GAMECOMPOSER_TRAY_PREVIEW_OPEN) || 3000);
  }
});

app.on('window-all-closed', (event) => event.preventDefault());
