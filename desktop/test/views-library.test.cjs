// views/library.js — consoles, games, controllers; ANY game; escaping; i18n.
const test = require('node:test');
const assert = require('node:assert/strict');
const library = require('../src/views/library.js');
const i18n = require('../src/i18n.js');

test('renders games with escaped titles, favorite toggle, edit', () => {
  const items = { games: [{ id: 'g1', title: '<My Game>', consoleId: 'nes', favorite: true }] };
  const html = library.render(items, 'games', i18n.t);
  assert.ok(html.includes('&lt;My Game&gt;'));
  assert.ok(!html.includes('<My Game>'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes('data-favorite="g1"'));
  assert.ok(html.includes('data-action="edit"'));
});

test('empty kind shows localized empty state', () => {
  assert.ok(library.render({}, 'games', i18n.t).includes('data-empty="games"'));
  assert.ok(library.render({ consoles: [] }, 'consoles', i18n.t).includes('library is empty'));
});

test('consoles/controllers render name + platform; no game-only controls', () => {
  const html = library.render({ consoles: [{ id: 'c', name: 'JSNES', platform: 'nes' }] }, 'consoles', i18n.t);
  assert.ok(html.includes('JSNES') && html.includes('nes'));
  assert.ok(!html.includes('data-favorite'));
});

test('add-local-game form accepts ANY file, requires title + console, optional cover', () => {
  const html = library.localGameInput(i18n.t);
  assert.ok(html.includes('data-action="add-local-game"'));
  assert.ok(html.includes('type="file" name="file"'));
  assert.ok(!/accept="[^"]*\.nes/.test(html)); // not limited to known ROM extensions
  assert.ok(/name="title"[^>]*required/.test(html));
  assert.ok(/name="consoleId"[^>]*required/.test(html));
  assert.ok(/name="cover" type="file" accept="image\/\*"/.test(html));
});
