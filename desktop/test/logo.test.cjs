const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const logoPath = path.join(__dirname, '..', 'assets', 'game-composer-logo.svg');
const htmlPath = path.join(__dirname, '..', 'src', 'index.html');

function readLogo() {
  return fs.readFileSync(logoPath, 'utf8');
}

test('logo SVG exists and is an svg document', () => {
  assert.ok(fs.existsSync(logoPath), 'desktop/assets/game-composer-logo.svg is missing');
  const svg = readLogo();
  assert.match(svg, /^<svg\s[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<\/svg>\s*$/);
});

test('logo SVG has an accessible title and description', () => {
  const svg = readLogo();
  const title = svg.match(/<title id="([^"]+)">([^<]+)<\/title>/);
  const desc = svg.match(/<desc id="([^"]+)">([^<]+)<\/desc>/);
  assert.ok(title, 'missing <title>');
  assert.ok(desc, 'missing <desc>');
  assert.equal(title[2].trim(), 'Game Composer');
  assert.ok(desc[2].trim().length > 20, 'description is too short to be useful');
  assert.match(svg, /role="img"/);
  const labelledBy = svg.match(/aria-labelledby="([^"]+)"/);
  assert.ok(labelledBy, 'missing aria-labelledby');
  assert.deepEqual(labelledBy[1].split(/\s+/), [title[1], desc[1]]);
});

test('logo SVG declares a viewBox and an icon-only #mark view', () => {
  const svg = readLogo();
  assert.match(svg, /<svg\s[^>]*viewBox="0 0 \d+ \d+"/);
  assert.match(svg, /<view id="mark" viewBox="[\d.]+ [\d.]+ [\d.]+ [\d.]+"\s*\/>/);
});

test('logo SVG is self-contained: no external refs, scripts, rasters or fonts', () => {
  const svg = readLogo();
  assert.doesNotMatch(svg, /(?:href|src)\s*=\s*"(?!#)/i, 'external href/src found');
  assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i, 'external url() found');
  assert.doesNotMatch(svg, /<script|<image|<foreignObject|@import|@font-face/i);
  assert.doesNotMatch(svg, /data:image\//i, 'embedded raster found');
  assert.doesNotMatch(svg, /\son[a-z]+\s*=/i, 'event handler attribute found');
});

test('logo SVG uses the desktop UI accent palette', () => {
  const svg = readLogo().toLowerCase();
  assert.ok(svg.includes('#b0f078'), 'green accent missing');
  assert.ok(svg.includes('#f5a85d'), 'orange accent missing');
});

test('desktop HTML shows the logo mark in the brand slot', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const slot = html.match(/<div class="brand-mark"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(slot, 'brand-mark slot missing');
  assert.doesNotMatch(slot[1], /^\s*GC\s*$/, 'brand slot still shows plain GC text');
  const img = slot[1].match(/<img\s[^>]*src="([^"]+)"[^>]*>/);
  assert.ok(img, 'brand slot has no <img>');
  assert.equal(img[1], '../assets/game-composer-logo.svg#mark');
  assert.match(img[0], /alt="Game Composer"/);
  const resolved = path.resolve(path.dirname(htmlPath), img[1].split('#')[0]);
  assert.equal(resolved, logoPath);
});
