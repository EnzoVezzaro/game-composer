// In-container NES host: runs the pinned jsnes 2.1.0 core headless under Node and
// streams frames/audio to a thin browser page over a loopback WebSocket.
// The page never receives emulator code; every frame, sample and state change
// originates in this process. Node built-ins only (RFC 6455 over node:http).
import { createHash } from "node:crypto";
import { readFileSync, promises as fs } from "node:fs";
import { createServer } from "node:http";
import { endianness } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PINNED_SHA256 = "84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41";
const SAVE_DIR = "/gamecomposer/saves";
const savePath = (slot) => join(SAVE_DIR, slot === 1 ? "checkpoint.json" : `checkpoint-${slot}.json`);
const MAX_SAVE_BYTES = 4_000_000;
const MAX_CLIENT_MESSAGE = 256;
const MAX_CLIENT_BUFFER = 64 * 1024;
const MAX_CLIENTS = 4;
const MAX_CLIENT_BACKLOG = 2 * 1024 * 1024;
const SUBPROTOCOL = "gamecomposer.v1";
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"; // RFC 6455 section 1.3;
const FRAME_HZ = 60.0988; // NTSC frame rate; keeps emitted audio matched to wall time
const SAMPLE_RATE = 48_000;
const WIDTH = 256;
const HEIGHT = 240;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

const here = dirname(fileURLToPath(import.meta.url));

function fail(message) {
  process.stderr.write(`emulator-host: ${message}\n`);
  process.exit(1);
}

if (endianness() !== "LE") fail("little-endian host required for RGBA frame layout");

const port = Number.parseInt(process.env.GAMECOMPOSER_PORT ?? "8080", 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) fail("GAMECOMPOSER_PORT must be between 1 and 65535");
const romPath = process.argv[2];
if (!romPath) fail("usage: emulator-host.mjs <rom-path>");
const emulatorPath = process.env.GAMECOMPOSER_EMULATOR_SOURCE;
if (!emulatorPath) fail("GAMECOMPOSER_EMULATOR_SOURCE is not set");

// Load the pinned core from the verified bytes themselves (no re-read after hashing).
function loadJsnes(path) {
  const bytes = readFileSync(path);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== PINNED_SHA256) fail(`emulator source sha256 mismatch: ${digest}`);
  const mod = { exports: {} };
  new Function("module", "exports", bytes.toString("utf8"))(mod, mod.exports);
  const lib = mod.exports;
  if (typeof lib?.NES !== "function" || typeof lib?.Controller !== "function") fail("jsnes UMD exports missing NES/Controller");
  return lib;
}

const jsnes = loadJsnes(emulatorPath);
const C = jsnes.Controller;
const BUTTONS = new Map([
  ["A", C.BUTTON_A], ["B", C.BUTTON_B], ["SELECT", C.BUTTON_SELECT], ["START", C.BUTTON_START],
  ["UP", C.BUTTON_UP], ["DOWN", C.BUTTON_DOWN], ["LEFT", C.BUTTON_LEFT], ["RIGHT", C.BUTTON_RIGHT],
]);

// ---- emulator state -------------------------------------------------------
// Wire format (binary, little-endian): [type u8][channels u8][reserved u16][frame u32][payload]
// type 1 = video, payload 256x240 RGBA bytes; type 2 = audio, payload interleaved stereo int16.
const HEADER = 8;
const videoMsg = Buffer.alloc(HEADER + WIDTH * HEIGHT * 4);
const videoPixels = new Uint32Array(videoMsg.buffer, videoMsg.byteOffset + HEADER, WIDTH * HEIGHT);
const audioMax = Math.ceil(SAMPLE_RATE / 50) * 2;
const audioPcm = new Int16Array(audioMax);
let audioLen = 0;
let frame = 0;
let pausedReason = "loading";
let frameReady = false;
let hasFrame = false; // a picture exists to hand to a player that joins later
let paused = false;
let speed = 1;

const nes = new jsnes.NES({
  sampleRate: SAMPLE_RATE,
  emulateSound: true,
  onFrame(buffer) {
    // jsnes PPU buffer: Uint32Array(61440), pixel = 0x00BBGGRR; as LE bytes R,G,B,0.
    for (let i = 0; i < videoPixels.length; i++) videoPixels[i] = 0xff000000 | buffer[i];
    frameReady = true;
    hasFrame = true;
  },
  onAudioSample(left, right) {
    // jsnes emits sample/32768 floats (nominal [-1, 1)); clamp to 16-bit PCM.
    if (audioLen + 2 > audioMax) return;
    audioPcm[audioLen++] = toPcm(left);
    audioPcm[audioLen++] = toPcm(right);
  },
});

function toPcm(value) {
  const v = Math.max(-1, Math.min(1, Number(value) || 0));
  return v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff);
}

try {
  nes.loadROM(new Uint8Array(readFileSync(romPath)));
  pausedReason = null;
} catch (error) {
  pausedReason = `rom-load-failed: ${error.message}`;
  process.stderr.write(`emulator-host: ${pausedReason}\n`);
}

// ---- input ----------------------------------------------------------------
const clients = new Set();
const held = new Set();
let inputEvents = 0;
let lastInput = null;

// Each applied edge is logged to stdout so `kiri logs` proves input reached the core.
function recordInput(kind, button) {
  inputEvents++;
  lastInput = { kind, button, frame };
  process.stdout.write(`emulator-host: input ${kind} ${button} frame=${frame}\n`);
}

function applyInput() {
  const wanted = new Set();
  for (const client of clients) for (const b of client.pressed) wanted.add(b);
  for (const b of wanted) if (!held.has(b)) { nes.buttonDown(1, BUTTONS.get(b)); recordInput("down", b); }
  for (const b of held) if (!wanted.has(b)) { nes.buttonUp(1, BUTTONS.get(b)); recordInput("up", b); }
  held.clear();
  for (const b of wanted) held.add(b);
}

// ---- tick loop ------------------------------------------------------------
const intervalMs = 1000 / FRAME_HZ;
let nextTick = performance.now();

function tick() {
  if (pausedReason === null && !paused) {
    try {
      audioLen = 0;
      frameReady = false;
      // jsnes defaults ppu.clipToTvSize=true, which zeroes columns 248-255 plus the top/bottom
      // 8 rows (and forces the left 8 columns off). 8-Bit Table Tennis draws both paddles in
      // those edge columns, so the crop hides them. Re-applied each frame because reset()/
      // loadROM() construct a new PPU. Game-requested left-column clipping still applies.
      nes.ppu.clipToTvSize = false;
      for (let step = 0; step < speed; step++) nes.frame();
      frame += speed;
      broadcastFrame();
    } catch (error) {
      pausedReason = `crashed: ${error.message}`;
      process.stderr.write(`emulator-host: ${pausedReason}\n`);
      broadcastText({ t: "status", pausedReason });
    }
  }
  nextTick += intervalMs;
  const now = performance.now();
  if (now - nextTick > intervalMs * 5) nextTick = now; // do not spiral after a stall
  timer = setTimeout(tick, Math.max(0, nextTick - now));
}
let timer = setTimeout(tick, 0);

function header(type, channels) {
  const h = Buffer.alloc(HEADER);
  h.writeUInt8(type, 0);
  h.writeUInt8(channels, 1);
  h.writeUInt32LE(frame >>> 0, 4);
  return h;
}

function broadcastFrame() {
  if (clients.size === 0) return;
  let audioMsg = null;
  if (audioLen > 0) {
    const pcm = Buffer.from(audioPcm.buffer, 0, audioLen * 2);
    audioMsg = Buffer.concat([header(2, 2), pcm]);
  }
  let frameMsg = null;
  if (frameReady) {
    videoMsg.writeUInt8(1, 0);
    videoMsg.writeUInt32LE(frame >>> 0, 4);
    frameMsg = Buffer.from(videoMsg); // queued writes keep a reference; never mutate it later
  }
  for (const client of clients) {
    if (audioMsg) sendFrame(client.socket, 0x2, audioMsg);
    // Video is droppable under backpressure; audio is small and kept in order.
    if (frameMsg && client.socket.writableLength < MAX_CLIENT_BACKLOG) sendFrame(client.socket, 0x2, frameMsg);
  }
}

function broadcastText(obj) {
  for (const client of clients) sendFrame(client.socket, 0x1, Buffer.from(JSON.stringify(obj)));
}

// ---- saves (server-side only; state never crosses the wire) ---------------
let saveBusy = false;

async function saveCheckpoint(slot) {
  const data = Buffer.from(JSON.stringify(nes.toJSON()));
  if (data.length > MAX_SAVE_BYTES) throw new Error("checkpoint too large");
  const target = savePath(slot);
  const temp = join(dirname(target), `.checkpoint.${process.pid}.${Date.now()}.tmp`);
  await fs.writeFile(temp, data, { flag: "wx", mode: 0o600 });
  await fs.rename(temp, target);
}

async function loadCheckpoint(slot) {
  const handle = await fs.open(savePath(slot), "r");
  try {
    const { size } = await handle.stat();
    if (size < 1 || size > MAX_SAVE_BYTES) throw new Error("checkpoint size out of range");
    const state = JSON.parse(await handle.readFile("utf8"));
    if (!state || typeof state !== "object" || !state.cpu || !state.ppu) throw new Error("checkpoint is not a jsnes state");
    nes.fromJSON(state);
  } finally {
    await handle.close();
  }
}

async function handleStorage(client, action, slot) {
  if (saveBusy) return sendJson(client, { t: "error", message: "checkpoint busy" });
  if (pausedReason !== null) return sendJson(client, { t: "error", message: `emulator paused: ${pausedReason}` });
  saveBusy = true;
  try {
    if (action === "save") await saveCheckpoint(slot);
    else await loadCheckpoint(slot);
    broadcastText({ t: action === "save" ? "saved" : "loaded", frame, slot });
  } catch (error) {
    const message = action === "load" && error.code === "ENOENT" ? "no checkpoint yet" : "checkpoint unavailable";
    process.stderr.write(`emulator-host: ${action} failed: ${error.message}\n`);
    sendJson(client, { t: "error", message });
  } finally {
    saveBusy = false;
  }
}

// ---- client messages ------------------------------------------------------
function sendJson(client, obj) {
  sendFrame(client.socket, 0x1, Buffer.from(JSON.stringify(obj)));
}

function onClientText(client, text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return closeClient(client, 1007);
  }
  if (!msg || typeof msg !== "object") return closeClient(client, 1007);
  if ((msg.t === "down" || msg.t === "up") && BUTTONS.has(msg.b)) {
    if (msg.t === "down") client.pressed.add(msg.b);
    else client.pressed.delete(msg.b);
    return applyInput();
  }
  if (msg.t === "save" || msg.t === "load") {
    const slot = Number.isInteger(msg.slot) && msg.slot >= 1 && msg.slot <= 3 ? msg.slot : 1;
    return void handleStorage(client, msg.t, slot);
  }
  if (msg.t === "pause" || msg.t === "resume") {
    paused = msg.t === "pause";
    return broadcastText({ t: "status", paused, pausedReason });
  }
  if (msg.t === "reset") {
    if (nes.romData === null) return sendJson(client, { t: "error", message: "cartridge unavailable" });
    // JSNES reset() recreates the mapper without loading the cartridge banks.
    nes.reloadROM();
    pausedReason = null;
    paused = false;
    return broadcastText({ t: "reset", frame });
  }
  if (msg.t === "speed") {
    const value = Number(msg.value);
    speed = Number.isFinite(value) ? Math.min(4, Math.max(1, Math.trunc(value))) : 1;
    return broadcastText({ t: "speed", speed });
  }
  return closeClient(client, 1008);
}

// ---- RFC 6455 framing -----------------------------------------------------
function sendFrame(socket, opcode, payload) {
  if (socket.destroyed || !socket.writable) return;
  const len = payload.length;
  let head;
  if (len < 126) {
    head = Buffer.from([0x80 | opcode, len]);
  } else if (len < 0x10000) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2);
  }
  socket.write(head);
  socket.write(payload);
}

function closeClient(client, code) {
  if (!clients.delete(client)) return;
  const body = Buffer.alloc(2);
  body.writeUInt16BE(code, 0);
  sendFrame(client.socket, 0x8, body);
  client.socket.end();
  applyInput();
}

function onSocketData(client, chunk) {
  client.buf = client.buf.length ? Buffer.concat([client.buf, chunk]) : chunk;
  if (client.buf.length > MAX_CLIENT_BUFFER) return closeClient(client, 1009);
  for (;;) {
    const b = client.buf;
    if (b.length < 2) return;
    const fin = b[0] & 0x80;
    const opcode = b[0] & 0x0f;
    const masked = b[1] & 0x80;
    let len = b[1] & 0x7f;
    let off = 2;
    if (b[0] & 0x70) return closeClient(client, 1002); // no extensions negotiated
    if (!masked) return closeClient(client, 1002); // client frames must be masked
    if (len === 126) {
      if (b.length < 4) return;
      len = b.readUInt16BE(2); off = 4;
    } else if (len === 127) {
      return closeClient(client, 1009);
    }
    if (len > MAX_CLIENT_MESSAGE) return closeClient(client, 1009);
    if (b.length < off + 4 + len) return;
    const mask = b.subarray(off, off + 4);
    const payload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) payload[i] = b[off + 4 + i] ^ mask[i & 3];
    client.buf = b.subarray(off + 4 + len);
    if (!fin || opcode === 0x0) return closeClient(client, 1003); // fragmentation unsupported
    if (opcode === 0x8) return closeClient(client, 1000);
    if (opcode === 0x9) { sendFrame(client.socket, 0xa, payload); continue; }
    if (opcode === 0xa) continue;
    if (opcode === 0x1) { onClientText(client, payload.toString("utf8")); if (!clients.has(client)) return; continue; }
    return closeClient(client, 1003);
  }
}

// ---- origin / host checks (parity with the old serve.py save hardening) ---
function trustedRequest(req) {
  const host = req.headers.host ?? "";
  const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
  if (!LOOPBACK_HOSTS.has(hostname)) return false;
  return req.headers.origin === `http://${host}`;
}

function rejectUpgrade(socket, status) {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function onUpgrade(req, socket) {
  socket.on("error", () => socket.destroy());
  const key = req.headers["sec-websocket-key"] ?? "";
  const protocols = String(req.headers["sec-websocket-protocol"] ?? "").split(",").map((p) => p.trim());
  if (req.method !== "GET" || req.url !== "/stream") return rejectUpgrade(socket, "404 Not Found");
  if (String(req.headers.upgrade).toLowerCase() !== "websocket" || req.headers["sec-websocket-version"] !== "13"
      || Buffer.from(key, "base64").length !== 16) return rejectUpgrade(socket, "400 Bad Request");
  if (!trustedRequest(req) || !protocols.includes(SUBPROTOCOL)) return rejectUpgrade(socket, "403 Forbidden");
  if (clients.size >= MAX_CLIENTS) return rejectUpgrade(socket, "503 Service Unavailable");
  const accept = createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(["HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${accept}`, `Sec-WebSocket-Protocol: ${SUBPROTOCOL}`, "", ""].join("\r\n"));
  socket.setNoDelay(true);
  const client = { socket, buf: Buffer.alloc(0), pressed: new Set() };
  clients.add(client);
  socket.on("data", (chunk) => onSocketData(client, chunk));
  socket.on("close", () => { if (clients.delete(client)) applyInput(); });
  sendJson(client, { t: "hello", width: WIDTH, height: HEIGHT, sampleRate: SAMPLE_RATE, frameHz: FRAME_HZ, frame, pausedReason, paused, speed });
  // A paused or crashed host renders no new frames. Hand the newcomer the last
  // picture so its canvas shows the game instead of staying black.
  if (hasFrame) {
    videoMsg.writeUInt8(1, 0);
    videoMsg.writeUInt32LE(frame >>> 0, 4);
    sendFrame(socket, 0x2, Buffer.from(videoMsg));
  }
}

// ---- HTTP -----------------------------------------------------------------
const playerHtml = readFileSync(join(here, "player.html"));
const license = readFileSync(join(here, "JSNES-LICENSE"));
// The phone-controller hook is a separate script so player.html needs only one
// added tag. Its fixed bytes are hashed into the same strict CSP as the inline
// player code; the hook never sees the ROM or emulator state.
const controllerScript = readFileSync(join(here, "vc-player.js"));
const inlineScript = /<script>([\s\S]*?)<\/script>/.exec(playerHtml.toString("utf8"))?.[1] ?? "";
const scriptHash = createHash("sha256").update(inlineScript).digest("base64");
const controllerScriptHash = createHash("sha256").update(controllerScript).digest("base64");

function send(res, status, type, body, extra = {}) {
  res.writeHead(status, {
    "Content-Type": type, "Content-Length": body.length, "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...extra,
  });
  res.end(body);
}

function onRequest(req, res) {
  const path = (req.url ?? "").split("?")[0];
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "text/plain", Buffer.from("method not allowed"), { Allow: "GET, HEAD" });
  if (path === "/health") {
    const body = { frame, pid: process.pid, pausedReason, clients: clients.size, inputEvents, lastInput, held: [...held], emulator: "jsnes@2.1.0",
      emulatorSha256: PINNED_SHA256, sampleRate: SAMPLE_RATE, frameHz: FRAME_HZ, uptimeSeconds: Math.round(process.uptime()), paused, speed };
    return send(res, 200, "application/json", Buffer.from(JSON.stringify(body)));
  }
  if (path === "/") {
    const host = LOOPBACK_HOSTS.has((req.headers.host ?? "").replace(/:\d+$/, "")) ? req.headers.host : "127.0.0.1";
    // 'self' is required for the separate same-origin phone-controller hook:
    // Chromium does not accept a CSP hash as authorization for an external
    // script. Inline page code stays locked to its exact sha256.
    const csp = `default-src 'none'; script-src 'self' 'sha256-${scriptHash}' 'sha256-${controllerScriptHash}'; style-src 'unsafe-inline'; `
      + `connect-src 'self' ws://${host}; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
    return send(res, 200, "text/html; charset=utf-8", playerHtml, { "Content-Security-Policy": csp });
  }
  if (path === "/vc-player.js") return send(res, 200, "text/javascript; charset=utf-8", controllerScript);
  if (path === "/license") return send(res, 200, "text/plain; charset=utf-8", license);
  return send(res, 404, "text/plain", Buffer.from("not found"));
}

const server = createServer(onRequest);
server.on("upgrade", onUpgrade);
server.on("clientError", (_err, socket) => socket.destroy());
server.listen(port, "0.0.0.0", () => {
  process.stderr.write(`emulator-host: pid ${process.pid} serving on :${port}, pausedReason=${pausedReason}\n`);
});

function shutdown() {
  clearTimeout(timer);
  for (const client of [...clients]) closeClient(client, 1001);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
