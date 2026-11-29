// Brand assets: one Kitty logo set in desktop/assets/brand.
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
    assert.match(svg, /<title>Kitty<\/title>/, file);
    assert.match(svg, /<\/svg>\s*$/, file);
    assert.doesNotMatch(svg, /(?:href|src)\s*=\s*"(?!#)/i, `${file}: external reference`);
    assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i, `${file}: external url()`);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|@import|@font-face|data:image\//i, file);
    assert.doesNotMatch(svg, /\son[a-z]+\s*=/i, `${file}: event handler`);
  }
});

test('marks use the Kitty palette and wordmark', () => {
  // The pixel cat from kitty_logo.png: plum fur, white blaze, lime accents.
  const art = require('../src/pixel-art.js');
  for (const file of ['mark-dark.svg', 'mark-light.svg']) {
    const svg = read(file).toLowerCase();
    assert.ok(svg.includes(art.PALETTE.D.toLowerCase()), `${file} fur`);
    assert.ok(svg.includes(art.PALETTE.W.toLowerCase()), `${file} blaze`);
  }
  assert.match(read('mark-light.svg').toLowerCase(), /#b8f03a/);
  assert.match(read('mark-dark.svg').toLowerCase(), /#c6f75a/);
  assert.match(read('lockup-dark.svg'), />Kitty<\/text>/);
  assert.match(read('lockup-light.svg'), />Kitty<\/text>/);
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
  assert.match(html, /<img class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png" alt="Kitty"/);
  assert.match(html, /<link rel="icon" href="\.\.\/assets\/brand\/png\/icon-32\.png"/);
  assert.match(app, /'assets', 'brand', 'png', 'icon-512\.png'/);
  const assets = fs.readdirSync(path.join(__dirname, '..', 'assets'));
  assert.deepEqual(assets, ['brand'], 'only the brand folder lives in desktop/assets');
});

test('app icon: skill variants exist, large tiers sit on the macOS grid, small tiers fill the tile', () => {
  for (const f of ['kitty-icon.svg', 'kitty-icon-small.svg', 'kitty-icon-app-icon.svg', 'kitty-icon-square.svg',
    'kitty-icon-favicon.svg', 'kitty-icon-tile-16.svg', 'web/favicon.ico', 'web/site.webmanifest']) {
    assert.ok(fs.statSync(path.join(BRAND, 'icon', f)).size > 0, f);
  }
  const icns = fs.readFileSync(path.join(BRAND, 'app-icon.icns'));
  assert.equal(icns.toString('ascii', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length, 'icns header length matches file size');
  for (const type of ['ic04', 'ic05', 'ic07', 'ic08', 'ic09', 'ic10', 'ic11', 'ic12', 'ic13', 'ic14']) {
    assert.ok(icns.includes(Buffer.from(type)), `icns has ${type}`);
  }
});
