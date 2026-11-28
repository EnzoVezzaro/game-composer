// Derives every raster brand asset from the owner's logo,
// desktop/assets/brand/kitty_logo.png (1080 x 1080). Nothing is redrawn: the
// cat, head and peek images are crops of that PNG with its flat background
// made transparent; the app icon tiles keep the logo's own dark ground.
//   node scripts/build-brand-assets.cjs        (needs ImageMagick `magick`, macOS `iconutil`)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BRAND = path.join(__dirname, '..', 'assets', 'brand');
const LOGO = path.join(BRAND, 'kitty_logo.png');
const OUT = path.join(BRAND, 'logo');
const ICONS = path.join(BRAND, 'png');
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-brand-'));
const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });

// 1. Transparent copy: flood-fill the flat ground (#100b18) from the corners.
const alpha = path.join(tmp, 'alpha.png');
magick(LOGO, '-alpha', 'set', '-fuzz', '7%', '-fill', 'none',
  '-draw', 'color 0,0 floodfill', '-draw', 'color 1079,0 floodfill',
  '-draw', 'color 0,1079 floodfill', '-draw', 'color 1079,1079 floodfill', alpha);

// 2. Crops (logo pixel coordinates). The wordmark starts at y ~605.
const crops = {
  'kitty-cat.png': ['700x385+190+215', 480], // cat on its console with gamepad and blocks: rail mark
  'kitty-head.png': ['380x290+335+222', 96], // head with headphones: top bar, small sizes
  'kitty-peek.png': ['400x320+330+222', 240], // head + paws on the console edge: tour card
};
for (const [name, [geometry, width]] of Object.entries(crops)) {
  magick(alpha, '-crop', geometry, '+repage', '-trim', '+repage', '-resize', `${width}x`, '-strip', path.join(OUT, name));
  console.log('wrote', path.join('desktop/assets/brand/logo', name));
}
// Full lockup (cat + KITTY + THE GAME COMPOSER) for About and splash.
magick(LOGO, '-crop', '820x640+130+200', '+repage', '-resize', '640x', '-strip', path.join(OUT, 'kitty-lockup.png'));
console.log('wrote desktop/assets/brand/logo/kitty-lockup.png');

// 3. App icon tiles on the logo's own ground: cat for 48px and up, head for 16/32.
const ground = '#100b18';
const tile = (source, geometry, size, file) => magick(LOGO, '-crop', geometry, '+repage',
  '-resize', `${Math.round(size * 0.86)}x${Math.round(size * 0.86)}`, '-background', ground,
  '-gravity', 'center', '-extent', `${size}x${size}`, '-strip', file);
for (const size of [16, 32, 48, 64, 128, 256, 512, 1024]) {
  const file = path.join(ICONS, `icon-${size}.png`);
  if (size <= 32) tile(LOGO, '380x300+335+218', size, file);
  else tile(LOGO, '720x420+180+200', size, file);
}
console.log('wrote png/icon-{16..1024}.png');

const iconset = path.join(tmp, 'kitty.iconset');
fs.mkdirSync(iconset);
for (const [name, size] of [['icon_16x16.png', 16], ['icon_16x16@2x.png', 32], ['icon_32x32.png', 32], ['icon_32x32@2x.png', 64],
  ['icon_128x128.png', 128], ['icon_128x128@2x.png', 256], ['icon_512x512.png', 512], ['icon_512x512@2x.png', 1024]]) {
  fs.copyFileSync(path.join(ICONS, `icon-${size}.png`), path.join(iconset, name));
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(BRAND, 'app-icon.icns')]);
console.log('wrote app-icon.icns');
fs.rmSync(tmp, { recursive: true, force: true });
