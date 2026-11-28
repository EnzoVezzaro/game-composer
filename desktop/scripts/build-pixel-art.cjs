// Writes the committed pixel-art SVGs (props only — the cat itself always
// comes from assets/brand/kitty_logo.png via build-brand-assets.cjs) from desktop/src/pixel-art.js so the
// static images in index.html and the in-app sprites share one source.
//   node scripts/build-pixel-art.cjs
const fs = require('node:fs');
const path = require('node:path');
const art = require('../src/pixel-art.js');

const OUT = path.join(__dirname, '..', 'assets', 'brand', 'pixel');
fs.mkdirSync(OUT, { recursive: true });
const files = {
  'gamepad.svg': art.spriteSvg(art.gamepad()),
  'grass-block.svg': art.grassBlock(),
  'bookshelf.svg': art.bookshelf(),
  'crate.svg': art.crate(),
};
for (const [name, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name), `${svg}\n`);
  console.log('wrote', path.relative(process.cwd(), path.join(OUT, name)));
}
