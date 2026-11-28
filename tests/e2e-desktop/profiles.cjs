// Per-test profiles: which manifest the app opens, how the player is started,
// and which keyboard keys carry the controls.mapping buttons (Start, D-pad, A).
const has = (urls, pattern) => urls.some((url) => pattern.test(url));

const EJS_FRAME = `(() => {
  const f = window.EJS_emulator && EJS_emulator.gameManager && EJS_emulator.gameManager.functions
    && EJS_emulator.gameManager.functions.getFrameNum;
  return typeof f === 'function' ? f() : null;
})()`;

// Installed with BrowserContext.addInitScript before the player page exists, so it
// wraps the page's own WebSocket and records exactly what crossed the page
// boundary: container-stamped video frames, int16 PCM and the page's sends.
// Only active on the loopback http player origin (not the app's file:// UI).
function streamProbe() {
  if (location.protocol !== 'http:' || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname) || window.__gcProbe) return;
  const NativeSocket = window.WebSocket;
  const PCM_CAP = 48000 * 2 * 120;
  const RING = 300; // ~5 s at 60 Hz: keeps a pre-input baseline for latency checks
  const probe = {
    installedAt: Date.now(), href: location.href, sockets: [], text: [], sent: [], video: [], audio: [], ring: [],
    pcm: new Int16Array(PCM_CAP), pcmLen: 0, pcmCount: 0, pcmSumSq: 0, pcmPeak: 0, nonArrayBuffer: 0,
    marks: {}, audioContexts: [],
  };
  Object.defineProperty(window, '__gcProbe', { value: probe, enumerable: false });
  probe.mark = (name) => { probe.marks[name] = { at: Date.now(), pcmLen: probe.pcmLen, videoCount: probe.video.length }; return probe.marks[name]; };
  probe.toB64 = (bytes) => {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
  };
  probe.canvasBytes = () => {
    const c = document.querySelector('#screen');
    return new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer);
  };
  probe.equal = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  // Which container-stamped frame is the canvas showing right now?
  probe.canvasMatch = () => {
    const canvas = probe.canvasBytes();
    const newest = probe.ring[probe.ring.length - 1];
    for (let i = probe.ring.length - 1; i >= 0; i--) {
      if (probe.equal(canvas, probe.ring[i].bytes)) {
        return { matchedFrame: probe.ring[i].frame, matchedAt: probe.ring[i].at, newestFrame: newest && newest.frame, ringSize: probe.ring.length, at: Date.now() };
      }
    }
    return { matchedFrame: null, newestFrame: newest && newest.frame, ringSize: probe.ring.length, at: Date.now() };
  };
  probe.latest = () => { const f = probe.ring[probe.ring.length - 1]; return f ? { frame: f.frame, at: f.at, b64: probe.toB64(f.bytes) } : null; };
  probe.frameByNumber = (number) => { const f = probe.ring.find((r) => r.frame === number); return f ? { frame: f.frame, at: f.at, b64: probe.toB64(f.bytes) } : null; };
  // Stable modal RGB crop over a range of container-stamped frames. Used for
  // score digits so transient sprites cannot make an idle window look like a score change.
  probe.stableCrop = (from, to, box) => {
    const rows = probe.ring.filter((r) => r.frame >= from && r.frame <= to);
    if (!rows.length) return { from, to, frameCount: 0, b64: null };
    const width = box.x1 - box.x0; const height = box.y1 - box.y0;
    const out = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const offset = ((box.y0 + y) * 256 + box.x0 + x) * 4;
      const counts = new Map();
      for (const row of rows) {
        const key = (row.bytes[offset] << 16) | (row.bytes[offset + 1] << 8) | row.bytes[offset + 2];
        const entry = counts.get(key) || { count: 0, key };
        entry.count++;
        counts.set(key, entry);
      }
      let best = null;
      for (const value of counts.values()) if (!best || value.count > best.count) best = value;
      const target = (y * width + x) * 4;
      out[target] = (best.key >> 16) & 0xff; out[target + 1] = (best.key >> 8) & 0xff;
      out[target + 2] = best.key & 0xff; out[target + 3] = 255;
    }
    return { from, to, frameCount: rows.length, firstFrame: rows[0].frame, lastFrame: rows[rows.length - 1].frame, width, height, b64: probe.toB64(out) };
  };
  probe.firstAfter = (at) => { const f = probe.ring.find((r) => r.at > at); return f ? { frame: f.frame, at: f.at, b64: probe.toB64(f.bytes) } : null; };
  probe.pcmB64 = (start, count) => probe.toB64(new Uint8Array(probe.pcm.buffer, start * 2, Math.max(0, Math.min(count, probe.pcmLen - start)) * 2));
  // First container frame after `at` that differs from the last frame before `at` by > share.
  probe.firstChangeAfter = (at, share) => {
    const base = [...probe.ring].reverse().find((r) => r.at <= at);
    if (!base) return { error: 'no baseline frame in ring' };
    for (const r of probe.ring) {
      if (r.at <= at) continue;
      let changed = 0;
      for (let i = 0; i < r.bytes.length; i += 4) {
        if (Math.abs(r.bytes[i] - base.bytes[i]) > 24 || Math.abs(r.bytes[i + 1] - base.bytes[i + 1]) > 24 || Math.abs(r.bytes[i + 2] - base.bytes[i + 2]) > 24) changed++;
      }
      if (changed / (r.bytes.length / 4) > share) return { baseFrame: base.frame, frame: r.frame, at: r.at, latencyMs: r.at - at, changedShare: changed / (r.bytes.length / 4) };
    }
    return { baseFrame: base.frame, frame: null };
  };
  probe.summary = () => ({
    installedAt: probe.installedAt, sockets: probe.sockets, textCount: probe.text.length, text: probe.text.slice(-40),
    sent: probe.sent.slice(-80), videoCount: probe.video.length, audioMsgCount: probe.audio.length, pcmCount: probe.pcmCount,
    nonArrayBuffer: probe.nonArrayBuffer, marks: probe.marks,
    audioContextStates: probe.audioContexts.map((c) => ({ state: c.state, sampleRate: c.sampleRate, currentTime: c.currentTime })),
  });
  probe.videoBetween = (from, to) => probe.video.filter((v) => v[1] >= from && v[1] <= to);
  // Container-stamped frames received in [from, to], as base64 RGBA.
  probe.framesBetween = (from, to) => probe.ring.filter((r) => r.at >= from && r.at <= to).map((r) => ({ frame: r.frame, at: r.at, b64: probe.toB64(r.bytes) }));
  // Per received frame in [from, to]: pixels of an exact RGB colour inside rows [y0, y1) and their x extent.
  probe.colourTrack = (rgb, y0, y1, from, to) => probe.ring.filter((r) => r.at >= from && r.at <= to).map((r) => {
    let count = 0; let minX = 256; let maxX = -1;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < 256; x++) {
        const o = (y * 256 + x) * 4;
        if (r.bytes[o] === rgb[0] && r.bytes[o + 1] === rgb[1] && r.bytes[o + 2] === rgb[2]) { count++; if (x < minX) minX = x; if (x > maxX) maxX = x; }
      }
    }
    return { frame: r.frame, at: r.at, count, minX: count ? minX : null, maxX: count ? maxX : null };
  });
  class ProbeSocket extends NativeSocket {
    constructor(url, protocols) {
      super(url, protocols);
      const meta = { url: String(url), protocols: protocols === undefined ? null : protocols, createdAt: Date.now(), openedAt: null, closedAt: null };
      probe.sockets.push(meta);
      this.addEventListener('open', () => { meta.openedAt = Date.now(); });
      this.addEventListener('close', (e) => { Object.assign(meta, { closedAt: Date.now(), closeCode: e.code, closeReason: e.reason, wasClean: e.wasClean }); });
      this.addEventListener('message', (e) => {
        const at = Date.now();
        if (typeof e.data === 'string') { probe.text.push({ at, data: e.data.slice(0, 400) }); return; }
        if (!(e.data instanceof ArrayBuffer)) { probe.nonArrayBuffer++; return; }
        const view = new DataView(e.data);
        const type = view.getUint8(0);
        const frame = view.getUint32(4, true);
        if (type === 1) {
          if (probe.video.length < 500000) probe.video.push([frame, at, e.data.byteLength]);
          probe.ring.push({ frame, at, bytes: new Uint8Array(e.data, 8) });
          if (probe.ring.length > RING) probe.ring.shift();
        } else if (type === 2) {
          const pcm = new Int16Array(e.data, 8, (e.data.byteLength - 8) >> 1);
          probe.audio.push([frame, at, pcm.length]);
          for (let i = 0; i < pcm.length; i++) {
            const v = pcm[i];
            probe.pcmSumSq += v * v;
            if (Math.abs(v) > probe.pcmPeak) probe.pcmPeak = Math.abs(v);
          }
          probe.pcmCount += pcm.length;
          if (probe.pcmLen + pcm.length <= PCM_CAP) { probe.pcm.set(pcm, probe.pcmLen); probe.pcmLen += pcm.length; }
        }
      });
    }
    send(data) {
      probe.sent.push({ at: Date.now(), data: typeof data === 'string' ? data.slice(0, 200) : '(binary)' });
      return super.send(data);
    }
  }
  window.WebSocket = ProbeSocket;
  const NativeAudio = window.AudioContext;
  if (NativeAudio) {
    window.AudioContext = class extends NativeAudio {
      constructor(...args) { super(...args); probe.audioContexts.push(this); }
    };
  }
}

const PROFILES = {
  snes: {
    id: 'snes-pocket-bugs',
    title: 'Test 1 (SNES substitute): Pocket Bugs homebrew, EmulatorJS 4.2.3 snes9x',
    configPath: 'examples/snes/gamecomposer.yml',
    open: { kind: 'file', path: 'examples/snes/gamecomposer.yml' },
    service: 'snes',
    canvas: '#game canvas',
    mapping: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' },
    frameCounter: EJS_FRAME,
    settleMs: 4000,
    intervalMs: 7000,
    // EmulatorJS default keyboard layout for player 1: Enter=START, z=A (index 8), arrows=D-pad.
    inputs: [
      { control: 'start', key: 'Enter', hold: 150 },
      { wait: 1500 },
      { control: 'a', key: 'z', hold: 150 },
      { wait: 1200 },
      { control: 'dpad.up', key: 'ArrowUp', hold: 1500 },
      { control: 'dpad.right', key: 'ArrowRight', hold: 1000 },
    ],
    async prepare(page, record) {
      const start = page.locator('.ejs_start_button');
      await start.waitFor({ state: 'visible', timeout: 60_000 });
      record.steps.push({ step: `click EmulatorJS "${(await start.innerText()).trim()}"`, at: new Date().toISOString() });
      // Trusted clicks only. If the mousedown scrolls the page, the click lands on
      // the parent and EmulatorJS ignores it; a second real click then works.
      record.startClicks = [];
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (!(await start.isVisible().catch(() => false))) break;
        await start.click();
        record.startClicks.push({ attempt, at: new Date().toISOString() });
        const begun = await page.waitForFunction(() => window.EJS_emulator && (EJS_emulator.started
          || !document.querySelector('.ejs_start_button')), null, { timeout: 5_000 }).then(() => true, () => false);
        if (begun) break;
      }
      try {
        await page.waitForFunction(() => window.EJS_emulator && EJS_emulator.started && !EJS_emulator.paused, null, { timeout: 90_000 });
      } catch (error) {
        record.prepareFailure = await page.evaluate(() => ({
          started: window.EJS_emulator && EJS_emulator.started, paused: window.EJS_emulator && EJS_emulator.paused,
          failedToStart: window.EJS_emulator && EJS_emulator.failedToStart, visibility: document.visibilityState,
          hasFocus: document.hasFocus(), text: document.querySelector('#game') && document.querySelector('#game').innerText.slice(0, 400),
        })).catch((e) => ({ error: String(e) }));
        throw new Error(`EmulatorJS did not start: ${JSON.stringify(record.prepareFailure)}`);
      }
    },
    stateProbe: `(() => ({
      started: EJS_emulator.started, paused: EJS_emulator.paused, failedToStart: EJS_emulator.failedToStart,
      ejsVersion: EJS_emulator.ejsVersion, core: window.EJS_core, gameUrl: EJS_emulator.config && EJS_emulator.config.gameUrl,
      frameNum: ${EJS_FRAME},
      keyMap: (() => { const c = EJS_emulator.defaultControllers && EJS_emulator.defaultControllers[0];
        return c ? Object.fromEntries(Object.entries(c).filter(([k]) => ['3','4','5','6','7','8'].includes(k))
          .map(([k, v]) => [k, v && (v.value || v.key || v)])) : null; })(),
    }))()`,
    authenticity(record) {
      const urls = record.playerResources || [];
      const rom = has(urls, /\/rom$/);
      const core = has(urls, /snes9x/i);
      const ok = rom && core && record.playerState?.started === true;
      return { ok, romRequested: rom, coreLoaded: core, reason: ok ? 'snes9x core loaded and /rom fetched' : 'player did not load the snes9x core and the ROM' };
    },
  },
  nes: {
    id: 'nes-table-tennis',
    title: 'Test 2 (NES): 8-Bit Table Tennis, jsnes 2.1.0',
    configPath: 'templates/02-nes-local-homebrew/gamecomposer.yml',
    open: { kind: 'template', id: '02-nes-local-homebrew' },
    service: 'nes',
    canvas: '#screen canvas',
    mapping: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' },
    frameCounter: null,
    settleMs: 3000,
    intervalMs: 6000,
    // jsnes.Browser keyboard layout used by the player: arrows=D-pad, x=A, z=B, Enter=Start.
    inputs: [
      { control: 'start', key: 'Enter', hold: 200 },
      { wait: 1500 },
      { control: 'a', key: 'x', hold: 200 },
      { wait: 800 },
      { control: 'dpad.up', key: 'ArrowUp', hold: 1200 },
      { control: 'dpad.down', key: 'ArrowDown', hold: 800 },
    ],
    async prepare(page, record) {
      await page.locator('#start').waitFor({ state: 'visible', timeout: 30_000 });
      record.steps.push({ step: 'click player "Play"', at: new Date().toISOString() });
      await page.locator('#start').click();
      await page.locator('#screen canvas').waitFor({ state: 'visible', timeout: 30_000 });
    },
    stateProbe: `(() => ({
      jsnesGlobal: typeof window.jsnes, title: document.title,
      status: document.querySelector('#status') && document.querySelector('#status').textContent,
      scripts: [...document.scripts].map((s) => s.src || '(inline)'),
    }))()`,
    authenticity(record) {
      const urls = record.playerResources || [];
      const rom = has(urls, /\/rom$/);
      const emulator = has(urls, /\/jsnes\.js$/) || record.playerState?.jsnesGlobal === 'object';
      const ok = rom && emulator;
      return {
        ok, romRequested: rom, emulatorLoaded: emulator,
        reason: ok ? 'jsnes loaded and /rom fetched'
          : 'player page never loads jsnes or requests /rom: the canvas is a hand-written JS paddle game, not the 8-Bit Table Tennis ROM under jsnes',
      };
    },
  },
  // Real Desktop App -> Kiri -> in-container jsnes host. Authenticity is reversed
  // relative to `nes`: the page must NOT carry an emulator.
  'nes-sandbox': {
    id: 'nes-sandbox',
    flow: 'sandbox',
    title: 'Kitty MVP gate: VOID LANCER v1.0.0 (MIT), jsnes 2.1.0 inside the Kiri container (sandbox-stream)',
    game: { title: 'VOID LANCER', rom: 'templates/02-nes-local-homebrew/assets/void-lancer-v1.0.0.nes',
      romSha256: '5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a' },
    configPath: 'templates/02-nes-local-homebrew/gamecomposer.yml',
    open: { kind: 'template', id: '02-nes-local-homebrew' },
    service: 'nes',
    canvas: '#screen',
    savePath: 'templates/02-nes-local-homebrew/data/saves/checkpoint.json',
    mapping: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' },
    // player.html KEYS: Enter=START, KeyX=A, arrows=D-pad.
    keys: { start: 'Enter', a: 'x', left: 'ArrowLeft', right: 'ArrowRight' },
    initScript: streamProbe,
    // restoreMax is calibrated for a scrolling game, not Table Tennis: two
    // ordinary in-game idle frames differ by 0.10412 (6397/61440 pixels), and
    // the canvas read ~400 ms after Load has advanced further (0.12738). The
    // real checkpoint restored from the container reproduces the first frame
    // exactly; a genuinely different state (pre-load control) differs by
    // 0.17432. 0.14 sits above ordinary frame drift and below a wrong state.
    thresholds: { idleMax: 0.01, sceneMin: 0.05, fpsMin: 50, restoreMax: 0.14, rmsMin: 1 },
    // VOID LANCER player ship, derived from rendered frames: the only in-play pixels of
    // colour #18e2e5 in rows 190-230 form a 16 px wide blob (~46 px). On the title the
    // same colour is spread over ~415 px, so a compact blob in the band means "in play".
    ship: { rgb: [0x18, 0xe2, 0xe5], y0: 190, y1: 230, minCount: 20, maxWidth: 24 },
    // The ROM's leftward reach varies with game state (observed leftmost x=8
    // to 42 across runs, always >= 78 px left of the idle x=120). Accept a
    // reach into the left third of the play field, and require a strong
    // rightward displacement from that measured endpoint; idle is the baseline.
    leftShipMaxX: 48, leftShipMinDisplacement: 60, shipMinDisplacement: 80,
    // Offsets after the Start response frame; poll /health so the ROM controls
    // land in CEO-verified frame windows instead of relying on host wall time.
    leftFrameOffset: 57, rightFrameOffset: 137, aFrameOffset: 217, inputHoldFrames: 60,
    // Score digits (top-left HUD), sampled over multiple stream frames.
    // The modal crop is taken over a window of held-input frames; each side of
    // an idle split must still contain at least scoreMinFrames stamped frames.
    scoreBox: { x0: 0, x1: 56, y0: 7, y1: 16 },
    scoreWindowFrames: 30, scoreMinFrames: 10,
    authenticity(record) {
      const urls = record.playerResources || [];
      const jsnesRequested = has(urls, /jsnes/i);
      const romRequested = has(urls, /\/rom$/);
      const jsnesGlobal = record.playerState?.jsnesGlobal;
      const ok = !jsnesRequested && !romRequested && jsnesGlobal === 'undefined';
      return {
        ok, jsnesRequested, romRequested, jsnesGlobal,
        reason: ok ? 'page loads no emulator script, no ROM, and has no window.jsnes'
          : 'page carries the emulator or the ROM itself: the emulator is not (only) in the container',
      };
    },
  },
};

module.exports = { PROFILES, streamProbe };
