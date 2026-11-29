// Sandbox preview screenshots (item 191, owner request). The first time a
// sandbox's player answers on its loopback address, Kitty loads that page once
// in a hidden, muted, sandboxed window, lets the emulator draw, and saves a
// small PNG under userData/sandbox-previews. Later reads return the saved
// first-boot image; nothing is re-captured unless the file is removed.
//
// Read-only towards the sandbox: one GET of the page it already serves, plus
// pressing its Play/start button so the game boots, exactly as a person would
// (EmulatorJS pages then fetch their core, as they do on a normal Play). Only
// loopback URLs are accepted (same guard as the health probe / Open player).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PREVIEW_WIDTH = 480;
const CAPTURE_WIDTH = 640;
const CAPTURE_HEIGHT = 960;
const SETTLE_MS = 4000;
const LOAD_TIMEOUT_MS = 15000;
// Template players wait behind a Play button (#start); EmulatorJS pages have
// their own start overlay. Press only those.
const PRESS_PLAY = "(() => { const done = (window.__kittyPreviewPressed = window.__kittyPreviewPressed || {}); let pressed = false; for (const sel of ['#start', '.ejs_start_button']) { const b = document.querySelector(sel); if (b && !b.disabled && !done[sel]) { b.click(); done[sel] = true; pressed = true; } } return pressed; })()";
const MAX_ATTEMPTS = 3; // per sandbox per app session; then the pixel cover stays
// The game canvas, so the preview is the game rather than the whole page.
const SCREEN_RECT = "(() => { const c = document.querySelector('#screen canvas, #game canvas, canvas') || document.querySelector('#screen'); if (!c) return null; const r = c.getBoundingClientRect(); return r.width > 40 && r.height > 40 ? { x: Math.max(0, Math.round(r.x)), y: Math.max(0, Math.round(r.y)), width: Math.round(Math.min(r.width, innerWidth - Math.max(0, r.x))), height: Math.round(Math.min(r.height, innerHeight - Math.max(0, r.y))) } : null; })()";

// A frame that has not been drawn yet: one flat colour, or two flat neutral
// colours (an empty grey canvas inside a black border). Any saturated colour
// or more than two significant colours counts as a real frame.
function isBlank(image) {
  if (typeof image.toBitmap !== 'function') return false;
  const bitmap = image.toBitmap();
  if (!bitmap || bitmap.length < 16) return true;
  const pixels = Math.floor(bitmap.length / 4);
  const stride = Math.max(1, Math.floor(pixels / 1200));
  const counts = new Map();
  let total = 0;
  for (let p = 0; p < pixels; p += stride) {
    const i = p * 4;
    const key = `${bitmap[i] >> 4},${bitmap[i + 1] >> 4},${bitmap[i + 2] >> 4}`;
    counts.set(key, (counts.get(key) || 0) + 1);
    total += 1;
  }
  const significant = [...counts.entries()].filter(([, n]) => n / total >= 0.005).map(([key]) => key.split(',').map(Number));
  if (significant.length <= 1) return true;
  const neutral = (c) => Math.max(...c) - Math.min(...c) <= 1;
  return significant.length <= 2 && significant.every(neutral);
}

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
  const attempts = new Map();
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
      // Press start so the preview shows the booted game, not the start card.
      // EmulatorJS adds its button late, so every round tries again (each
      // button is pressed at most once).
      let image = null;
      for (let round = 0; round < 5; round += 1) {
        await wait(settleMs);
        // Press any start button that has appeared by now; if one was just
        // pressed, give the game another round to boot instead of capturing
        // the start card.
        const pressed = await Promise.resolve(win.webContents.executeJavaScript?.(PRESS_PLAY, true)).catch(() => false);
        if (pressed === true && round < 4) continue;
        const rect = await Promise.resolve(win.webContents.executeJavaScript?.(SCREEN_RECT, true)).catch(() => null);
        image = rect ? await win.webContents.capturePage(rect) : await win.webContents.capturePage();
        if (image && !image.isEmpty?.() && !isBlank(image)) break;
        image = null;
      }
      if (!image) return null; // nothing drawn yet: keep the pixel cover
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
    if ((attempts.get(key) || 0) >= MAX_ATTEMPTS) return null;
    attempts.set(key, (attempts.get(key) || 0) + 1);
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

module.exports = { createPreviewStore, previewKey, isBlank, PREVIEW_WIDTH, SETTLE_MS, PRESS_PLAY, SCREEN_RECT, MAX_ATTEMPTS };
