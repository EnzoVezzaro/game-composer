const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const playerPath = path.join(__dirname, '../../examples/snes/image/player.html');
const html = fs.readFileSync(playerPath, 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
const inlineScript = scripts.map((match) => match[1]).find((script) => script.includes('window.__GC_SNES_INPUT__ = function'));

test('player offers a visible emulator surface and gesture-gated startup', () => {
  assert.match(html, /<div id="game"[^>]*aria-label="Kit’s Rooftop Run SNES emulator"/);
  assert.match(html, /#game canvas\s*\{[^}]*display:\s*block/);
  assert.match(html, /#game canvas\s*\{[^}]*width:\s*100%/);
  assert.match(html, /EJS_player\s*=\s*'#game'/);
  assert.match(html, /EJS_gameUrl\s*=\s*'\/rom'/);
  assert.match(html, /EJS_startOnLoaded\s*=\s*false/);
  assert.match(html, /Start Game/);
});

test('deterministic input hook maps SNES controls and forwards press and release', () => {
  assert.ok(inlineScript, 'inline player hook exists');
  const calls = [];
  const context = {
    window: {
      EJS_emulator: { gameManager: { simulateInput: (...args) => calls.push(args) } }
    }
  };
  vm.runInNewContext(inlineScript, context);

  assert.equal(context.window.__GC_SNES_INPUT__('DPAD_RIGHT', true), true);
  assert.equal(context.window.__GC_SNES_INPUT__('DPAD_RIGHT', false), true);
  assert.equal(context.window.__GC_SNES_INPUT__('BUTTON_1', true), true);
  assert.deepEqual(calls, [[0, 7, 1], [0, 7, 0], [0, 8, 1]]);
});

test('deterministic input hook rejects unknown controls and unavailable emulator', () => {
  assert.ok(inlineScript, 'inline player hook exists');
  const context = { window: {} };
  vm.runInNewContext(inlineScript, context);
  assert.equal(context.window.__GC_SNES_INPUT__('NOT_A_BUTTON', true), false);
  assert.equal(context.window.__GC_SNES_INPUT__('START', true), false);
});

test('deterministic input hook ignores inherited object keys', () => {
  const calls = [];
  const context = {
    window: { EJS_emulator: { gameManager: { simulateInput: (...args) => calls.push(args) } } }
  };
  vm.runInNewContext(inlineScript, context);
  for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    assert.equal(context.window.__GC_SNES_INPUT__(name, true), false, name);
  }
  assert.deepEqual(calls, []);
});

test('every mapped control reaches a unique SNES button index 0-11', () => {
  const calls = [];
  const context = {
    window: { EJS_emulator: { gameManager: { simulateInput: (...args) => calls.push(args) } } }
  };
  vm.runInNewContext(inlineScript, context);
  const names = ['BUTTON_2', 'BUTTON_4', 'SELECT', 'START', 'DPAD_UP', 'DPAD_DOWN',
    'DPAD_LEFT', 'DPAD_RIGHT', 'BUTTON_1', 'BUTTON_3', 'LEFT_TOP_SHOULDER', 'RIGHT_TOP_SHOULDER'];
  for (const name of names) assert.equal(context.window.__GC_SNES_INPUT__(name, 1), true, name);
  assert.deepEqual(calls.map((c) => c[1]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.ok(calls.every((c) => c[0] === 0 && c[2] === 1));
});
