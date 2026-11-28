// Brand assets: one logo set (fox in a game crate) in desktop/assets/brand.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const BRAND = path.join(__dirname, '..', 'assets', 'brand');
const SVGS = ['mark-light.svg', 'mark-dark.svg', 'lockup-light.svg', 'lockup-dark.svg', 'mark-small.svg', 'app-icon.svg'];
const read = (file) => fs.readFileSync(path.join(BRAND, file), 'utf8');

test('every brand SVG is an accessible, self-contained svg document', () => {
  for (const file of SVGS) {
    const svg = read(file);
    assert.match(svg, /^<svg\s[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 \d+ \d+"/, file);
    assert.match(svg, /role="img"/, file);
    assert.match(svg, /<title>Game Composer<\/title>/, file);
    assert.match(svg, /<\/svg>\s*$/, file);
    assert.doesNotMatch(svg, /(?:href|src)\s*=\s*"(?!#)/i, `${file}: external reference`);
    assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i, `${file}: external url()`);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|@import|@font-face|data:image\//i, file);
    assert.doesNotMatch(svg, /\son[a-z]+\s*=/i, `${file}: event handler`);
  }
});

test('marks use the desktop palette: fox orange and the UI lime', () => {
  assert.match(read('mark-dark.svg').toLowerCase(), /#f28c45[\s\S]*#b0f078/);
  assert.match(read('mark-light.svg').toLowerCase(), /#ee7a30/);
  assert.match(read('lockup-dark.svg'), />Game Composer<\/text>/);
  assert.match(read('lockup-light.svg'), />Game Composer<\/text>/);
});

test('the PNG icon set covers 16 to 1024 px with the right pixel sizes', () => {
  for (const size of [16, 32, 48, 64, 128, 256, 512, 1024]) {
    const png = fs.readFileSync(path.join(BRAND, 'png', `icon-${size}.png`));
    assert.equal(png.toString('ascii', 1, 4), 'PNG', `icon-${size}`);
    assert.equal(png.readUInt32BE(16), size, `icon-${size} width`);
    assert.equal(png.readUInt32BE(20), size, `icon-${size} height`);
  }
  assert.ok(fs.statSync(path.join(BRAND, 'app-icon.icns')).size > 0);
});

test('the app header, favicon and window icon point at the brand set; no second logo remains', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.cjs'), 'utf8');
  assert.match(html, /<img class="rail-mark" src="\.\.\/assets\/brand\/mark-dark\.svg" alt="Game Composer"/);
  assert.match(html, /<link rel="icon" href="\.\.\/assets\/brand\/png\/icon-32\.png"/);
  assert.match(app, /'assets', 'brand', 'png', 'icon-512\.png'/);
  const assets = fs.readdirSync(path.join(__dirname, '..', 'assets'));
  assert.deepEqual(assets, ['brand'], 'only the brand folder lives in desktop/assets');
});
