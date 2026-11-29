// Canonical controller mapping shared by the phone page, the LAN service and
// the regression tests. Names are exactly the ones emulator-host.mjs accepts
// on its /stream WebSocket (jsnes.Controller constants by name).
'use strict';

const BUTTONS = Object.freeze(['A', 'B', 'SELECT', 'START', 'UP', 'DOWN', 'LEFT', 'RIGHT']);

// Touch targets use lowercase data-button values; keyboard-style aliases are
// accepted so the same mapping can be reused by future clients.
const ALIASES = Object.freeze({
  a: 'A', b: 'B', start: 'START', select: 'SELECT',
  up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT',
  'dpad-up': 'UP', 'dpad-down': 'DOWN', 'dpad-left': 'LEFT', 'dpad-right': 'RIGHT',
  enter: 'START', shift: 'SELECT', x: 'A', y: 'B', z: 'B',
});

function normalizeButton(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (BUTTONS.includes(key)) return key;
  return ALIASES[key] ?? null;
}

// The only wire messages a phone is allowed to send. Save/load and arbitrary
// JSON are deliberately rejected: a guest cannot touch emulator state.
function parseInputMessage(text) {
  if (typeof text !== 'string' || text.length > 256) return null;
  let msg;
  try { msg = JSON.parse(text); } catch { return null; }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return null;
  if (msg.t !== 'down' && msg.t !== 'up') return null;
  // Wire messages use the canonical names only; aliases are a UI convenience
  // and must not widen what a guest can send to the emulator.
  if (!BUTTONS.includes(msg.b)) return null;
  return { t: msg.t, b: msg.b };
}

function inputMessage(t, button) {
  const b = normalizeButton(button);
  if ((t !== 'down' && t !== 'up') || !b) return null;
  return { t, b };
}

// jsnes 2.1.0 controller constants (the emulator host maps names to these).
const JSNES_CONSTANTS = Object.freeze({
  A: 1, B: 2, SELECT: 4, START: 8, UP: 16, DOWN: 32, LEFT: 64, RIGHT: 128,
});

module.exports = { BUTTONS, ALIASES, normalizeButton, parseInputMessage, inputMessage, JSNES_CONSTANTS };
