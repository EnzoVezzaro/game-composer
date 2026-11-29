// Player-shell overlay contrast regression (item 194 follow-up). The overlay
// sits on top of arbitrary game frames, so every surface must be opaque and
// every pair the overlay draws must pass WCAG AA no matter what the game shows.
// Real-browser measurements over dark/bright/grey/lime frames in every state:
//   npx electron scripts/contrast-audit/player-shell.cjs <out.json> <shotDir>
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS = fs.readFileSync(path.join(__dirname, '..', '..', 'templates', '_shared', 'player-shell', 'shell.css'), 'utf8');
const root = /:root\{([^}]*)\}/.exec(CSS)[1];
const token = (name) => {
  const m = new RegExp(`--${name}:(#[0-9a-f]{6,8})`, 'i').exec(root);
  assert.ok(m, `token --${name} defined as hex`);
  return m[1];
};
function lum(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}
const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rule = (selector) => {
  const i = CSS.indexOf(selector + '{');
  assert.ok(i >= 0, `rule ${selector}`);
  return CSS.slice(i, CSS.indexOf('}', i));
};

test('overlay surfaces are opaque so the game frame never shows through text', () => {
  for (const name of ['panel', 'panel-deep', 'btn', 'chip', 'halo']) {
    assert.equal(token(name).length, 7, `--${name} has no alpha channel`);
  }
  assert.doesNotMatch(rule('#controls'), /transparent|#[0-9a-f]{8}\b/i);
  assert.doesNotMatch(rule('#toggle-controls'), /#[0-9a-f]{8}\b/i);
  assert.doesNotMatch(rule('#hidden-hint'), /#[0-9a-f]{8}\b/i);
});

test('text pairs pass 4.5:1 in every state', () => {
  const pairs = [
    ['text on button', 'text', 'btn'], ['text on panel', 'text', 'panel'],
    ['hover/pressed lime on button', 'lime', 'btn'], ['status lime on panel', 'lime', 'panel'],
    ['muted/disabled on button', 'muted', 'btn'], ['muted meta on panel', 'muted', 'panel-deep'],
    ['Play/Pause ink on lime', 'ink', 'lime'], ['Play/Pause hover ink on lime-hover', 'ink', 'lime-hover'],
    ['toggle lime on chip', 'lime', 'chip'], ['toggle hover ink on lime', 'ink', 'lime'],
    ['hint text on chip', 'text', 'chip'],
  ];
  for (const [label, fg, bg] of pairs) {
    const value = ratio(token(fg), token(bg));
    assert.ok(value >= 4.5, `${label}: ${value.toFixed(2)}:1`);
  }
});

test('boundaries and focus rings pass 3:1', () => {
  const pairs = [
    ['button border vs panel', 'line', 'panel'], ['button border vs deep panel', 'line', 'panel-deep'],
    ['button border vs button fill', 'line', 'btn'], ['focus ring vs panel', 'lime', 'panel'],
    ['focus ring vs halo', 'lime', 'halo'], ['lime fill vs panel', 'lime', 'panel'],
  ];
  for (const [label, fg, bg] of pairs) {
    const value = ratio(token(fg), token(bg));
    assert.ok(value >= 3, `${label}: ${value.toFixed(2)}:1`);
  }
  // Over a bright or lime frame the toggle keeps a dark halo ring.
  assert.ok(ratio(token('halo'), '#ffffff') >= 3 && ratio(token('halo'), '#c7f144') >= 3);
  assert.match(rule('#toggle-controls'), /box-shadow:0 0 0 2px var\(--halo\)/);
  assert.match(rule('#toggle-controls:focus-visible'), /outline:3px solid var\(--lime\)/);
});

test('Play/Pause keeps ink text on its lime fill when hovered or pressed', () => {
  // The old #start rule lost to "#controls button:hover", painting lime on lime.
  assert.match(rule('#controls #start'), /background:var\(--lime\);color:var\(--ink\)/);
  assert.match(CSS, /#controls #start:hover:not\(:disabled\),#controls #start:active:not\(:disabled\)\{[^}]*color:var\(--ink\)/);
  assert.doesNotMatch(CSS, /(^|\n)#start\{/);
});

test('disabled controls stay legible instead of fading with opacity', () => {
  assert.doesNotMatch(CSS, /opacity:\.45/);
  assert.match(rule('#controls button:disabled'), /color:var\(--muted\)/);
  assert.match(CSS, /#controls select:disabled,#controls input:disabled\{opacity:1/);
});
