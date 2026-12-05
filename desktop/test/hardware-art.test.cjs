// Item 191: Library console/controller cards use a hardware art catalog; games
// use their own stored cover first (library.cover), then the pixel scene.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hw = require('../src/hardware-art.js');

const SRC = path.join(__dirname, '..', 'src');
const shell = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');

test('catalog covers every platform console and pad type', () => {
  assert.deepEqual([...hw.CONSOLE_KEYS].sort(), ['generic', 'handheld', 'n64', 'nes', 'snes']);
  assert.deepEqual([...hw.CONTROLLER_KEYS].sort(), ['gamepad', 'handheld-pad', 'keyboard', 'n64-pad', 'nes-pad', 'phone', 'snes-pad']);
});

test('consoles map by platform, unknown falls back to generic', () => {
  assert.equal(hw.consoleKey({ platform: 'nes' }), 'nes');
  assert.equal(hw.consoleKey({ platform: 'SNES' }), 'snes');
  assert.equal(hw.consoleKey({ platform: 'n64' }), 'n64');
  for (const platform of ['gb', 'gbc', 'gba', 'ngp', 'ws', 'lynx']) assert.equal(hw.consoleKey({ platform }), 'handheld');
  assert.equal(hw.consoleKey({ platform: 'a2600' }), 'generic');
  assert.equal(hw.consoleKey({}), 'generic');
});

test('controllers map by base id, id or name; keyboards stay keyboards', () => {
  assert.equal(hw.controllerKey({ id: 'snes-pad', platform: 'nes' }), 'snes-pad');
  assert.equal(hw.controllerKey({ id: 'controller-1', baseId: 'n64-pad', name: 'N64 pad — two players' }), 'n64-pad');
  assert.equal(hw.controllerKey({ id: 'controller-2', baseId: 'nes-pad', name: 'NES pad — keyboard' }), 'nes-pad');
  assert.equal(hw.controllerKey({ id: 'controller-3', baseId: 'keyboard', name: 'Keyboard — NES' }), 'keyboard');
  assert.equal(hw.controllerKey({ id: 'keyboard', platform: 'nes' }), 'keyboard');
  assert.equal(hw.controllerKey({ id: 'x', platform: 'snes' }), 'snes-pad');
});

test('expanded registry pads: generic, phone and handheld pads get their own drawing', () => {
  assert.equal(hw.controllerKey({ id: 'xbox-pad', name: 'Xbox-style gamepad' }), 'gamepad');
  assert.equal(hw.controllerKey({ id: 'playstation-pad', name: 'PlayStation-style gamepad' }), 'gamepad');
  assert.equal(hw.controllerKey({ id: 'phone-virtual', name: 'Phone virtual pad (QR)' }), 'phone');
  assert.equal(hw.controllerKey({ id: 'gba-pad', name: 'Game Boy Advance pad', defaultMapping: { gba: {} } }), 'handheld-pad');
  assert.equal(hw.controllerKey({ id: 'controller-9', baseId: 'gb-pad', name: 'Mine' }), 'handheld-pad');
  assert.equal(hw.controllerKey({ id: 'a2600-pad', name: 'Atari 2600 joystick', defaultMapping: { a2600: {} } }), 'gamepad');
  assert.equal(hw.controllerKey({ id: 'lynx-pad', name: 'Atari Lynx pad', defaultMapping: { lynx: {} } }), 'handheld-pad');
  assert.equal(hw.controllerKey({ id: 'md-pad', name: 'Mega Drive pad', defaultMapping: { md: {} } }), 'gamepad');
  assert.equal(hw.controllerKey({ id: 'mystery' }), 'nes-pad');
  assert.notEqual(hw.controllerSvg({ id: 'xbox-pad' }), hw.controllerSvg({ id: 'phone-virtual' }));
  assert.notEqual(hw.consoleSvg({ platform: 'gba' }), hw.consoleSvg({ platform: 'nes' }));
});

test('drawings are self-contained crisp SVGs at the cover aspect', () => {
  for (const svg of [hw.consoleSvg({ platform: 'n64' }), hw.controllerSvg({ id: 'keyboard' })]) {
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 64 32"/);
    assert.match(svg, /shape-rendering="crispEdges"/);
    assert.doesNotMatch(svg, /<script|href=|url\(/);
  }
  assert.notEqual(hw.consoleSvg({ platform: 'nes' }), hw.consoleSvg({ platform: 'snes' }));
});

test('shell prefers stored game covers, then hardware art, then the pixel scene', () => {
  assert.match(html, /<script src="\.\/pixel-art\.js"><\/script>\n\s*<script src="\.\/hardware-art\.js"><\/script>/);
  assert.match(shell, /if \(kind === 'game' && state\.covers\?\.\[entry\?\.id\]\) return state\.covers\[entry\.id\];/);
  assert.match(shell, /hardware\.consoleSvg\(entry\)/);
  assert.match(shell, /hardware\.controllerSvg\(entry\)/);
  assert.match(shell, /request\('library\.cover', \{ id: game\.id \}\)/);
  assert.match(shell, /if \(kind === 'games'\) await loadGameCovers\(state\.library\?\.games\);/);
});
