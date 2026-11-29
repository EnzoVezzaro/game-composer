// What a remote phone may send, per console, and how a press reaches the
// running player. The logical names are exactly the ones the shared player
// shell (templates/_shared/player-shell/shell.js BUTTON_NAMES) passes to
// adapter.press(), so the phone uses the same mapping as keyboard, gamepad
// and the on-screen pad: stream -> {t,b} on the container socket, jsnes ->
// jsnes.Controller, EmulatorJS -> EJS_CODES -> simulateInput.
'use strict';

const ALL_BUTTONS = Object.freeze(['UP', 'DOWN', 'LEFT', 'RIGHT', 'A', 'B', 'X', 'Y', 'L', 'R', 'SELECT', 'START']);
const NES = Object.freeze(['UP', 'DOWN', 'LEFT', 'RIGHT', 'A', 'B', 'SELECT', 'START']);
const SNES = ALL_BUTTONS;
const GBA = Object.freeze([...NES, 'L', 'R']);

const PROFILES = Object.freeze({
  nes: Object.freeze({ id: 'nes', label: 'NES', buttons: NES }),
  snes: Object.freeze({ id: 'snes', label: 'SNES', buttons: SNES }),
  gb: Object.freeze({ id: 'gb', label: 'Game Boy', buttons: NES }),
  gbc: Object.freeze({ id: 'gbc', label: 'Game Boy Color', buttons: NES }),
  gba: Object.freeze({ id: 'gba', label: 'Game Boy Advance', buttons: GBA }),
  sms: Object.freeze({ id: 'sms', label: 'Master System', buttons: NES }),
});

function profileFor(platform) {
  const key = String(platform ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return PROFILES[key] || PROFILES.nes;
}

const MAX_MESSAGE = 200;

// Returns a normalized message or null. Anything else closes the socket.
function parsePadMessage(text, profile = PROFILES.nes) {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE) return null;
  let msg;
  try { msg = JSON.parse(text); } catch { return null; }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return null;
  if (msg.t === 'down' || msg.t === 'up') {
    if (typeof msg.b !== 'string' || !profile.buttons.includes(msg.b)) return null;
    const seq = Number.isSafeInteger(msg.n) && msg.n >= 0 ? msg.n : null;
    return { t: msg.t, b: msg.b, n: seq };
  }
  if (msg.t === 'ping') {
    if (!Number.isSafeInteger(msg.id) || msg.id < 0) return null;
    return { t: 'ping', id: msg.id };
  }
  if (msg.t === 'release') return { t: 'release' };
  return null;
}

// JavaScript run inside the player window (Electron executeJavaScript, which
// is CSP-proof). The name is validated against the fixed list first, so the
// only variable text is one of twelve constants.
function injectionScript(button, down) {
  if (!ALL_BUTTONS.includes(button)) throw new RangeError('unknown button');
  const b = JSON.stringify(button);
  const d = down ? 'true' : 'false';
  return `(function(b,d){var s=window.KittyPlayerShell;if(!s)return'no-shell';`
    + `if(b==='START'&&d){var st=document.getElementById('start');`
    + `if(st&&!st.disabled&&typeof s.t==='function'&&st.textContent===s.t('play')){st.click();return'play';}}`
    + `if(typeof s.remotePress==='function'){s.remotePress(b,d);return'remote';}`
    + `if(s.adapter&&typeof s.adapter.press==='function'){s.adapter.press(b,d);return'adapter';}`
    + `return'no-adapter';})(${b},${d})`;
}

module.exports = { ALL_BUTTONS, PROFILES, profileFor, parsePadMessage, injectionScript, MAX_MESSAGE };
