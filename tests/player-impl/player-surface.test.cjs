// The NES player must drive the real pinned emulator, never a scripted stand-in.
// Regression: 1a038ea replaced it with a hand-written paddle game that never
// loaded /jsnes.js or /rom, so "gameplay" frames proved nothing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '../..');
const players = [
  'examples/nes/image/player.html',
  ...fs.readdirSync(path.join(root, 'templates'), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).flatMap(name =>
    fs.readdirSync(path.join(root, 'templates', name))
      .filter(dir => dir.startsWith('image'))
      .map(dir => `templates/${name}/${dir}/player.html`))
    .filter(file => fs.existsSync(path.join(root, file)))
    .filter(file => fs.existsSync(path.join(root, path.dirname(file), 'serve.py')))
    .filter(file => fs.readFileSync(path.join(root, path.dirname(file), 'serve.py'), 'utf8').includes('"/jsnes.js"'))
];

test('every jsnes-served image has a player', () => {
  assert.ok(players.length >= 7, `expected NES players, found ${players.length}`);
});

for (const file of players) {
  test(`${file} runs the served emulator and cartridge`, () => {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /<script src="\/jsnes\.js"><\/script>/, 'loads the pinned emulator served by serve.py');
    assert.match(html, /fetch\('\/rom'\)/, 'fetches the declared game cartridge');
    assert.match(html, /new jsnes\.Browser\(/, 'renders through jsnes, not a scripted canvas');
    assert.match(html, /player\.nes\.buttonDown\(1,/, 'routes controller input into the emulator');
    assert.doesNotMatch(html, /function serve\(\)|__gameComposerInput/, 'no scripted stand-in game');
  });
}
