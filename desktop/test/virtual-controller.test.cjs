// Regression tests for the LAN phone controller: input mapping, invite/QR
// encoding, LAN-only guards and a real HTTP/WebSocket round trip through the
// service into a fake container stream.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const SERVICE = path.join(ROOT, 'virtual-controller', 'service.cjs');
const map = require('../virtual-controller/input-map.cjs');
const qr = require('../virtual-controller/qr.cjs');
const serviceHelpers = require('../virtual-controller/service.cjs');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function httpRequest(port, route, { method = 'GET', headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: route, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    request.on('error', reject);
    if (body) request.write(body);
    request.end();
  });
}

function fakeUpstream() {
  const messages = [];
  const server = net.createServer((socket) => {
    let buffer = Buffer.alloc(0);
    let handshake = false;
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshake) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        const key = /sec-websocket-key: (.+)/i.exec(buffer.subarray(0, end).toString('latin1'))?.[1] || '';
        const accept = crypto.createHash('sha1').update(key.trim() + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
        socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: gamecomposer.v1\r\n\r\n`);
        handshake = true;
        buffer = buffer.subarray(end + 4);
      }
      const parsed = serviceHelpers.parseUpstreamFrames(buffer);
      buffer = parsed.rest;
      for (const frame of parsed.frames) if (frame.opcode === 0x1) messages.push(JSON.parse(frame.payload.toString('utf8')));
    });
  });
  return { server, messages };
}

function phoneSocket(port, session) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const key = crypto.randomBytes(16).toString('base64');
    let buffer = Buffer.alloc(0);
    let connected = false;
    const received = [];
    socket.on('connect', () => socket.write([
      `GET /stream?session=${encodeURIComponent(session)} HTTP/1.1`,
      `Host: 127.0.0.1:${port}`, `Origin: http://127.0.0.1:${port}`,
      'Upgrade: websocket', 'Connection: Upgrade',
      `Sec-WebSocket-Key: ${key}`, 'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Protocol: gamecomposer.v1', '', '',
    ].join('\r\n')));
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!connected) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        if (!/^HTTP\/1\.1 101 /.test(buffer.toString('latin1'))) return reject(new Error(buffer.toString('latin1').slice(0, 80)));
        connected = true;
        buffer = buffer.subarray(end + 4);
        resolve({ socket, received, send: (message) => socket.write(serviceHelpers.maskedFrame(JSON.stringify(message))) });
      }
      const parsed = serviceHelpers.parseUpstreamFrames(buffer);
      buffer = parsed.rest;
      for (const frame of parsed.frames) if (frame.opcode === 0x1) received.push(JSON.parse(frame.payload.toString('utf8')));
    });
    socket.on('error', reject);
  });
}

test('phone buttons map to the canonical NES wire names used by emulator-host', () => {
  assert.deepEqual(map.BUTTONS, ['A', 'B', 'SELECT', 'START', 'UP', 'DOWN', 'LEFT', 'RIGHT']);
  assert.equal(map.normalizeButton('dpad-right'), 'RIGHT');
  assert.equal(map.normalizeButton(' A '), 'A');
  assert.equal(map.normalizeButton('save'), null);
  assert.deepEqual(map.inputMessage('down', 'start'), { t: 'down', b: 'START' });
  assert.equal(map.inputMessage('hold', 'A'), null);
});

test('only down/up with a known button cross the bridge', () => {
  assert.deepEqual(map.parseInputMessage('{"t":"down","b":"A"}'), { t: 'down', b: 'A' });
  assert.deepEqual(map.parseInputMessage('{"t":"up","b":"SELECT"}'), { t: 'up', b: 'SELECT' });
  for (const bad of ['{"t":"save"}', '{"t":"down","b":"X"}', '{"t":"down","b":1}', 'null', '[]', 'x', '{"t":"down","b":"A","evil":1}'.repeat(40)]) {
    assert.equal(map.parseInputMessage(bad), null, bad);
  }
  assert.deepEqual(map.JSNES_CONSTANTS, { A: 1, B: 2, SELECT: 4, START: 8, UP: 16, DOWN: 32, LEFT: 64, RIGHT: 128 });
});

test('QR invite is byte-mode level M and decodes back to the exact URL', () => {
  const url = 'http://192.168.1.117:4571/#abcdefghijklmnopqrstuvwx';
  const encoded = qr.encode(url);
  assert.equal(encoded.payload, url);
  assert.equal(encoded.version, 4);
  assert.equal(encoded.size, 33);
  assert.ok(qr.svg(url).startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  const expected = serviceHelpers.isPrivateIp('192.168.1.117');
  assert.equal(expected, true);
  // Round-trip the matrix through the same public shape a scanner reads.
  const { _debug: debug } = qr;
  const bytes = debug.codewords(debug.encodePayload(url), encoded.version);
  const grid = debug.createGrid(encoded.version);
  debug.placeData(grid, bytes);
  for (let i = 0; i < grid.modules.length; i++) {
    const row = Math.floor(i / grid.size);
    const col = i % grid.size;
    let value = encoded.modules[i];
    if (!grid.reserved[i] && debug.maskBit(encoded.mask, row, col)) value ^= 1;
    if (!grid.reserved[i]) assert.equal(value, grid.modules[i], `module ${row},${col}`);
  }
});

test('LAN guards reject public endpoints and addresses', () => {
  for (const ip of ['127.0.0.1', '192.168.1.117', '10.0.0.4', '172.16.5.9', '::ffff:192.168.1.20', 'fd00::1']) {
    assert.equal(serviceHelpers.isPrivateIp(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '52.94.236.248', '2001:4860:4860::8888']) {
    assert.equal(serviceHelpers.isPrivateIp(ip), false, ip);
  }
  assert.equal(serviceHelpers.endpointFor('http://127.0.0.1:54321/').port, 54321);
  assert.throws(() => serviceHelpers.endpointFor('https://127.0.0.1:54321/'), /loopback/);
  assert.throws(() => serviceHelpers.endpointFor('http://example.com:54321/'), /loopback/);
  assert.throws(() => serviceHelpers.endpointFor('http://127.0.0.1/'), /mapped host port/);
});

test('WebSocket frames round-trip between masked clients and unmasked servers', () => {
  const frame = serviceHelpers.maskedFrame('{"t":"down","b":"A"}');
  const parsed = serviceHelpers.parseUpstreamFrames(frame);
  assert.equal(parsed.rest.length, 0);
  assert.equal(parsed.frames.length, 1);
  assert.equal(parsed.frames[0].opcode, 0x1);
  assert.deepEqual(JSON.parse(parsed.frames[0].payload.toString('utf8')), { t: 'down', b: 'A' });
});

test('real LAN service: invite, controller page, QR, input forwarding and release on disconnect', { timeout: 20_000 }, async () => {
  const upstream = fakeUpstream();
  await new Promise((resolve) => upstream.server.listen(0, '127.0.0.1', resolve));
  const upstreamPort = upstream.server.address().port;
  const port = await freePort();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-controller-test-'));
  const sessionFile = path.join(directory, 'session.json');
  const logFile = path.join(directory, 'service.log');
  const fd = fs.openSync(logFile, 'w');
  const child = spawn(process.execPath, [SERVICE, '--endpoint', `http://127.0.0.1:${upstreamPort}/`,
    '--port', String(port), '--session-file', sessionFile, '--ttl', '120'],
  { cwd: ROOT, stdio: ['ignore', fd, fd] });
  fs.closeSync(fd);
  const stop = async () => {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    upstream.server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  };
  try {
    let session = null;
    for (let i = 0; i < 100 && !session; i++) {
      try { session = JSON.parse(fs.readFileSync(sessionFile, 'utf8')); } catch { await sleep(50); }
    }
    assert.ok(session, `service never wrote its session file; log: ${fs.readFileSync(logFile, 'utf8')}`);
    assert.equal(session.port, port);
    assert.match(session.joinUrl, /^http:\/\/(\d+\.){3}\d+:\d+\/#[\w-]+$/);

    const page = await httpRequest(port, '/');
    assert.equal(page.status, 200);
    assert.match(page.body, /data-button="START"/);
    assert.match(page.headers['content-security-policy'], /script-src 'sha256-/);
    const qrPage = await httpRequest(port, '/qr');
    assert.equal(qrPage.status, 200);
    assert.match(qrPage.body, /<svg /);
    assert.match(qrPage.body, /#[\w-]+/);
    const svg = await httpRequest(port, '/qr.svg');
    assert.equal(svg.status, 200);
    assert.match(svg.body, /^<svg /);
    const health = await httpRequest(port, '/health');
    assert.equal(JSON.parse(health.body).upstream, 'connected');

    const token = session.joinUrl.split('#')[1];
    assert.equal((await httpRequest(port, '/join', { method: 'POST', headers: { Authorization: 'Bearer wrong' } })).status, 401);
    const joined = await httpRequest(port, '/join', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    assert.equal(joined.status, 200);
    const { session: guestSession } = JSON.parse(joined.body);
    assert.ok(guestSession);
    assert.equal((await httpRequest(port, '/join', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status, 409);
    assert.equal((await httpRequest(port, '/join', { method: 'POST', headers: { Host: 'evil.example', Authorization: `Bearer ${token}` } })).status, 403);

    const guest = await phoneSocket(port, guestSession);
    guest.send({ t: 'down', b: 'A' });
    guest.send({ t: 'down', b: 'UP' });
    guest.send({ t: 'up', b: 'A' });
    for (let i = 0; i < 100 && upstream.messages.length < 3; i++) await sleep(20);
    assert.deepEqual(upstream.messages, [
      { t: 'down', b: 'A' }, { t: 'down', b: 'UP' }, { t: 'up', b: 'A' },
    ]);
    assert.ok(guest.received.some((message) => message.t === 'ack' && message.b === 'A'));

    guest.socket.write(serviceHelpers.maskedFrame('', 0x8)); // browser-style close frame
    await sleep(50);
    guest.socket.destroy();
    for (let i = 0; i < 200 && upstream.messages.length < 4; i++) await sleep(25);
    assert.deepEqual(upstream.messages.at(-1), { t: 'up', b: 'UP' }, 'stuck buttons are released on disconnect');
    const after = JSON.parse((await httpRequest(port, '/health')).body);
    assert.deepEqual(after.held, []);
    assert.equal(after.guestConnected, false);
    assert.equal((await httpRequest(port, '/join', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status, 409);

    const resumed = await phoneSocket(port, guestSession);
    resumed.send({ t: 'down', b: 'B' });
    for (let i = 0; i < 100 && upstream.messages.length < 5; i++) await sleep(20);
    assert.deepEqual(upstream.messages[4], { t: 'down', b: 'B' });
    const replacement = await phoneSocket(port, guestSession);
    replacement.send({ t: 'down', b: 'START' });
    replacement.send({ t: 'up', b: 'START' });
    for (let i = 0; i < 100 && upstream.messages.length < 8; i++) await sleep(20);
    assert.deepEqual(upstream.messages.slice(5), [
      { t: 'up', b: 'B' }, { t: 'down', b: 'START' }, { t: 'up', b: 'START' },
    ], 'replacement releases the old socket before forwarding new input');
    resumed.socket.destroy();
    replacement.socket.destroy();
  } finally {
    await stop();
  }
});
