// Single-purpose native player window policy. Kept free of Electron imports so
// Node tests can verify the concrete values shipped by the desktop shell.
const path = require('node:path');

// Native picture sizes of the consoles the shell can open. The renderer puts
// `services.<name>.console.platform` from the manifest on the "Open player"
// request; an unknown platform falls back to the NES picture.
const PLATFORM_DISPLAY = Object.freeze({
  nes: Object.freeze([256, 240]),
  snes: Object.freeze([256, 224]),
  gb: Object.freeze([160, 144]),
  gbc: Object.freeze([160, 144]),
  gba: Object.freeze([240, 160]),
  n64: Object.freeze([320, 240]),
  sms: Object.freeze([256, 192]),
  gg: Object.freeze([160, 144]),
  md: Object.freeze([320, 224]),
  a2600: Object.freeze([160, 192]),
  a5200: Object.freeze([320, 192]),
  lynx: Object.freeze([160, 102]),
  ngp: Object.freeze([160, 150]),
  ws: Object.freeze([224, 144]),
  vb: Object.freeze([384, 224]),
});
const DEFAULT_PLATFORM = 'nes';
const PLAYER_WINDOW_TITLE = 'Kitty player';
const PLAYER_ICON_PATH = path.join(__dirname, '..', 'assets', 'brand', 'png', 'icon-512.png');
// One function only (window.kittyPlayerHost.openPhoneController): it asks the
// Kitty window to show the phone-pad dialog. It never starts a link itself.
const PLAYER_PRELOAD_PATH = path.join(__dirname, 'player-preload.cjs');

function normalizePlatform(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return Object.prototype.hasOwnProperty.call(PLATFORM_DISPLAY, key) ? key : DEFAULT_PLATFORM;
}

function displayForPlatform(value) {
  return PLATFORM_DISPLAY[normalizePlatform(value)];
}

// Pick the largest integer pixel scale whose native picture fits the current
// screen's work area. No browser chrome, no letterboxing in the content area,
// aspect ratio locked to the console's native pixels.
function playerWindowSize({ platform = DEFAULT_PLATFORM, workArea = null } = {}) {
  const [width, height] = displayForPlatform(platform);
  const maxWidth = Number(workArea?.width) || 0;
  const maxHeight = Number(workArea?.height) || 0;
  const scale = maxWidth > 0 && maxHeight > 0
    ? Math.max(1, Math.floor(Math.min(maxWidth / width, maxHeight / height)))
    : 4;
  return Object.freeze({
    width: width * scale,
    height: height * scale,
    nativeWidth: width,
    nativeHeight: height,
    scale,
    platform: normalizePlatform(platform),
  });
}

function playerWindowOptions(request = {}) {
  const size = playerWindowSize(request);
  return {
    width: size.width,
    height: size.height,
    useContentSize: true, // width/height describe the game-view content, not the macOS frame
    title: PLAYER_WINDOW_TITLE,
    icon: PLAYER_ICON_PATH,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    resizable: true,
    fullscreenable: true,
    aspectRatio: size.width / size.height,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: PLAYER_PRELOAD_PATH,
      // A phone may be driving this game while the Kitty window covers it.
      backgroundThrottling: false,
    },
  };
}

// Returns an opener that creates a fresh BrowserWindow per player URL. The URL
// is validated by the caller (isLoopbackUrl) before this factory is invoked.
// `screen` is Electron's optional screen module; tests inject a fake work area.
function createPlayerWindowOpener(BrowserWindow, { screen = null } = {}) {
  if (typeof BrowserWindow !== 'function') throw new TypeError('BrowserWindow is required.');
  return async (url, request = {}) => {
    const platform = typeof request === 'string' ? request : request?.platform;
    const workArea = screen?.getPrimaryDisplay?.()?.workAreaSize || null;
    const size = playerWindowSize({ platform, workArea });
    const window = new BrowserWindow(playerWindowOptions({ platform, workArea }));
    // The page has its own <title>; keep the native window single-purpose.
    window.on?.('page-title-updated', (event) => {
      event.preventDefault();
      window.setTitle(PLAYER_WINDOW_TITLE);
    });
    window.setMenuBarVisibility?.(false); // one purpose: the game, no browser chrome
    window.setAspectRatio?.(size.width / size.height);
    window.setResizable?.(true);
    window.setFullScreenable?.(true);
    window.webContents?.setWindowOpenHandler?.(() => ({ action: 'deny' }));
    await window.loadURL(String(url));
    return window;
  };
}

module.exports = {
  PLATFORM_DISPLAY,
  DEFAULT_PLATFORM,
  PLAYER_WINDOW_TITLE,
  PLAYER_ICON_PATH,
  PLAYER_PRELOAD_PATH,
  normalizePlatform,
  displayForPlatform,
  playerWindowSize,
  playerWindowOptions,
  createPlayerWindowOpener,
};
