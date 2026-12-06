'use strict';
// Remote phone pad: token, expiry, single-guest rule, mapping, the pad
// server's Host/Origin/endpoint gates, tunnel lifecycle and the manager.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const { createPadSession, sanitizeDevice } = require('../virtual-controller/pad-session.cjs');
const { PROFILES, profileFor, parsePadMessage, injectionScript, ALL_BUTTONS } = require('../virtual-controller/pad-input.cjs');
const { createPadServer, SUBPROTOCOL, READY_PATH } = require('../virtual-controller/pad-server.cjs');
const { createQuickTunnel, parseTunnelHost, reapStaleTunnel, findCloudflared } = require('../virtual-controller/tunnel.cjs');
const ws = require('../virtual-controller/ws-lite.cjs');
const { createRemotePad, tunnelAllowed } = require('../src/remote-pad.cjs');
const { registerPhonePad, sameGame } = require('../src/phone-pad-ipc.cjs');

const HOST = 'brave-otter-lamp-sky.trycloudflare.com';
const ORIGIN = `https://${HOST}`;

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

// ---------------------------------------------------------------- session
test('invite token is 24 random bytes in base64url and redeems exactly once', () => {
  const c = clock();
  const s = createPadSession({ now: c.now });
  assert.match(s.token, /^[A-Za-z0-9_-]{32}$/);
  const first = s.redeem(s.token, 'iPhone · Safari');
  assert.equal(first.ok, true);
  assert.match(first.sessionId, /^[A-Za-z0-9_-]{24}$/);
  assert.notEqual(first.sessionId, s.token);
  assert.equal(s.device, 'iPhone · Safari');
  const second = s.redeem(s.token, 'Android');
  assert.deepEqual([second.ok, second.status], [false, 409], 'single guest: a second join is refused');
});

test('two sessions never share a token', () => {
  const tokens = new Set(Array.from({ length: 50 }, () => createPadSession().token));
  assert.equal(tokens.size, 50);
});

test('wrong tokens are refused and burn the invite after the failure budget', () => {
  const s = createPadSession({ maxFailures: 3 });
  assert.equal(s.redeem('nope', 'x').status, 401);
  assert.equal(s.redeem('x'.repeat(32), 'x').status, 401);
  assert.equal(s.state, 'waiting');
  assert.equal(s.redeem('', 'x').status, 401);
  assert.equal(s.state, 'closed');
  assert.equal(s.closeReason, 'too-many-attempts');
  assert.equal(s.redeem(s.token, 'x').status, 410, 'even the right token is dead now');
});

test('the invite expires 10 minutes after creation when nobody joins', () => {
  const c = clock();
  const s = createPadSession({ now: c.now });
  assert.equal(s.expiresAt - c.now(), 10 * 60 * 1000);
  c.advance(10 * 60 * 1000 - 1);
  assert.equal(s.tick(), null);
  c.advance(2);
  assert.equal(s.tick(), 'invite-expired');
  assert.equal(s.redeem(s.token).status, 410);
});

test('a joined guest does not expire with the invite, but idle and absence end it', () => {
  const c = clock();
  const s = createPadSession({ now: c.now, idleMs: 60_000, reconnectGraceMs: 5_000 });
  const { sessionId } = s.redeem(s.token, 'p');
  assert.equal(s.authorizeSocket(sessionId).ok, true);
  assert.equal(s.authorizeSocket('wrong').ok, false);
  s.attach();
  c.advance(11 * 60 * 1000); s.touch();
  assert.equal(s.tick(), null, 'past the invite TTL while playing is fine');
  c.advance(61_000);
  assert.equal(s.tick(), 'idle');

  const d = clock();
  const g = createPadSession({ now: d.now, reconnectGraceMs: 5_000 });
  const joined = g.redeem(g.token);
  g.attach(); g.detach();
  d.advance(4_000);
  assert.equal(g.tick(), null, 'inside the reconnect window');
  assert.equal(g.authorizeSocket(joined.sessionId).ok, true, 'the same phone may come back');
  d.advance(1_500);
  assert.equal(g.tick(), 'guest-left');
});

test('device names are short plain text', () => {
  assert.equal(sanitizeDevice('<img src=x onerror=alert(1)>iPhone'), 'img srcx onerroralert(1)iPhone');
  assert.equal(sanitizeDevice(''), 'Phone');
  assert.ok(sanitizeDevice('x'.repeat(200)).length <= 48);
});

// ---------------------------------------------------------------- mapping
test('profiles: NES has 8 buttons, SNES adds X/Y/L/R, unknown falls back to NES', () => {
  assert.deepEqual([...PROFILES.nes.buttons].sort(), ['A', 'B', 'DOWN', 'LEFT', 'RIGHT', 'SELECT', 'START', 'UP']);
  for (const b of ['X', 'Y', 'L', 'R']) assert.ok(PROFILES.snes.buttons.includes(b));
  assert.equal(profileFor('SNES').id, 'snes');
  assert.equal(profileFor('weird').id, 'nes');
});

test('logical names match the player shell BUTTON_NAMES and every EJS code', () => {
  const shell = fs.readFileSync(path.join(__dirname, '..', '..', 'templates', '_shared', 'player-shell', 'shell.js'), 'utf8');
  const names = JSON.parse(/var BUTTON_NAMES = (\[[^\]]+\])/.exec(shell)[1].replace(/'/g, '"'));
  assert.deepEqual([...names].sort(), [...ALL_BUTTONS].sort());
  const ejs = /var EJS_CODES = \{([\s\S]*?)\};/.exec(shell)[1];
  for (const b of ALL_BUTTONS) assert.match(ejs, new RegExp(`\\b${b}:`), `EJS mapping has ${b}`);
});

test('only button edges for the active profile, pings and release are accepted', () => {
  assert.deepEqual(parsePadMessage('{"t":"down","b":"A","n":3}'), { t: 'down', b: 'A', n: 3 });
  assert.equal(parsePadMessage('{"t":"down","b":"X"}', PROFILES.nes), null, 'X is not an NES button');
  assert.deepEqual(parsePadMessage('{"t":"down","b":"X"}', PROFILES.snes), { t: 'down', b: 'X', n: null });
  assert.deepEqual(parsePadMessage('{"t":"ping","id":7}'), { t: 'ping', id: 7 });
  for (const bad of ['{"t":"save","slot":1}', '{"t":"load"}', '{"t":"down","b":"a"}', '[]', 'nope', '{"t":"ping","id":-1}', 'x'.repeat(300)]) {
    assert.equal(parsePadMessage(bad, PROFILES.snes), null, bad.slice(0, 30));
  }
});

function playerSandbox({ startText = 'Pause', remote = false } = {}) {
  const calls = [];
  const start = { disabled: false, textContent: startText, clicks: 0, click() { this.clicks++; } };
  const shell = { t: (k) => (k === 'play' ? 'Play' : k), adapter: { press: (b, d) => calls.push(['adapter', b, d]) } };
  if (remote) shell.remotePress = (b, d) => calls.push(['remote', b, d]);
  const context = { window: { KittyPlayerShell: shell }, document: { getElementById: (id) => (id === 'start' ? start : null) } };
  return { calls, start, run: (code) => vm.runInNewContext(code, context) };
}

test('injection reaches the overlay adapter.press with the same logical name', () => {
  const p = playerSandbox();
  assert.equal(p.run(injectionScript('A', true)), 'adapter');
  assert.equal(p.run(injectionScript('LEFT', false)), 'adapter');
  assert.deepEqual(p.calls, [['adapter', 'A', true], ['adapter', 'LEFT', false]]);
  const r = playerSandbox({ remote: true });
  assert.equal(r.run(injectionScript('R', true)), 'remote');
  assert.throws(() => injectionScript('A"); alert(1); ("', true), RangeError);
});

test('START on a game that has not started presses Play instead', () => {
  const p = playerSandbox({ startText: 'Play' });
  assert.equal(p.run(injectionScript('START', true)), 'play');
  assert.equal(p.start.clicks, 1);
  assert.deepEqual(p.calls, []);
  const running = playerSandbox({ startText: 'Pause' });
  assert.equal(running.run(injectionScript('START', true)), 'adapter');
});

// ---------------------------------------------------------------- server
function request(port, { method = 'GET', path: p = '/', host = HOST, origin, body, type = 'application/json' } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { Host: host };
    if (origin) headers.Origin = origin;
    if (body !== undefined) { headers['Content-Type'] = type; headers['Content-Length'] = Buffer.byteLength(body); }
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function maskedText(text) {
  const payload = Buffer.from(text);
  const mask = crypto.randomBytes(4);
  const out = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) out[i] = payload[i] ^ mask[i & 3];
  return Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, out]);
}

function wsConnect(port, { session, host = HOST, origin = ORIGIN, protocol = SUBPROTOCOL } = {}) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    // Browsers set TCP_NODELAY on WebSockets. Without it, Linux holds all but
    // the first short frame until a delayed ACK arrives (~40ms), so a burst of
    // presses lands after the test's tick() and only the first edge is seen.
    socket.setNoDelay(true);
    let buf = Buffer.alloc(0);
    const messages = [];
    let opened = false;
    socket.on('connect', () => {
      socket.write([`GET /ws?s=${encodeURIComponent(session)} HTTP/1.1`, `Host: ${host}`, `Origin: ${origin}`,
        'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}`,
        'Sec-WebSocket-Version: 13', `Sec-WebSocket-Protocol: ${protocol}`, '', ''].join('\r\n'));
    });
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!opened) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buf.subarray(0, end).toString();
        buf = buf.subarray(end + 4);
        if (!/^HTTP\/1\.1 101/.test(head)) { resolve({ ok: false, status: head.split('\r\n')[0], socket }); socket.destroy(); return; }
        opened = true;
        resolve(client);
      }
      while (buf.length >= 2) {
        const len = buf[1] & 0x7f;
        if (buf.length < 2 + len) break;
        if ((buf[0] & 0x0f) === 0x1) messages.push(JSON.parse(buf.subarray(2, 2 + len).toString()));
        buf = buf.subarray(2 + len);
      }
    });
    const client = {
      ok: true, socket, messages,
      send: (obj) => socket.write(maskedText(typeof obj === 'string' ? obj : JSON.stringify(obj))),
      closed: new Promise((r) => socket.on('close', r)),
    };
  });
}

async function tunnelServer(t, opts = {}) {
  const events = [];
  const session = createPadSession(opts.session || {});
  const server = createPadServer({ session, profile: opts.profile || PROFILES.nes, mode: 'tunnel', onEvent: (e) => events.push(e) });
  const port = await server.listen();
  server.setPublicHost(HOST);
  t.after(() => server.close());
  return { session, server, port, events };
}
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

test('phone page consumes zoom gestures while leaving single taps alone', async (t) => {
  const { port } = await tunnelServer(t);
  const doc = Object.assign(new EventTarget(), {
    body: { dataset: {} },
    getElementById: () => new EventTarget(),
  });
  const asset = await request(port, { path: '/pad.js' });
  assert.equal(asset.status, 200);
  vm.runInNewContext(asset.text, {
    document: doc, window: new EventTarget(), location: { hash: '' },
    sessionStorage: { getItem: () => null, removeItem() {} }, URLSearchParams, clearInterval, clearTimeout,
  });
  function allowed(type, fields = {}) {
    const event = new Event(type, { cancelable: true });
    for (const [name, value] of Object.entries(fields)) Object.defineProperty(event, name, { value });
    return doc.dispatchEvent(event);
  }
  function tap(timeStamp, x) {
    return allowed('touchend', { timeStamp, touches: [], changedTouches: [{ clientX: x, clientY: 20 }] });
  }
  assert.equal(tap(100, 30), true, 'first tap still produces its normal action');
  assert.equal(tap(220, 31), false, 'second nearby tap cannot trigger page zoom');
  assert.equal(tap(320, 100), true, 'a rapid tap elsewhere still works normally');
  assert.equal(tap(900, 100), true, 'a later tap at the same point works normally');
  for (const type of ['touchstart', 'touchmove']) {
    assert.equal(allowed(type, { touches: [{}] }), true);
    assert.equal(allowed(type, { touches: [{}, {}] }), false);
  }
  assert.equal(allowed('gesturestart'), false);
  assert.equal(allowed('gesturechange'), false);
});

test('tunnel server listens on loopback only and serves just the pad files', async (t) => {
  const { server, port } = await tunnelServer(t);
  assert.equal(server.origin, ORIGIN);
  const page = await request(port);
  assert.equal(page.status, 200);
  assert.match(page.headers['content-security-policy'], /default-src 'none'/);
  assert.match(page.headers['content-security-policy'], /connect-src 'self' wss:\/\/brave-otter/);
  assert.equal(page.headers['referrer-policy'], 'no-referrer');
  for (const p of ['/pad.js', '/pad.css', '/manifest.webmanifest', '/icon.svg']) assert.equal((await request(port, { path: p })).status, 200, p);
  for (const p of ['/qr', '/rom.nes', '/player.html', '/stream', '/health', '/../package.json', '/frame.jpg']) {
    assert.equal((await request(port, { path: p })).status, 404, `${p} is not exposed`);
  }
  const ready = await request(port, { path: READY_PATH });
  assert.deepEqual([ready.status, ready.headers['x-kitty-pad']], [204, '1']);
  // Not reachable on a LAN address: bound to 127.0.0.1.
  const lan = Object.values(require('node:os').networkInterfaces()).flat().find((i) => i && !i.internal && i.family === 'IPv4');
  if (lan) {
    await assert.rejects(new Promise((resolve, reject) => {
      const s = net.connect(port, lan.address); s.on('connect', () => { s.destroy(); resolve(); }); s.on('error', reject);
    }));
  }
});

test('wrong Host is refused, and before the tunnel host is known everything is refused', async (t) => {
  const session = createPadSession();
  const server = createPadServer({ session, profile: PROFILES.nes, mode: 'tunnel' });
  const port = await server.listen();
  t.after(() => server.close());
  assert.equal((await request(port)).status, 403, 'no public host yet');
  server.setPublicHost(HOST);
  assert.equal((await request(port, { host: 'evil.example' })).status, 403);
  assert.equal((await request(port, { host: `127.0.0.1:${port}` })).status, 403);
  assert.equal((await request(port)).status, 200);
});

test('join needs the right Origin, JSON and token; the slot is single-use', async (t) => {
  const { session, port, events } = await tunnelServer(t);
  const body = JSON.stringify({ token: session.token, device: 'Pixel · Chrome' });
  assert.equal((await request(port, { method: 'POST', path: '/join', body, origin: 'https://evil.example' })).status, 403);
  assert.equal((await request(port, { method: 'POST', path: '/join', body })).status, 403, 'missing Origin');
  assert.equal((await request(port, { method: 'POST', path: '/join', body, origin: ORIGIN, type: 'text/plain' })).status, 415);
  assert.equal((await request(port, { method: 'GET', path: '/join', origin: ORIGIN })).status, 405);
  assert.equal((await request(port, { method: 'POST', path: '/join', origin: ORIGIN, body: JSON.stringify({ token: 'nope' }) })).status, 401);
  const ok = await request(port, { method: 'POST', path: '/join', body, origin: ORIGIN });
  assert.equal(ok.status, 200);
  const data = JSON.parse(ok.text);
  assert.equal(data.profile, 'nes');
  assert.equal(data.protocol, SUBPROTOCOL);
  assert.deepEqual(events.at(-1), { type: 'joined', device: 'Pixel · Chrome' });
  assert.equal((await request(port, { method: 'POST', path: '/join', body, origin: ORIGIN })).status, 409);
});

async function joined(t, opts) {
  const ctx = await tunnelServer(t, opts);
  const res = await request(ctx.port, { method: 'POST', path: '/join', origin: ORIGIN, body: JSON.stringify({ token: ctx.session.token, device: 'iPhone · Safari' }) });
  return { ...ctx, sessionId: JSON.parse(res.text).session };
}

test('websocket: gated by session, Origin and subprotocol; edges become input events', async (t) => {
  const { port, sessionId, events } = await joined(t);
  assert.equal((await wsConnect(port, { session: 'wrong' })).ok, false);
  assert.equal((await wsConnect(port, { session: sessionId, origin: 'https://evil.example' })).ok, false);
  assert.equal((await wsConnect(port, { session: sessionId, protocol: 'gamecomposer.v1' })).ok, false);
  const phone = await wsConnect(port, { session: sessionId });
  assert.equal(phone.ok, true);
  await tick();
  assert.equal(phone.messages[0].t, 'welcome');
  phone.send({ t: 'down', b: 'A', n: 1 });
  phone.send({ t: 'down', b: 'A', n: 2 }); // duplicate edge, ignored
  phone.send({ t: 'down', b: 'RIGHT', n: 3 });
  phone.send({ t: 'up', b: 'A', n: 4 });
  phone.send({ t: 'ping', id: 9 });
  await tick();
  const inputs = events.filter((e) => e.type === 'input').map((e) => [e.b, e.down]);
  assert.deepEqual(inputs, [['A', true], ['RIGHT', true], ['A', false]]);
  assert.ok(phone.messages.some((m) => m.t === 'pong' && m.id === 9));
  phone.socket.destroy();
  await tick();
  assert.deepEqual(events.filter((e) => e.type === 'input').at(-1), { type: 'input', b: 'RIGHT', down: false, at: events.at(-2).at, release: true }, 'held buttons are released on disconnect');
  assert.equal(events.at(-1).type, 'disconnected');
});

test('a forbidden message closes the socket and releases held buttons', async (t) => {
  const { port, sessionId, events } = await joined(t);
  const phone = await wsConnect(port, { session: sessionId });
  phone.send({ t: 'down', b: 'B' });
  phone.send({ t: 'save', slot: 1 });
  await phone.closed;
  await tick();
  const inputs = events.filter((e) => e.type === 'input').map((e) => [e.b, e.down]);
  assert.deepEqual(inputs, [['B', true], ['B', false]]);
});

test('the same phone can reconnect with its session; the new socket replaces the old', async (t) => {
  const { port, sessionId, events } = await joined(t);
  const first = await wsConnect(port, { session: sessionId });
  first.send({ t: 'down', b: 'UP' });
  await tick();
  const second = await wsConnect(port, { session: sessionId });
  assert.equal(second.ok, true);
  await first.closed;
  await tick();
  assert.deepEqual(events.filter((e) => e.type === 'input').map((e) => [e.b, e.down]), [['UP', true], ['UP', false]]);
  assert.equal(events.filter((e) => e.type === 'connected').at(-1).reconnect, true);
  second.socket.destroy();
});

test('flooding the socket is cut off', { timeout: 5000 }, async (t) => {
  const { port, server, sessionId } = await joined(t);
  const phone = await wsConnect(port, { session: sessionId });
  assert.equal(phone.ok, true);
  // The server destroys the socket while the client may still have queued writes.
  let socketError;
  phone.socket.on('error', (error) => { socketError = error; });
  for (let i = 0; i < 200; i++) phone.send({ t: 'ping', id: i });
  await phone.closed;
  if (socketError && socketError.code !== 'ECONNRESET') throw socketError;
  assert.equal(server.guestConnected, false);
});

test('a closed session answers 410 and kick() ends the guest socket', async (t) => {
  const { port, sessionId, server, session } = await joined(t);
  const phone = await wsConnect(port, { session: sessionId });
  assert.equal(server.kick(), true);
  await phone.closed;
  session.close('closed');
  assert.equal((await request(port)).status, 410);
});

test('lan mode needs a private address and checks the http origin', async (t) => {
  assert.throws(() => createPadServer({ session: createPadSession(), profile: PROFILES.nes, mode: 'lan', lanIp: '8.8.8.8' }), TypeError);
  const session = createPadSession();
  const server = createPadServer({ session, profile: PROFILES.nes, mode: 'lan', lanIp: '127.0.0.1' });
  const port = await server.listen();
  t.after(() => server.close());
  assert.equal(server.origin, `http://127.0.0.1:${port}`);
  assert.equal((await request(port, { host: `127.0.0.1:${port}` })).status, 200);
  const body = JSON.stringify({ token: session.token });
  assert.equal((await request(port, { method: 'POST', path: '/join', host: `127.0.0.1:${port}`, origin: `https://127.0.0.1:${port}`, body })).status, 403);
  assert.equal((await request(port, { method: 'POST', path: '/join', host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, body })).status, 200);
});

// ---------------------------------------------------------------- ws-lite
test('ws-lite rejects unmasked, fragmented and oversized client frames', () => {
  assert.throws(() => ws.createFrameReader()(Buffer.from([0x81, 0x01, 0x41])), /unmasked/);
  const frag = maskedText('hi'); frag[0] = 0x01;
  assert.throws(() => ws.createFrameReader()(frag), /fragmentation/);
  assert.throws(() => ws.createFrameReader({ maxPayload: 4 })(maskedText('too long')), /too large/);
  assert.deepEqual(ws.createFrameReader()(maskedText('ok')).map((f) => f.payload.toString()), ['ok']);
});

// ---------------------------------------------------------------- tunnel
function fakeCloudflared({ lines, exitOnKill = true } = {}) {
  const spawned = [];
  const spawnImpl = (cmd, args) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.pid = 4242; child.exitCode = null; child.killed = [];
    child.kill = (signal) => { child.killed.push(signal); if (exitOnKill) setImmediate(() => { child.exitCode = 0; child.emit('exit', 0, null); }); };
    spawned.push({ cmd, args, child });
    let i = 0;
    const timer = setInterval(() => { if (i < lines.length) child.stderr.emit('data', Buffer.from(lines[i++] + '\n')); else clearInterval(timer); }, 5);
    return child;
  };
  return { spawned, spawnImpl };
}

test('quick tunnel: parses the URL, waits for registration, DNS and an edge round trip', async () => {
  assert.equal(parseTunnelHost(`INF |  https://${HOST}  |`), HOST);
  assert.equal(parseTunnelHost('https://evil.example.com'), null);
  const order = [];
  const fake = fakeCloudflared({ lines: [`INF Your quick Tunnel has been created! Visit it at https://${HOST}`, 'INF Registered tunnel connection connIndex=0'] });
  let dnsCalls = 0;
  const tunnel = createQuickTunnel({
    port: 5555, cloudflaredPath: '/fake/cloudflared', spawnImpl: fake.spawnImpl,
    onHost: (h) => order.push(['host', h]),
    resolveImpl: async () => { order.push('dns'); return ++dnsCalls < 2 ? null : '104.16.0.1'; },
    probeImpl: async (h, ip, p, header) => { order.push(['probe', h, ip, p, header]); return true; },
  });
  const info = await tunnel.start();
  assert.equal(info.url, ORIGIN);
  assert.equal(tunnel.state, 'ready');
  const { args } = fake.spawned[0];
  assert.deepEqual(args.slice(0, 2), ['tunnel', '--no-autoupdate']);
  assert.equal(args[args.indexOf('--url') + 1], 'http://127.0.0.1:5555', 'only the loopback pad port is exposed');
  assert.ok(args.includes('--config'), 'an empty config isolates it from ~/.cloudflared');
  assert.deepEqual(order[0], ['host', HOST]);
  assert.deepEqual(order.slice(1, 3), ['dns', 'dns']);
  assert.deepEqual(order[3], ['probe', HOST, '104.16.0.1', '/__kitty_ready', 'X-Kitty-Pad']);
  await tunnel.stop();
  assert.deepEqual(fake.spawned[0].child.killed, ['SIGTERM']);
  assert.equal(tunnel.state, 'stopped');
});

test('quick tunnel: times out and kills cloudflared when it never registers', async () => {
  const fake = fakeCloudflared({ lines: [`https://${HOST}`] });
  const tunnel = createQuickTunnel({ port: 5555, cloudflaredPath: '/x', spawnImpl: fake.spawnImpl, timeoutMs: 200 });
  await assert.rejects(tunnel.start(), /did not register/);
  assert.deepEqual(fake.spawned[0].child.killed, ['SIGTERM']);
});

test('quick tunnel: escalates to SIGKILL and reports a missing binary', async () => {
  const fake = fakeCloudflared({ lines: [`https://${HOST}`, 'Registered tunnel connection'], exitOnKill: false });
  const tunnel = createQuickTunnel({ port: 5555, cloudflaredPath: '/x', spawnImpl: fake.spawnImpl, resolveImpl: async () => '1.1.1.1', probeImpl: async () => true });
  await tunnel.start();
  const child = fake.spawned[0].child;
  child.kill = (signal) => { child.killed.push(signal); if (signal === 'SIGKILL') setImmediate(() => child.emit('exit', null, 'SIGKILL')); };
  await tunnel.stop();
  assert.deepEqual(child.killed, ['SIGTERM', 'SIGKILL']);
  await assert.rejects(createQuickTunnel({ port: 1, cloudflaredPath: null }).start(), (e) => e.code === 'NO_CLOUDFLARED');
});

test('findCloudflared honours KITTY_CLOUDFLARED and PATH; reaper kills only cloudflared', () => {
  assert.equal(findCloudflared({ env: { KITTY_CLOUDFLARED: '/a/cf' }, exists: (p) => p === '/a/cf' }), '/a/cf');
  assert.equal(findCloudflared({ env: { PATH: '/p1:/p2' }, exists: (p) => p === '/p2/cloudflared', candidates: [] }), '/p2/cloudflared');
  assert.equal(findCloudflared({ env: {}, exists: () => false, candidates: [] }), null);
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-reap-'));
  const file = path.join(dir, 'pid');
  fs.writeFileSync(file, JSON.stringify({ pid: 999999 }));
  const killed = [];
  assert.equal(reapStaleTunnel(file, { kill: (p) => killed.push(p), isTunnel: () => false }), false);
  fs.writeFileSync(file, JSON.stringify({ pid: 999999 }));
  assert.equal(reapStaleTunnel(file, { kill: (p) => killed.push(p), isTunnel: () => true }), true);
  assert.deepEqual(killed, [999999]);
  assert.equal(fs.existsSync(file), false);
});

// ---------------------------------------------------------------- manager
function fakeTunnelFactory(record = {}) {
  return (opts) => {
    record.opts = opts;
    const listeners = new Set();
    let state = 'idle';
    return {
      start: async () => { opts.onHost(HOST); state = 'ready'; return { host: HOST, url: ORIGIN, timings: { readyMs: 1 } }; },
      stop: async () => { record.stopped = (record.stopped || 0) + 1; state = 'stopped'; },
      onExit: (l) => listeners.add(l),
      emitExit: () => listeners.forEach((l) => l({ unexpected: true })),
      get state() { return state; },
    };
  };
}

test('manager: off until start(); start gives a public QR + link; input reaches the sink; stop tears down', async () => {
  const record = {};
  const statuses = [];
  const pad = createRemotePad({ userDataPath: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-')), cloudflaredPath: '/x', tunnelFactory: fakeTunnelFactory(record), env: {} });
  assert.equal(pad.status().state, 'stopped');
  assert.equal(pad.active, false);
  const pressed = [];
  const snap = await pad.start({ playerUrl: 'http://127.0.0.1:7000/', platform: 'snes', sink: (b, d) => pressed.push([b, d]), onStatus: (s) => statuses.push(s) });
  assert.equal(snap.state, 'waiting');
  assert.equal(snap.public, true);
  assert.equal(snap.profile, 'snes');
  assert.match(snap.joinUrl, new RegExp(`^${ORIGIN}/#t=[A-Za-z0-9_-]{32}$`));
  assert.match(snap.qrSvg, /^<svg/);
  assert.equal(record.opts.readyPath, READY_PATH);
  // Drive it like a phone through the real pad server.
  const token = snap.joinUrl.split('#t=')[1];
  const port = record.opts.port;
  const res = await request(port, { method: 'POST', path: '/join', origin: ORIGIN, body: JSON.stringify({ token, device: 'iPhone · Safari' }) });
  const phone = await wsConnect(port, { session: JSON.parse(res.text).session });
  phone.send({ t: 'down', b: 'Y' }); phone.send({ t: 'up', b: 'Y' });
  await tick(50);
  assert.deepEqual(pressed, [['Y', true], ['Y', false]]);
  assert.equal(pad.status().state, 'connected');
  assert.equal(pad.status().device, 'iPhone · Safari');
  const final = await pad.disconnect();
  assert.equal(final.reason, 'disconnected-by-user');
  assert.equal(record.stopped, 1);
  await phone.closed;
  assert.equal(statuses.at(-1).state, 'stopped');
  await assert.rejects(request(port), /ECONNREFUSED/, 'server is closed');
});

test('manager: the invite expiry and a lost tunnel stop the session', async () => {
  const record = {};
  const c = clock(Date.now());
  const pad = createRemotePad({ userDataPath: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-')), cloudflaredPath: '/x', tunnelFactory: fakeTunnelFactory(record), env: {}, now: c.now, sessionOptions: { inviteTtlMs: 1000 } });
  const statuses = [];
  await pad.start({ playerUrl: 'http://127.0.0.1:7000/', sink: () => {}, onStatus: (s) => statuses.push(s) });
  c.advance(1500);
  await tick(1200);
  assert.equal(statuses.at(-1).state, 'stopped');
  assert.equal(statuses.at(-1).reason, 'invite-expired');
  assert.equal(pad.active, false);

  const r2 = {};
  const factory = fakeTunnelFactory(r2);
  let made;
  const pad2 = createRemotePad({ userDataPath: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-')), cloudflaredPath: '/x', env: {}, tunnelFactory: (o) => (made = factory(o)) });
  const s2 = [];
  await pad2.start({ playerUrl: 'http://127.0.0.1:7000/', sink: () => {}, onStatus: (s) => s2.push(s) });
  made.emitExit();
  await tick();
  assert.equal(s2.at(-1).reason, 'tunnel-lost');
});

test('manager: kill switch and missing cloudflared keep it on the LAN', async () => {
  assert.equal(tunnelAllowed({ KITTY_PHONE_TUNNEL: '0' }), false);
  assert.equal(tunnelAllowed({}), true);
  const off = createRemotePad({ userDataPath: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-')), cloudflaredPath: '/x', env: { KITTY_PHONE_TUNNEL: 'off' }, lanIpProvider: () => '192.168.1.20' });
  assert.equal(off.capabilities().defaultMode, 'lan');
  await assert.rejects(off.start({ playerUrl: 'http://127.0.0.1:1/', mode: 'tunnel', sink: () => {} }), /turned off/);
  const none = createRemotePad({ userDataPath: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pad-')), cloudflaredPath: null, env: {}, lanIpProvider: () => '127.0.0.1' });
  assert.deepEqual([none.capabilities().tunnel, none.capabilities().defaultMode], [false, 'lan']);
  const lan = await none.start({ playerUrl: 'http://127.0.0.1:1/', sink: () => {} });
  assert.equal(lan.mode, 'lan');
  assert.equal(lan.public, false);
  assert.match(lan.joinUrl, /^http:\/\/127\.0\.0\.1:\d+\/#t=/);
  await none.stop();
});

// ---------------------------------------------------------------- IPC glue
function fakeWindow(url) {
  const win = new EventEmitter();
  win.scripts = [];
  win.destroyed = false;
  win.isDestroyed = () => win.destroyed;
  win.webContents = Object.assign(new EventEmitter(), {
    executeJavaScript: async (code, gesture) => { win.scripts.push({ code, gesture }); return 'adapter'; },
  });
  win.url = url;
  return win;
}

test('ipc: pad:start opens the player if needed, injects presses, and game exit stops the pad', async () => {
  const handlers = new Map();
  const listeners = new Map();
  const ipcMain = { handle: (c, f) => handlers.set(c, f), on: (c, f) => listeners.set(c, f) };
  const windows = [];
  const fakePad = {
    active: false, playerUrl: null, stops: [],
    capabilities: () => ({ tunnel: true }),
    start: async (o) => { fakePad.active = true; fakePad.playerUrl = o.playerUrl; fakePad.sink = o.sink; return { state: 'waiting' }; },
    stop: async (r) => { fakePad.stops.push(r); fakePad.active = false; },
    disconnect: async () => fakePad.stop('disconnected-by-user'),
  };
  const requests = [];
  registerPhonePad({
    ipcMain, isLoopbackUrl: (u) => /^http:\/\/127\.0\.0\.1:/.test(u), remotePad: fakePad,
    openPlayerWindow: async (url) => { const w = fakeWindow(url); windows.push(w); return w; },
    requestPhonePad: (r) => requests.push(r),
  });
  await assert.rejects(handlers.get('pad:start')({}, { url: 'https://example.com' }), /running Kitty game/);
  const sender = { sent: [], send: (c, s) => sender.sent.push([c, s]), isDestroyed: () => false };
  await handlers.get('pad:start')({ sender }, { url: 'http://127.0.0.1:7000/', platform: 'nes' });
  assert.equal(windows.length, 1, 'player window opened for the phone');
  assert.match(windows[0].scripts[0].code, /kittyPlayerHost/, 'overlay button bound');
  fakePad.sink('A', true, { at: Date.now() });
  await tick();
  const injected = windows[0].scripts.at(-1);
  assert.equal(injected.code, injectionScript('A', true));
  assert.equal(injected.gesture, true, 'runs as a user gesture so EmulatorJS can start');
  // the overlay button asks Kitty for the dialog without starting anything
  listeners.get('player:phone')({ sender: windows[0].webContents });
  assert.deepEqual(requests, [{ url: 'http://127.0.0.1:7000/', platform: 'nes' }]);
  listeners.get('player:phone')({ sender: {} });
  assert.equal(requests.length, 1, 'unknown senders are ignored');
  windows[0].emit('closed');
  assert.deepEqual(fakePad.stops, ['game-exit']);
  assert.equal(sameGame('http://127.0.0.1:7000/', 'http://127.0.0.1:7000/player.html'), true);
  assert.equal(sameGame('http://127.0.0.1:7000/', 'http://127.0.0.1:7001/'), false);
});
