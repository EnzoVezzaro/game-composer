// Electron entry point. Kept separate from main.cjs because Electron does not
// set require.main, so a `require.main === module` guard never opens a window.
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell, nativeImage } = require('electron');
const { createDesktopHandlers } = require('./main.cjs');
const { PRODUCT_NAME } = require('./product.js');

const repositoryRoot = path.resolve(__dirname, '../..');
const ICON_PATH = path.join(__dirname, '..', 'assets', 'brand', 'png', 'icon-512.png');

function boot(overrides = {}) {
  let handlers;

  function createWindow() {
    const window = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 640,
      minHeight: 560,
      title: PRODUCT_NAME,
      icon: ICON_PATH,
      backgroundColor: '#101411',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: path.join(__dirname, 'preload.cjs'),
      },
    });
    // Links never navigate the app window; loopback player URLs go through sandbox:openUrl.
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.once('closed', () => handlers?.abortAll());
    window.loadFile(path.join(__dirname, 'index.html'));
    return window;
  }

  app.whenReady().then(() => {
    if (process.platform === 'darwin' && app.dock) {
      const icon = nativeImage.createFromPath(ICON_PATH);
      if (!icon.isEmpty()) app.dock.setIcon(icon);
    }
    handlers = createDesktopHandlers({ ipcMain, dialog, shell, repositoryRoot, userDataPath: app.getPath('userData'), ...overrides });
    const window = createWindow();
    overrides.onWindow?.(window);
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    handlers?.abortAll();
    if (process.platform !== 'darwin') app.quit();
  });
}

module.exports = { boot, repositoryRoot };

if (!process.env.GAMECOMPOSER_DESKTOP_NO_BOOT) boot();
