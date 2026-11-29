// Derives every raster brand asset from the owner's logo,
// desktop/assets/brand/kitty_logo.png (1080 x 1080). Nothing is redrawn: the
// cat, head and peek images are crops of that PNG with its flat background
// made transparent; app icons come from scripts/build-app-icon.py.
//   node scripts/build-brand-assets.cjs        (needs ImageMagick `magick`)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BRAND = path.join(__dirname, '..', 'assets', 'brand');
const LOGO = path.join(BRAND, 'kitty_logo.png');
const OUT = path.join(BRAND, 'logo');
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
  'kitty-face.png': ['330x250+352+226', 256], // tight head, no gamepad or blocks: landing header badge
  'kitty-wordmark.png': ['672x162+204+600', 480], // the KITTY lettering alone; cream letters, for dark grounds
  'kitty-lockup-alpha.png': ['740x620+170+222', 800], // cat + KITTY + tagline without its tile, for dark grounds
};
for (const [name, [geometry, width]] of Object.entries(crops)) {
  magick(alpha, '-crop', geometry, '+repage', '-trim', '+repage', '-resize', `${width}x`, '-strip', path.join(OUT, name));
  console.log('wrote', path.join('desktop/assets/brand/logo', name));
}
// Full lockup (cat + KITTY + THE GAME COMPOSER) for About and splash.
magick(LOGO, '-crop', '820x640+130+200', '+repage', '-resize', '640x', '-strip', path.join(OUT, 'kitty-lockup.png'));
console.log('wrote desktop/assets/brand/logo/kitty-lockup.png');

// 3. App icons (png/icon-*.png, app-icon.icns) are built by scripts/build-app-icon.py
//    (logo-design skill, Assets mode); see docs/internal/DESKTOP-ICON.md.
fs.rmSync(tmp, { recursive: true, force: true });
