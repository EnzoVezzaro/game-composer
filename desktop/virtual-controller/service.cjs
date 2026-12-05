// LAN virtual-controller bridge. Runs on the host machine next to the desktop
// app, exposes a phone page on the local network, and forwards button edges to
// the *existing* container WebSocket (127.0.0.1:<mapped-port>/stream). The
// container keeps all authority: this process never runs or patches the ROM.
//
// No dependencies, no download, no tunnel, no credentials: the invite secret
// is generated here and lives only in the QR and in a 0600 session file.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { parseInputMessage, BUTTONS } = require('./input-map.cjs');
const qr = require('./qr.cjs');

const SUBPROTOCOL = 'gamecomposer.v1';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const DEFAULT_PORT = 4571;
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_BODY = 4096;
const MAX_WS_MESSAGE = 256;
const MAX_UPSTREAM_BUFFER = 2 * 1024 * 1024;
const JOIN_LIMIT = 10;
const JOIN_WINDOW_MS = 60_000;

function parseArgs(argv) {
  const args = { port: DEFAULT_PORT, ttlMs: DEFAULT_TTL_MS, host: '0.0.0.0', sessionFile: null, lanIp: null, endpoint: null };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    const value = argv[++i];
    if (value === undefined) throw new Error(`missing value for ${key}`);
    if (key === '--port') args.port = Number(value);
    else if (key === '--ttl') args.ttlMs = Number(value) * 1000;
    else if (key === '--host') args.host = value;
    else if (key === '--session-file') args.sessionFile = value;
    else if (key === '--lan-ip') args.lanIp = value;
    else if (key === '--endpoint') args.endpoint = value;
    else throw new Error(`unknown argument: ${key}`);
  }
  if (!args.endpoint) throw new Error('--endpoint http://127.0.0.1:<mapped-port>/ is required');
  if (!Number.isInteger(args.port) || args.port < 1024 || args.port > 65535) throw new Error('--port must be 1024..65535');
  if (!Number.isInteger(args.ttlMs) || args.ttlMs < 30_000 || args.ttlMs > 86_400_000) throw new Error('--ttl must be 30..86400 seconds');
  if (!['0.0.0.0', '127.0.0.1'].includes(args.host)) throw new Error('--host must be 0.0.0.0 or 127.0.0.1');
  return args;
}

function normalizeIp(value) {
  const text = String(value || '').replace(/^::ffff:/, '');
  return text.startsWith('[') && text.endsWith(']') ? text.slice(1, -1) : text;
}

function isPrivateIp(ip) {
  const value = normalizeIp(ip);
  if (['127.0.0.1', '::1', '0:0:0:0:0:0:0:1'].includes(value)) return true;
  if (/^10\./.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(value)) return true;
  if (/^192\.168\./.test(value)) return true;
  if (/^169\.254\./.test(value)) return true;
  if (/^fc|^fd/i.test(value)) return true; // IPv6 unique local
  return false;
}

function localAddresses() {
  const result = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) if (!item.internal && item.family === 'IPv4') result.push(item.address);
  }
  return result;
}

function chooseLanIp(explicit, available) {
  if (explicit) {
    if (!available.includes(explicit) || !isPrivateIp(explicit)) throw new Error('--lan-ip must be a private address of this machine');
    return explicit;
  }
  return available.find((ip) => /^192\.168\./.test(ip))
    || available.find((ip) => isPrivateIp(ip))
    || null;
}

function endpointFor(input) {
  let url;
  try { url = new URL(input); } catch { throw new Error('--endpoint must be a URL'); }
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]', '0.0.0.0'].includes(url.hostname)) {
    throw new Error('--endpoint must be a loopback player URL');
  }
  if (!Number.isInteger(Number(url.port)) || !url.port) throw new Error('--endpoint must include the mapped host port');
  return { host: url.hostname === '0.0.0.0' ? '127.0.0.1' : url.hostname, port: Number(url.port), path: '/stream', url };
}

function sha256Base64(text) {
  return createHash(text);
}

function createHash(text) {
  return crypto.createHash('sha256').update(text).digest('base64');
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

// ---- RFC 6455 client frames (host -> container) ---------------------------
function maskedFrame(text, opcode = 0x1) {
  const payload = Buffer.from(text, 'utf8');
  const mask = crypto.randomBytes(4);
  let head;
  if (payload.length < 126) head = Buffer.from([0x80 | opcode, 0x80 | payload.length]);
  else if (payload.length < 0x10000) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 0x80 | 126; head.writeUInt16BE(payload.length, 2);
  } else throw new RangeError('upstream message too large');
  const body = Buffer.allocUnsafe(payload.length);
  for (let i = 0; i < payload.length; i++) body[i] = payload[i] ^ mask[i & 3];
  return Buffer.concat([head, mask, body]);
}

function parseUpstreamFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (buffer.length - offset >= 2) {
    const b = buffer;
    const opcode = b[offset] & 0x0f;
    const masked = (b[offset + 1] & 0x80) !== 0;
    let length = b[offset + 1] & 0x7f;
    let header = 2;
    if (length === 126) {
      if (b.length - offset < 4) break;
      length = b.readUInt16BE(offset + 2); header = 4;
    } else if (length === 127) {
      if (b.length - offset < 10) break;
      const big = b.readBigUInt64BE(offset + 2);
      if (big > BigInt(MAX_UPSTREAM_BUFFER)) throw new Error('upstream frame too large');
      length = Number(big); header = 10;
    }
    const maskBytes = masked ? 4 : 0;
    if (length > MAX_UPSTREAM_BUFFER) throw new Error('upstream frame too large');
    if (b.length - offset < header + maskBytes + length) break;
    const payload = Buffer.from(b.subarray(offset + header + maskBytes, offset + header + maskBytes + length));
    if (masked) {
      const mask = b.subarray(offset + header, offset + header + 4);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    }
    frames.push({ opcode, payload });
    offset += header + maskBytes + length;
  }
  return { frames, rest: buffer.subarray(offset) };
}

// ---- pages ---------------------------------------------------------------
function controllerPage(csp) {
  const html = fs.readFileSync(path.join(__dirname, 'controller-page.html'), 'utf8');
  return Buffer.from(html.replace('__CSP__', csp));
}

function qrPage(joinUrl, svgMarkup, csp) {
  const html = fs.readFileSync(path.join(__dirname, 'qr-page.html'), 'utf8');
  return Buffer.from(html.replace('__CSP__', csp).replace('__JOIN_URL__', escapeHtml(joinUrl)).replace('__QR_SVG__', svgMarkup));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const endpoint = endpointFor(args.endpoint);
  const available = localAddresses();
  const lanIp = chooseLanIp(args.lanIp, available);
  if (!lanIp) throw new Error('no private LAN address found on this machine');
  const token = crypto.randomBytes(24).toString('base64url');
  const base = `http://${lanIp}:${args.port}`;
  const joinUrl = `${base}/#${token}`;
  const qrUrl = `${base}/qr`;
  const createdAt = Date.now();
  const expiresAt = createdAt + args.ttlMs;
  const log = (message) => process.stdout.write(`virtual-controller: ${message}\n`);

  const state = {
    token, session: null, clients: new Set(), held: new Set(),
    inputEvents: 0, forwarded: 0, joinAttempts: new Map(), upstreamReady: false,
  };

  // ---- upstream WebSocket (one authoritative emulator per sandbox) -------
  let upstream = null;
  let upstreamBuffer = Buffer.alloc(0);
  let reconnectTimer = null;
  let handshaken = false;

  function sendUpstream(text) {
    if (!upstream || !state.upstreamReady || upstream.destroyed) return false;
    upstream.write(maskedFrame(text));
    state.forwarded++;
    return true;
  }

  function releaseHeld() {
    for (const button of state.held) sendUpstream(JSON.stringify({ t: 'up', b: button }));
    state.held.clear();
  }

  function applyInputs() {
    const wanted = new Set();
    for (const client of state.clients) for (const button of client.pressed) wanted.add(button);
    for (const button of wanted) {
      if (!state.held.has(button)) {
        state.held.add(button);
        sendUpstream(JSON.stringify({ t: 'down', b: button }));
      }
    }
    for (const button of [...state.held]) {
      if (!wanted.has(button)) {
        state.held.delete(button);
        sendUpstream(JSON.stringify({ t: 'up', b: button }));
      }
    }
    state.inputEvents++;
  }

  function connectUpstream() {
    state.upstreamReady = false;
    handshaken = false;
    upstreamBuffer = Buffer.alloc(0);
    const socket = net.connect({ host: endpoint.host, port: endpoint.port });
    upstream = socket;
    const key = crypto.randomBytes(16).toString('base64');
    socket.on('connect', () => {
      socket.write([
        `GET ${endpoint.path} HTTP/1.1`,
        `Host: ${endpoint.host}:${endpoint.port}`,
        `Origin: http://${endpoint.host}:${endpoint.port}`,
        'Upgrade: websocket', 'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`, 'Sec-WebSocket-Version: 13',
        `Sec-WebSocket-Protocol: ${SUBPROTOCOL}`, '', '',
      ].join('\r\n'));
    });
    socket.on('data', (chunk) => {
      upstreamBuffer = Buffer.concat([upstreamBuffer, chunk]);
      if (!handshaken) {
        const end = upstreamBuffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        if (upstreamBuffer.length > 8192) { socket.destroy(); return; }
        const headers = upstreamBuffer.subarray(0, end).toString('latin1');
        if (!/^HTTP\/1\.1 101 /.test(headers) || !/upgrade: websocket/i.test(headers)) {
          log(`upstream rejected upgrade: ${headers.split('\r\n')[0]}`);
          socket.destroy();
          return;
        }
        upstreamBuffer = upstreamBuffer.subarray(end + 4);
        handshaken = true;
        state.upstreamReady = true;
        log(`upstream connected ${endpoint.host}:${endpoint.port}`);
        for (const button of state.held) sendUpstream(JSON.stringify({ t: 'down', b: button }));
      }
      let parsed;
      try { parsed = parseUpstreamFrames(upstreamBuffer); } catch (error) {
        log(`upstream frame error: ${error.message}`);
        socket.destroy();
        return;
      }
      upstreamBuffer = parsed.rest;
      if (upstreamBuffer.length > MAX_UPSTREAM_BUFFER) upstreamBuffer = Buffer.alloc(0);
      for (const frame of parsed.frames) {
        if (frame.opcode === 0x8) { socket.destroy(); return; }
        if (frame.opcode === 0x9 && state.upstreamReady) {
          const mask = crypto.randomBytes(4);
          const body = Buffer.from(frame.payload);
          for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
          socket.write(Buffer.concat([Buffer.from([0x8a, 0x80 | body.length]), mask, body]));
        }
        // Video/audio frames are intentionally not decoded: the player page
        // receives them directly from the container, not through this bridge.
      }
    });
    socket.on('error', (error) => log(`upstream error: ${error.message}`));
    socket.on('close', () => {
      if (upstream === socket) upstream = null;
      state.upstreamReady = false;
      if (!shuttingDown) {
        log('upstream closed; retrying in 1s');
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectUpstream, 1000);
      }
    });
  }

  // ---- HTTP --------------------------------------------------------------
  const controllerHash = sha256Base64(fs.readFileSync(path.join(__dirname, 'controller-page.html'), 'utf8').split('<script>')[1].split('</script>')[0]);
  const qrHash = sha256Base64(fs.readFileSync(path.join(__dirname, 'qr-page.html'), 'utf8').split('<script>')[1].split('</script>')[0]);
  const allowedHosts = new Set([lanIp, '127.0.0.1', 'localhost', '[::1]', ...available]);
  const cspFor = (hash) => `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; `
    + `connect-src 'self' ws://${lanIp}:${args.port} ws://127.0.0.1:${args.port} ws://localhost:${args.port}; `
    + `img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  const controllerCsp = cspFor(controllerHash);
  const qrCsp = cspFor(qrHash);
  const qrSvg = qr.svg(joinUrl, { margin: 4, scale: 6 });

  function send(res, status, type, body, extra = {}) {
    res.writeHead(status, {
      'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...extra,
    });
    res.end(body);
  }

  function trustedRequest(req) {
    const remote = normalizeIp(req.socket.remoteAddress);
    if (!isPrivateIp(remote)) return false;
    const host = String(req.headers.host || '');
    const close = host.indexOf(']');
    const hostname = close >= 0 ? host.slice(0, close + 1) : host.split(':')[0];
    const port = close >= 0 ? host.slice(close + 1).replace(/^:/, '') : (host.split(':')[1] || '');
    if (!allowedHosts.has(hostname)) return false;
    return !port || port === String(args.port);
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) { reject(new RangeError('body too large')); req.destroy(); return; }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  function status() {
    return {
      ok: true, endpoint: `ws://${endpoint.host}:${endpoint.port}${endpoint.path}`,
      lanIp, port: args.port, upstream: state.upstreamReady ? 'connected' : 'reconnecting',
      clients: state.clients.size, held: [...state.held], inputEvents: state.inputEvents,
      forwarded: state.forwarded, expiresAt, guestConnected: state.clients.size > 0,
    };
  }

  async function onRequest(req, res) {
    if (!trustedRequest(req)) return send(res, 403, 'text/plain', Buffer.from('forbidden'));
    const url = new URL(req.url, `http://${req.headers.host || lanIp}`);
    const pathname = url.pathname;
    if (pathname === '/health') return send(res, 200, 'application/json', Buffer.from(JSON.stringify(status())));
    if (req.method !== 'GET' && req.method !== 'POST') {
      return send(res, 405, 'text/plain', Buffer.from('method not allowed'), { Allow: 'GET, POST' });
    }
    if (pathname === '/') return send(res, 200, 'text/html; charset=utf-8', controllerPage(controllerCsp), { 'Content-Security-Policy': controllerCsp });
    if (pathname === '/qr') return send(res, 200, 'text/html; charset=utf-8', qrPage(joinUrl, qrSvg, qrCsp), { 'Content-Security-Policy': qrCsp });
    if (pathname === '/qr.svg') return send(res, 200, 'image/svg+xml', Buffer.from(qrSvg));
    if (pathname === '/join' && req.method === 'POST') {
      const remote = normalizeIp(req.socket.remoteAddress);
      const attempts = state.joinAttempts.get(remote) || { count: 0, resetAt: Date.now() + JOIN_WINDOW_MS };
      if (Date.now() > attempts.resetAt) { attempts.count = 0; attempts.resetAt = Date.now() + JOIN_WINDOW_MS; }
      if (attempts.count >= JOIN_LIMIT) return send(res, 429, 'application/json', Buffer.from('{"error":"too many attempts"}'));
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) {
        attempts.count++;
        state.joinAttempts.set(remote, attempts);
        return send(res, 403, 'application/json', Buffer.from('{"error":"bad origin"}'));
      }
      let offered = '';
      const authorization = String(req.headers.authorization || '');
      if (authorization.startsWith('Bearer ')) offered = authorization.slice(7).trim();
      else {
        try { offered = JSON.parse(await readBody(req)).token || ''; } catch { offered = ''; }
      }
      const valid = typeof offered === 'string' && offered.length === token.length
        && crypto.timingSafeEqual(Buffer.from(offered), Buffer.from(token));
      if (!valid || Date.now() > expiresAt) {
        attempts.count++;
        state.joinAttempts.set(remote, attempts);
        return send(res, valid ? 410 : 401, 'application/json', Buffer.from(valid ? '{"error":"invite expired"}' : '{"error":"invalid invite"}'));
      }
      if (state.session && Date.now() < state.session.expiresAt) {
        return send(res, 409, 'application/json', Buffer.from('{"error":"a controller is already connected"}'));
      }
      state.session = { id: crypto.randomBytes(18).toString('base64url'), expiresAt: Date.now() + args.ttlMs };
      log('invite redeemed; one guest slot reserved');
      return send(res, 200, 'application/json', Buffer.from(JSON.stringify({ ok: true, session: state.session.id, expiresAt: state.session.expiresAt })));
    }
    return send(res, 404, 'text/plain', Buffer.from('not found'));
  }

  const server = http.createServer((req, res) => {
    onRequest(req, res).catch((error) => {
      log(`request error: ${error.message}`);
      if (!res.headersSent) send(res, 500, 'text/plain', Buffer.from('request failed'));
      else res.destroy();
    });
  });

  function rejectUpgrade(socket, statusCode) {
    socket.end(`HTTP/1.1 ${statusCode}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }

  function disconnectClient(client) {
    if (!state.clients.delete(client)) return;
    applyInputs(); // releases every button this guest held, exactly once
    log('guest controller disconnected; buttons released');
  }

  function onUpgrade(req, socket) {
    if (!trustedRequest(req)) return rejectUpgrade(socket, '403 Forbidden');
    const url = new URL(req.url, `http://${req.headers.host || lanIp}`);
    if (url.pathname !== '/stream') return rejectUpgrade(socket, '404 Not Found');
    const key = String(req.headers['sec-websocket-key'] || '');
    const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map((item) => item.trim());
    if (req.method !== 'GET' || String(req.headers.upgrade).toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13'
      || Buffer.from(key, 'base64').length !== 16 || !protocols.includes(SUBPROTOCOL)) return rejectUpgrade(socket, '400 Bad Request');
    const sessionId = url.searchParams.get('session');
    if (!state.session || sessionId !== state.session.id || Date.now() > state.session.expiresAt) return rejectUpgrade(socket, '403 Forbidden');
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}`) return rejectUpgrade(socket, '403 Forbidden');
    // A refresh can open its new socket before the previous one finishes closing.
    for (const previous of state.clients) {
      disconnectClient(previous);
      previous.socket.destroy();
    }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`, `Sec-WebSocket-Protocol: ${SUBPROTOCOL}`, '', ''].join('\r\n'));
    socket.setNoDelay(true);
    const client = { socket, buf: Buffer.alloc(0), pressed: new Set() };
    state.clients.add(client);
    log('guest controller connected');
    socket.on('error', () => socket.destroy());
    socket.on('data', (chunk) => onClientData(client, chunk));
    socket.on('close', () => disconnectClient(client));
  }

  function serverFrame(text) {
    const payload = Buffer.from(text, 'utf8');
    if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
    const head = Buffer.alloc(4);
    head[0] = 0x81; head[1] = 126; head.writeUInt16BE(payload.length, 2);
    return Buffer.concat([head, payload]);
  }

  function sendClient(client, text) {
    if (client.socket.destroyed || !client.socket.writable) return;
    client.socket.write(serverFrame(text));
  }

  function onClientData(client, chunk) {
    if (!state.clients.has(client)) return;
    client.buf = client.buf.length ? Buffer.concat([client.buf, chunk]) : chunk;
    if (client.buf.length > MAX_UPSTREAM_BUFFER) return client.socket.destroy();
    for (;;) {
      const b = client.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0;
      const opcode = b[0] & 0x0f;
      if ((b[1] & 0x80) === 0 || (b[0] & 0x70)) return client.socket.destroy();
      let length = b[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (b.length < 4) return;
        length = b.readUInt16BE(2); offset = 4;
      } else if (length === 127 || length > MAX_WS_MESSAGE) return client.socket.destroy();
      if (b.length < offset + 4 + length) return;
      const mask = b.subarray(offset, offset + 4);
      const payload = Buffer.alloc(length);
      for (let i = 0; i < length; i++) payload[i] = b[offset + 4 + i] ^ mask[i & 3];
      client.buf = b.subarray(offset + 4 + length);
      if (!fin || opcode === 0x0) return client.socket.destroy();
      if (opcode === 0x8) return client.socket.destroy();
      if (opcode === 0x9) continue;
      if (opcode === 0xa) continue;
      if (opcode !== 0x1) return client.socket.destroy();
      const message = parseInputMessage(payload.toString('utf8'));
      if (!message) return client.socket.destroy();
      if (message.t === 'down') client.pressed.add(message.b);
      else client.pressed.delete(message.b);
      applyInputs();
      sendClient(client, JSON.stringify({ t: 'ack', b: message.b, pressed: [...client.pressed] }));
    }
  }

  server.on('upgrade', onUpgrade);
  server.on('clientError', (_error, socket) => socket.destroy());

  let shuttingDown = false;
  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    clearTimeout(reconnectTimer);
    releaseHeld();
    for (const client of [...state.clients]) client.socket.destroy();
    server.close();
    upstream?.destroy();
    if (args.sessionFile) {
      try { fs.unlinkSync(args.sessionFile); } catch { /* already gone */ }
    }
    setTimeout(() => process.exit(0), 300).unref();
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  connectUpstream();
  server.listen(args.port, args.host, () => {
    if (args.sessionFile) {
      const info = {
        port: args.port, endpoint: endpoint.url.href, lanIp, joinUrl, qrUrl,
        healthUrl: `${base}/health`, createdAt, expiresAt, pid: process.pid,
        buttons: BUTTONS,
      };
      fs.mkdirSync(path.dirname(path.resolve(args.sessionFile)), { recursive: true });
      fs.writeFileSync(args.sessionFile, JSON.stringify(info, null, 2) + '\n', { mode: 0o600 });
    }
    log(`listening on ${args.host}:${args.port} (LAN ${lanIp}), invite expires ${new Date(expiresAt).toISOString()}`);
    log(`QR page: ${base}/qr  [invite token kept out of logs]`);
  });
}

if (require.main === module) {
  try { main(); } catch (error) {
    process.stderr.write(`virtual-controller: ${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { parseArgs, normalizeIp, isPrivateIp, endpointFor, maskedFrame, parseUpstreamFrames, SUBPROTOCOL };
