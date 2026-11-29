// Sandbox preview screenshots (item 191, owner request). The first time a
// sandbox's player answers on its loopback address, Kitty loads that page once
// in a hidden, muted, sandboxed window, lets the emulator draw, and saves a
// small PNG under userData/sandbox-previews. Later reads return the saved
// first-boot image; nothing is re-captured unless the file is removed.
//
// Read-only towards the sandbox: one GET of the page it already serves. Only
// loopback URLs are accepted (same guard as the health probe / Open player).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PREVIEW_WIDTH = 480;
const CAPTURE_WIDTH = 640;
const CAPTURE_HEIGHT = 600;
const SETTLE_MS = 4000;
const LOAD_TIMEOUT_MS = 15000;

function previewKey(configPath, service) {
  return crypto.createHash('sha256').update(`${String(configPath)}#${String(service)}`).digest('hex').slice(0, 32);
}

function createPreviewStore({
  directory,
  BrowserWindow,
  isLoopbackUrl,
  fileSystem = fs,
  settleMs = SETTLE_MS,
  loadTimeoutMs = LOAD_TIMEOUT_MS,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  if (!directory) throw new TypeError('directory is required.');
  if (typeof isLoopbackUrl !== 'function') throw new TypeError('isLoopbackUrl is required.');
  const inFlight = new Map();
  const fileFor = (key) => path.join(directory, `${key}.png`);
  const toDataUri = (buffer) => `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`;

  function get({ configPath, service } = {}) {
    if (!configPath || !service) return null;
    try {
      const file = fileFor(previewKey(configPath, service));
      return fileSystem.existsSync(file) ? toDataUri(fileSystem.readFileSync(file)) : null;
    } catch {
      return null;
    }
  }

  async function shoot(url) {
    if (typeof BrowserWindow !== 'function') return null;
    const win = new BrowserWindow({
      width: CAPTURE_WIDTH,
      height: CAPTURE_HEIGHT,
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    try {
      win.webContents.setAudioMuted?.(true);
      win.webContents.setWindowOpenHandler?.(() => ({ action: 'deny' }));
      win.webContents.on?.('will-navigate', (event) => event.preventDefault());
      await Promise.race([
        win.loadURL(String(url)),
        wait(loadTimeoutMs).then(() => { throw new Error('preview load timed out'); }),
      ]);
      await wait(settleMs);
      const image = await win.webContents.capturePage();
      if (!image || image.isEmpty?.()) return null;
      const small = image.resize ? image.resize({ width: PREVIEW_WIDTH, quality: 'good' }) : image;
      return small.toPNG();
    } finally {
      if (!win.isDestroyed?.()) win.destroy?.();
    }
  }

  // First boot only: an existing preview is returned as-is.
  async function capture({ configPath, service, url } = {}) {
    if (!configPath || !service || !isLoopbackUrl(url)) return null;
    const existing = get({ configPath, service });
    if (existing) return existing;
    const key = previewKey(configPath, service);
    if (inFlight.has(key)) return inFlight.get(key);
    const job = (async () => {
      try {
        const png = await shoot(url);
        if (!png || !png.length) return null;
        fileSystem.mkdirSync(directory, { recursive: true });
        const file = fileFor(key);
        fileSystem.writeFileSync(`${file}.part`, png);
        fileSystem.renameSync(`${file}.part`, file);
        return toDataUri(png);
      } catch {
        return null; // a preview is decoration; the pixel thumbnail stays
      } finally {
        inFlight.delete(key);
      }
    })();
    inFlight.set(key, job);
    return job;
  }

  return Object.freeze({ get, capture, fileFor, previewKey });
}

module.exports = { createPreviewStore, previewKey, PREVIEW_WIDTH, SETTLE_MS };
