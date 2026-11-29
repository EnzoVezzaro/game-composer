// Single-purpose native player window policy. Kept free of Electron imports so
// Node tests can verify the concrete values shipped by the desktop shell.
const path = require('node:path');

// The shipped NES player paints a 256x240 canvas (templates/02-nes-local-homebrew).
// Its CSS used to cap the display at 512x480 (2x). A 1024x960 *content* area is
// exactly 4x the game's native pixels, keeps the 256:240 aspect ratio, and gives
// the translucent control overlay room without resampling the picture.
const PLAYER_WINDOW_WIDTH = 1024;
const PLAYER_WINDOW_HEIGHT = 960;
const PLAYER_WINDOW_TITLE = 'Kitty player';
const PLAYER_ICON_PATH = path.join(__dirname, '..', 'assets', 'brand', 'png', 'icon-512.png');

function playerWindowOptions() {
  return {
    width: PLAYER_WINDOW_WIDTH,
    height: PLAYER_WINDOW_HEIGHT,
    useContentSize: true, // width/height describe the game-view content, not the macOS frame
    title: PLAYER_WINDOW_TITLE,
    icon: PLAYER_ICON_PATH,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  };
}

// Returns an opener that creates a fresh BrowserWindow per player URL. The URL
// is validated by the caller (isLoopbackUrl) before this factory is invoked.
function createPlayerWindowOpener(BrowserWindow) {
  if (typeof BrowserWindow !== 'function') throw new TypeError('BrowserWindow is required.');
  return async (url) => {
    const window = new BrowserWindow(playerWindowOptions());
    // The page has its own <title>; keep the native window single-purpose.
    window.on?.('page-title-updated', (event) => {
      event.preventDefault();
      window.setTitle(PLAYER_WINDOW_TITLE);
    });
    window.setMenuBarVisibility?.(false); // one purpose: the game, no browser chrome
    window.webContents?.setWindowOpenHandler?.(() => ({ action: 'deny' }));
    await window.loadURL(String(url));
    return window;
  };
}

module.exports = {
  PLAYER_WINDOW_WIDTH,
  PLAYER_WINDOW_HEIGHT,
  PLAYER_WINDOW_TITLE,
  PLAYER_ICON_PATH,
  playerWindowOptions,
  createPlayerWindowOpener,
};
