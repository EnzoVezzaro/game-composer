// Black-screen regression for the headless stream player (templates/02).
// The emulator host keeps one pause flag for every window. Pausing, closing
// the player and opening it again used to leave the host paused: Play then
// showed a black canvas while the overlay said "Playing".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mount } = require('./helpers/player-dom.cjs');

const ROOT = path.join(__dirname, '..', '..');
const PLAYER = fs.readFileSync(path.join(ROOT, 'templates', '02-nes-local-homebrew', 'image', 'player.html'), 'utf8');

async function startStream(h) {
  await h.elements.get('start').listeners.click[0]();
  await Promise.resolve(); // the stub socket opens on the next microtask
  await Promise.resolve();
  return h.sockets.at(-1);
}

test('Play on the stream player resumes a host left paused by an earlier window', async () => {
  const h = mount(PLAYER);
  const socket = await startStream(h);
  assert.ok(socket, 'Play opens the emulator stream');
  assert.deepEqual(h.socketSends.filter((msg) => msg.t === 'resume' || msg.t === 'pause'), [{ t: 'resume' }],
    'an explicit Play asks the host to run, whatever an earlier window left behind');
});

test('host status messages report running again after a resume', async () => {
  const h = mount(PLAYER);
  const socket = await startStream(h);
  socket.onmessage({ data: JSON.stringify({ t: 'hello', paused: true, pausedReason: null, sampleRate: 48000 }) });
  socket.onmessage({ data: JSON.stringify({ t: 'status', paused: false, pausedReason: null }) });
  assert.doesNotMatch(h.elements.get('status').textContent, /paused/i, 'a resume is not announced as a pause');
  socket.onmessage({ data: JSON.stringify({ t: 'status', paused: true, pausedReason: null }) });
  assert.match(h.elements.get('status').textContent, /paused/i);
  socket.onmessage({ data: JSON.stringify({ t: 'status', paused: false, pausedReason: 'crashed: invalid opcode' }) });
  assert.match(h.elements.get('status').textContent, /crashed: invalid opcode/);
});
