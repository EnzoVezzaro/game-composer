// Electron entry point. Kept separate from main.cjs because Electron does not
// set require.main, so a `require.main === module` guard never opens a window.
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell, nativeImage, Tray, Menu, screen } = require('electron');
const { createDesktopHandlers, isLoopbackUrl } = require('./main.cjs');
const { createInsight } = require('./insight.cjs');
const { createTrayController } = require('./tray.cjs');
const { createSettingsStore } = require('./settings.cjs');
const { createPlayerWindowOpener } = require('./player-window.cjs');
const { PRODUCT_NAME } = require('./product.js');
const { createWindowOpenHandler, openAllowed, REPO_URLS } = require('./sponsor-links.cjs');
const { createPreviewStore } = require('./sandbox-preview.cjs');
const { resolveRepositoryRoot } = require('./bundle-paths.cjs');

// E2E runs can opt into a throwaway profile without touching the user's data.
if (!app.isPackaged && process.env.GAMECOMPOSER_TEST_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.GAMECOMPOSER_TEST_USER_DATA_DIR));
}

const repositoryRoot = resolveRepositoryRoot({ isPackaged: app.isPackaged, resourcesPath: process.resourcesPath, sourceDirectory: __dirname });
const ICON_PATH = path.join(__dirname, '..', 'assets', 'brand', 'png', 'icon-512.png');

function boot(overrides = {}) {
  let handlers;
  let mainWindow = null;
  let tray = null;
  let settings = null;
  let pendingNavigation = null;

  function showWindow(navigation = null) {
    let created = false;
    if (!mainWindow || mainWindow.isDestroyed()) {
      pendingNavigation = navigation;
      mainWindow = createWindow();
      created = true;
    }
    if (navigation && !created) {
      if (mainWindow.webContents.isLoadingMainFrame()) pendingNavigation = navigation;
      else mainWindow.webContents.send('tray:navigate', navigation);
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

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
    // The two rail sponsor links (exact URLs) open in the system browser; every
    // other window.open is denied exactly as before.
    window.webContents.setWindowOpenHandler(createWindowOpenHandler((url) => shell.openExternal(url)));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    mainWindow = window;
    window.once('closed', () => { if (mainWindow === window) mainWindow = null; handlers?.abortAll(); });
    window.webContents.once('did-finish-load', () => {
      if (!pendingNavigation || mainWindow !== window) return;
      window.webContents.send('tray:navigate', pendingNavigation);
      pendingNavigation = null;
    });
    window.loadFile(path.join(__dirname, 'index.html'));
    return window;
  }

  app.whenReady().then(() => {
    if (process.platform === 'darwin' && app.dock) {
      const icon = nativeImage.createFromPath(ICON_PATH);
      if (!icon.isEmpty()) app.dock.setIcon(icon);
    }
    const openPlayerWindow = createPlayerWindowOpener(BrowserWindow, { screen });
    handlers = createDesktopHandlers({
      ipcMain, dialog, shell, openPlayerWindow, repositoryRoot, userDataPath: app.getPath('userData'),
      // Unpackaged runs (electron . / scripts) report Electron's own version from
      // app.getVersion(); main.cjs reads desktop/package.json instead.
      appInfo: { name: PRODUCT_NAME, version: app.isPackaged ? app.getVersion() : '', electron: process.versions.electron, chrome: process.versions.chrome, packaged: app.isPackaged },
      // Settings > Menu bar applies at once: same key the app menu toggles.
      onSettingsChange: (saved) => applyMenuBar(Boolean(saved?.showInMenuBar)),
      previewStore: createPreviewStore({ directory: path.join(app.getPath('userData'), 'sandbox-previews'), BrowserWindow, isLoopbackUrl }),
      // The overlay's Phone controller button: bring Kitty forward and show the
      // phone-pad dialog for that game (the user starts the link there).
      requestPhonePad: (request) => {
        showWindow();
        const contents = mainWindow?.webContents;
        if (!contents) return;
        if (contents.isLoadingMainFrame()) contents.once('did-finish-load', () => contents.send('pad:open', request));
        else contents.send('pad:open', request);
      },
      ...overrides,
    });
    const window = createWindow();
    overrides.onWindow?.(window);
    settings = createSettingsStore({ directory: app.getPath('userData'), onError: (error) => console.error(error) });
    const preference = settings.get();
    let menuBarOn = Boolean(preference.showInMenuBar);
    const toggle = () => ({
      label: 'Show in Menu Bar',
      type: 'checkbox',
      checked: menuBarOn,
      click: (item) => {
        settings.set({ showInMenuBar: item.checked });
        applyMenuBar(item.checked);
      },
    });
    function applyMenuBar(enabled) {
      menuBarOn = enabled;
      if (enabled && !tray) tray = createTray();
      if (!enabled && tray) { tray.setEnabled(false); tray = null; }
      buildMenu();
    }
    const menuTemplate = () => [
      { label: PRODUCT_NAME, submenu: [
        { label: `About ${PRODUCT_NAME}`, role: 'about' },
        { type: 'separator' },
        toggle(),
        { type: 'separator' },
        { label: `Quit ${PRODUCT_NAME}`, role: 'quit' },
      ] },
      // Help: repository links open in the default browser (allowlist in sponsor-links.cjs).
      { label: 'Help', role: 'help', submenu: [
        { label: `${PRODUCT_NAME} on GitHub`, click: () => openAllowed((url) => shell.openExternal(url), REPO_URLS.repo) },
        { label: 'Report an Issue', click: () => openAllowed((url) => shell.openExternal(url), REPO_URLS.issues) },
        { label: 'Releases', click: () => openAllowed((url) => shell.openExternal(url), REPO_URLS.releases) },
      ] },
    ];
    function buildMenu() { Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate())); }
    buildMenu();
    function createTray() {
      const controller = createTrayController({
        Tray, Menu, nativeImage, insight: createInsight(),
        actions: {
          openApp: () => showWindow(),
          newSandbox: () => showWindow({ kind: 'newSandbox' }),
          openPlayer: async (url, target) => {
            if (isLoopbackUrl(url)) await openPlayerWindow(url, { platform: typeof target === 'string' ? target : target?.platform });
          },
          showInApp: (sandbox) => showWindow({ kind: 'sandbox', manifest: sandbox.manifest, instance: sandbox.instance, service: sandbox.service }),
          showLogs: (sandbox) => showWindow({ kind: 'logs', manifest: sandbox.manifest, instance: sandbox.instance, service: sandbox.service }),
          stop: (sandbox) => handlers.trayLifecycle({ operation: 'stop', configPath: sandbox.manifest, instance: sandbox.instance || '1', service: sandbox.service }),
          down: (sandbox) => handlers.trayLifecycle({ operation: 'down', configPath: sandbox.manifest, instance: sandbox.instance || '1', service: sandbox.service }),
          quit: () => app.quit(),
        },
        onError: (error) => console.error(error),
      });
      controller.start();
      return controller;
    }
    if (preference.showInMenuBar) tray = createTray();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    handlers?.abortAll();
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('before-quit', () => { tray?.stop(); tray = null; handlers?.controllerStop?.(); });
}

module.exports = { boot, repositoryRoot };

if (!process.env.GAMECOMPOSER_DESKTOP_NO_BOOT) boot();
