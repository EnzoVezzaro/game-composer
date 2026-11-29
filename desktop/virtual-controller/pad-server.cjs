// The only thing a phone can reach: a pad page, its static assets, a join
// endpoint and one WebSocket. It never proxies the player, the ROM, saves,
// Kiri or anything else on this machine.
//
//   tunnel mode: listens on 127.0.0.1 only; cloudflared is the one client.
//                Host must be the tunnel hostname, Origin https://<that host>.
//   lan mode:    listens on 0.0.0.0; only private source addresses, Host must
//                be <lan-ip>:<port>, Origin http://<lan-ip>:<port>.
//
// The token and session rules live in pad-session.cjs; this file only checks
// transport facts and turns frames into { b, down } events.
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const ws = require('./ws-lite.cjs');
const { parsePadMessage } = require('./pad-input.cjs');

const SUBPROTOCOL = 'kitty.pad.v1';
const READY_PATH = '/__kitty_ready';
const READY_HEADER = 'X-Kitty-Pad';
const MAX_BODY = 1024;
const MSG_WINDOW_MS = 1000;
const MSG_LIMIT = 120;

const ASSETS = Object.freeze({
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/pad.css': ['pad.css', 'text/css; charset=utf-8'],
  '/pad.js': ['pad.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
});

function normalizeIp(value) {
  return String(value || '').replace(/^::ffff:/, '');
}
function isLoopbackIp(ip) {
  const v = normalizeIp(ip);
  return v === '127.0.0.1' || v === '::1';
}
function isPrivateIp(ip) {
  const v = normalizeIp(ip);
  return isLoopbackIp(v) || /^10\./.test(v) || /^172\.(1[6-9]|2\d|3[01])\./.test(v)
    || /^192\.168\./.test(v) || /^169\.254\./.test(v) || /^f[cd]/i.test(v);
}

function createPadServer({
  session,
  profile,
  mode = 'tunnel',
  lanIp = null,
  port = 0,
  assetsDir = path.join(__dirname, 'pad'),
  onEvent = () => {},
  now = Date.now,
} = {}) {
  if (!session || !profile) throw new TypeError('session and profile are required');
  if (mode !== 'tunnel' && mode !== 'lan') throw new TypeError('mode must be tunnel or lan');
  if (mode === 'lan' && !isPrivateIp(lanIp)) throw new TypeError('lan mode needs a private lanIp');
  const assets = new Map();
  for (const [route, [file, type]] of Object.entries(ASSETS)) {
    assets.set(route, { body: fs.readFileSync(path.join(assetsDir, file)), type });
  }
  let publicHost = null; // "<name>.trycloudflare.com" or "<lan-ip>:<port>"
  let boundPort = null;
  let guest = null; // { conn, pressed:Set, window:{start,count} }
  const sockets = new Set();

  const scheme = () => (mode === 'tunnel' ? 'https' : 'http');
  const wsScheme = () => (mode === 'tunnel' ? 'wss' : 'ws');

  function hostAllowed(req) {
    if (!publicHost) return false;
    return String(req.headers.host || '').toLowerCase() === publicHost;
  }
  function originAllowed(req) {
    const origin = req.headers.origin;
    return origin === `${scheme()}://${publicHost}`;
  }
  function sourceAllowed(req) {
    const remote = req.socket.remoteAddress;
    return mode === 'tunnel' ? isLoopbackIp(remote) : isPrivateIp(remote);
  }

  function csp() {
    return `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; manifest-src 'self'; `
      + `connect-src 'self' ${wsScheme()}://${publicHost}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  }

  function send(res, status, type, body, extra = {}) {
    const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    res.writeHead(status, {
      'Content-Type': type, 'Content-Length': payload.length, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
      ...(mode === 'tunnel' ? { 'Strict-Transport-Security': 'max-age=600' } : {}),
      ...extra,
    });
    res.end(payload);
  }
  const json = (res, status, value) => send(res, status, 'application/json', JSON.stringify(value));

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) { reject(new RangeError('body too large')); req.destroy(); return; }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  async function onRequest(req, res) {
    if (!sourceAllowed(req) || !hostAllowed(req)) return send(res, 403, 'text/plain', 'forbidden');
    const pathname = new URL(req.url, 'http://pad.invalid').pathname;
    if (pathname === READY_PATH && req.method === 'GET') {
      res.writeHead(204, { [READY_HEADER]: '1', 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (session.state === 'closed') return send(res, 410, 'text/plain', 'This controller link has ended.');
    if (req.method === 'GET' && assets.has(pathname)) {
      const asset = assets.get(pathname);
      return send(res, 200, asset.type, asset.body, pathname === '/' || pathname === '/index.html' ? { 'Content-Security-Policy': csp() } : {});
    }
    if (pathname === '/join') {
      if (req.method !== 'POST') return send(res, 405, 'text/plain', 'method not allowed', { Allow: 'POST' });
      if (!originAllowed(req)) return json(res, 403, { error: 'bad origin' });
      if (!/^application\/json\b/.test(String(req.headers['content-type'] || ''))) return json(res, 415, { error: 'json only' });
      let body = {};
      try { body = JSON.parse(await readBody(req)); } catch { body = {}; }
      const result = session.redeem(typeof body.token === 'string' ? body.token : '', body.device);
      if (!result.ok) {
        if (session.state === 'closed') onEvent({ type: 'closed', reason: session.closeReason });
        return json(res, result.status, { error: result.error });
      }
      onEvent({ type: 'joined', device: result.device });
      return json(res, 200, { ok: true, session: result.sessionId, profile: profile.id, label: profile.label, buttons: profile.buttons, protocol: SUBPROTOCOL });
    }
    if (req.method !== 'GET') return send(res, 405, 'text/plain', 'method not allowed', { Allow: 'GET' });
    return send(res, 404, 'text/plain', 'not found');
  }

  function releaseAll(entry) {
    for (const b of entry.pressed) onEvent({ type: 'input', b, down: false, at: now(), release: true });
    entry.pressed.clear();
  }

  function onUpgrade(req, socket) {
    if (!sourceAllowed(req) || !hostAllowed(req) || !originAllowed(req)) return ws.rejectUpgrade(socket, '403 Forbidden');
    const url = new URL(req.url, 'http://pad.invalid');
    if (url.pathname !== '/ws') return ws.rejectUpgrade(socket, '404 Not Found');
    const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map((v) => v.trim());
    if (String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13'
      || !ws.isValidKey(req.headers['sec-websocket-key']) || !protocols.includes(SUBPROTOCOL)) return ws.rejectUpgrade(socket, '400 Bad Request');
    const auth = session.authorizeSocket(url.searchParams.get('s') || '');
    if (!auth.ok) return ws.rejectUpgrade(socket, auth.status === 410 ? '410 Gone' : '403 Forbidden');
    // Same guest reconnecting (new network, woke from sleep): the new socket wins.
    if (guest) { const old = guest; guest = null; releaseAll(old); old.conn.close(4000); }
    const entry = { conn: null, pressed: new Set(), window: { start: now(), count: 0 } };
    entry.conn = ws.acceptUpgrade(req, socket, {
      protocol: SUBPROTOCOL,
      maxPayload: 256,
      onMessage: (text) => onMessage(entry, text),
      onClose: () => {
        sockets.delete(socket);
        if (guest !== entry) return;
        guest = null;
        releaseAll(entry);
        session.detach();
        onEvent({ type: 'disconnected' });
      },
    });
    sockets.add(socket);
    guest = entry;
    session.attach();
    entry.conn.send(JSON.stringify({ t: 'welcome', profile: profile.id, buttons: profile.buttons }));
    onEvent({ type: 'connected', device: session.device, reconnect: auth.replaces });
  }

  function onMessage(entry, text) {
    const t = now();
    if (t - entry.window.start > MSG_WINDOW_MS) entry.window = { start: t, count: 0 };
    if (++entry.window.count > MSG_LIMIT) throw new Error('rate limit');
    const msg = parsePadMessage(text, profile);
    if (!msg) throw new Error('bad message');
    if (msg.t === 'ping') { entry.conn.send(JSON.stringify({ t: 'pong', id: msg.id })); return; }
    session.touch();
    if (msg.t === 'release') { releaseAll(entry); return; }
    const down = msg.t === 'down';
    if (down === entry.pressed.has(msg.b)) return; // duplicate edge
    if (down) entry.pressed.add(msg.b); else entry.pressed.delete(msg.b);
    onEvent({ type: 'input', b: msg.b, down, at: t, n: msg.n });
  }

  const server = http.createServer((req, res) => {
    onRequest(req, res).catch(() => { if (!res.headersSent) send(res, 500, 'text/plain', 'request failed'); else res.destroy(); });
  });
  server.on('upgrade', onUpgrade);
  server.on('clientError', (_e, socket) => socket.destroy());
  server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;

  function listen() {
    const host = mode === 'tunnel' ? '127.0.0.1' : '0.0.0.0';
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        boundPort = server.address().port;
        if (mode === 'lan') publicHost = `${lanIp}:${boundPort}`;
        resolve(boundPort);
      });
    });
  }

  function kick(code = 4001) {
    if (!guest) return false;
    const entry = guest; guest = null;
    releaseAll(entry);
    entry.conn.send(JSON.stringify({ t: 'bye' }));
    entry.conn.close(code);
    return true;
  }

  function close() {
    kick(4002);
    return new Promise((resolve) => {
      server.close(() => resolve());
      for (const socket of sockets) socket.destroy();
    });
  }

  return {
    listen, close, kick,
    setPublicHost(host) { if (mode === 'tunnel') publicHost = String(host).toLowerCase(); },
    get publicHost() { return publicHost; },
    get port() { return boundPort; },
    get origin() { return publicHost ? `${scheme()}://${publicHost}` : null; },
    get guestConnected() { return Boolean(guest); },
  };
}

module.exports = { createPadServer, SUBPROTOCOL, READY_PATH, READY_HEADER, isPrivateIp, isLoopbackIp, ASSETS };
