// Real templates/02 emulator host over its real WebSocket protocol. A player
// that connects while the host is paused must still get a picture, and Play
// (resume) must restart the frame stream.
//
// The host only runs the pinned jsnes 2.1.0 bytes, which the repository does
// not vendor. Point GAMECOMPOSER_TEST_JSNES at a verified copy (for example a
// project's .gamecomposer/cache/<sha256>/jsnes.min.js) to run this test.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const IMAGE = path.join(ROOT, 'templates', '02-nes-local-homebrew', 'image');
const ROM = path.join(ROOT, 'templates', '02-nes-local-homebrew', 'assets', 'void-lancer-v1.0.0.nes');
const PINNED = '84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41';
const JSNES = process.env.GAMECOMPOSER_TEST_JSNES || '';

function pinnedJsnes() {
  if (!JSNES || !fs.existsSync(JSNES)) return false;
  return crypto.createHash('sha256').update(fs.readFileSync(JSNES)).digest('hex') === PINNED;
}
const skip = pinnedJsnes() ? false : 'set GAMECOMPOSER_TEST_JSNES to the pinned jsnes 2.1.0 file to run the real emulator host';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
    server.on('error', reject);
  });
}

function healthPid(port) {
  return new Promise((resolve) => {
    http.get(`http://127.0.0.1:${port}/health`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => { try { resolve(JSON.parse(body).pid); } catch { resolve(null); } });
    }).on('error', () => resolve(null));
  });
}

// Other test files run in parallel and may take the probed port first, so
// only accept a /health answer from the host this test spawned.
async function startHost(t) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const port = await freePort();
    const host = spawn(process.execPath, [path.join(IMAGE, 'emulator-host.mjs'), ROM], {
      env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: JSNES, GAMECOMPOSER_PORT: String(port) },
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    t.after(() => host.kill('SIGKILL'));
    for (let i = 0; i < 100 && host.exitCode === null; i++) {
      if (await healthPid(port) === host.pid) return port;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    host.kill('SIGKILL');
  }
  throw new Error('emulator host did not start');
}

// Minimal RFC 6455 client: the host requires a loopback Origin and the
// gamecomposer.v1 subprotocol, which built-in clients cannot both set.
function connect(port) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, path: '/stream',
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
        'Sec-WebSocket-Protocol': 'gamecomposer.v1', Origin: `http://127.0.0.1:${port}`,
      },
    });
    req.on('upgrade', (_res, socket, head) => {
      const client = { socket, texts: [], videoFrames: 0, buf: Buffer.alloc(0) };
      // Bytes that arrived with the 101 response (often the hello) come as head.
      const onData = (chunk) => {
        client.buf = Buffer.concat([client.buf, chunk]);
        for (;;) {
          if (client.buf.length < 2) return;
          const opcode = client.buf[0] & 0x0f;
          let len = client.buf[1] & 0x7f;
          let offset = 2;
          if (len === 126) { if (client.buf.length < 4) return; len = client.buf.readUInt16BE(2); offset = 4; }
          else if (len === 127) { if (client.buf.length < 10) return; len = Number(client.buf.readBigUInt64BE(2)); offset = 10; }
          if (client.buf.length < offset + len) return;
          const payload = client.buf.subarray(offset, offset + len);
          client.buf = client.buf.subarray(offset + len);
          if (opcode === 0x1) client.texts.push(JSON.parse(payload.toString('utf8')));
          if (opcode === 0x2 && payload[0] === 1) client.videoFrames++;
        }
      };
      socket.on('data', onData);
      if (head.length) onData(head);
      client.send = (obj) => {
        const data = Buffer.from(JSON.stringify(obj));
        const mask = crypto.randomBytes(4);
        const masked = Buffer.from(data.map((byte, i) => byte ^ mask[i % 4]));
        socket.write(Buffer.concat([Buffer.from([0x81, 0x80 | data.length]), mask, masked]));
      };
      client.close = () => new Promise((done) => { socket.once('close', done); socket.destroy(); });
      resolve(client);
    });
    req.on('error', reject);
    req.end();
  });
}

const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Poll instead of sleeping a fixed time so a loaded test machine cannot flake.
async function until(check, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (check()) return true; await settle(25); }
  return check();
}

test('a player that connects to a paused host still receives the current picture', { skip }, async (t) => {
  const port = await startHost(t);
  const first = await connect(port);
  assert.ok(await until(() => first.videoFrames > 0), 'a running host streams frames');
  first.send({ t: 'pause' });
  assert.ok(await until(() => first.texts.some((msg) => msg.t === 'status' && msg.paused === true)), 'the host acknowledges the pause');
  await first.close();

  const second = await connect(port);
  assert.ok(await until(() => second.texts.length > 0));
  assert.equal(second.texts[0].t, 'hello');
  assert.equal(second.texts[0].paused, true, 'the pause outlives the window that set it');
  assert.ok(await until(() => second.videoFrames >= 1), 'the new window gets the last frame instead of a black canvas');
  await settle(300);
  assert.equal(second.videoFrames, 1, 'a paused host sends that one picture, not a stream');

  second.send({ t: 'resume' });
  assert.ok(await until(() => second.videoFrames > 6), 'resume restarts the 60 Hz frame stream');
  await second.close();
});
