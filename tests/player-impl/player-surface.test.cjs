const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const htmlPath = path.join(__dirname, '../../examples/nes/image/player.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function loadPlayer() {
  const drawCalls = [];
  const listeners = {};
  const elements = new Map();
  const context2d = new Proxy({}, { get: (_, name) => (...args) => drawCalls.push([name, ...args]), set: (_, name, value) => { drawCalls.push(['set', name, value]); return true; } });
  for (const id of ['screen', 'status', 'start', 'save', 'load']) {
    elements.set(`#${id}`, {
      width: id === 'screen' ? 640 : undefined,
      height: id === 'screen' ? 360 : undefined,
      textContent: '',
      addEventListener(type, callback) { this[`on${type}`] = callback; },
      getContext: () => context2d
    });
  }
  const window = {
    addEventListener(type, callback) { listeners[type] = callback; },
    requestAnimationFrame() {}
  };
  const document = { querySelector: selector => elements.get(selector) };
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'player script should be present');
  vm.runInNewContext(script, { window, document, navigator: { getGamepads: () => [] }, requestAnimationFrame() {}, fetch: async () => ({ ok: true, json: async () => ({}) }), console });
  return { api: window.__gameComposerInput, elements, drawCalls, listeners };
}

test('player includes a visible canvas surface and no emulator endpoint dependency', () => {
  assert.match(html, /<canvas id="screen"[^>]*width="640"[^>]*height="360"/);
  assert.match(html, /requestAnimationFrame\(frame\)/);
  assert.match(html, /ctx\.fillRect\(game\.ballX - 6, game\.ballY - 6, 12, 12\)/);
  assert.doesNotMatch(html, /<script src="\/jsnes\.js"><\/script>/);
});

test('automation hook advances exact frames and renders canvas frames', () => {
  const { api, drawCalls } = loadPlayer();
  assert.deepEqual(JSON.parse(JSON.stringify(api.snapshot())), {
    frame: 0, started: false, served: false, playerY: 180, aiY: 180,
    ballX: 320, ballY: 180, vx: 0, vy: 0, score: 0, input: { up: false, down: false }
  });
  api.press('up');
  const moved = api.step(3);
  assert.equal(moved.frame, 3);
  assert.equal(moved.playerY, 165);
  api.release('up');
  api.press('serve');
  const served = api.step(2);
  assert.equal(served.frame, 5);
  assert.equal(served.served, true);
  assert.equal(served.ballX, 328);
  assert.ok(drawCalls.some(([name]) => name === 'fillRect'), 'canvas drawing commands should be issued');
  assert.throws(() => api.step(-1), /frames must be an integer/);
});

test('keyboard events start, move, release, and serve the game', () => {
  const { api, listeners } = loadPlayer();
  listeners.keydown({ key: 'ArrowDown', preventDefault() {} });
  api.step(1);
  assert.equal(api.snapshot().playerY, 185);
  listeners.keyup({ key: 'ArrowDown' });
  listeners.keydown({ key: 'x', preventDefault() {} });
  assert.equal(api.snapshot().served, true);
});
