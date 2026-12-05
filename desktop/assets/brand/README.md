# Kitty brand assets

**The logo is `kitty_logo.png`** (owner asset, 1080×1080): a tuxedo pixel cat with lime headphones
on a console, with the KITTY / THE GAME COMPOSER wordmark. Every raster the app shows is cut from
that file by `node scripts/build-brand-assets.cjs` (needs ImageMagick `magick`); nothing is redrawn and the colours are the logo's own. The one exception is the 16/32/48px app icon, a pixel-grid head of the same cat drawn on the logo palette because the logo art does not survive at that size.

| File | Use |
|---|---|
| `kitty_logo.png` | Source logo (do not edit) |
| `kitti_screen.png` | UI direction reference only — its orange cat is a placeholder, never used |
| `logo/kitty-face.png`, `logo/kitty-wordmark.png` | Website header badge and desktop rail or compact header |
| `logo/kitty-cat.png` | Empty state illustration (cat on console, transparent) |
| `logo/kitty-head.png` | Top-bar icon, 16/32px app icon source |
| `logo/kitty-peek.png` | Onboarding tour card, Worlds empty state |
| `logo/kitty-lockup.png` | Full lockup for Settings › About / splash |
| `png/icon-{16,32,48,64,128,256,512,1024}.png`, `app-icon.icns` | App, window and Dock icons: logo cat-on-console on a rounded `#100b18` tile (64px+), pixel-grid head at 16/32/48px. Built by `python3 scripts/build-app-icon.py --skill <logo-design>`; see `docs/internal/DESKTOP-ICON.md` |
| `icon/kitty-icon*.svg`, `icon/web/*` | Icon sources and logo-design skill variants (app-icon, square, favicon, small cut) plus the web/PWA icon set |
| `pixel/*.svg`, `pixel/island.png` | Local pixel-art props (grass block, gamepad, bookshelf, crate) from `src/pixel-art.js` (`node scripts/build-pixel-art.cjs`) and the hero island still (`npx electron scripts/render-island-still.cjs`) |
| `mark-*.svg`, `lockup-*.svg`, `app-icon.svg` | Vector pixel redraws of the same cat for SVG-only contexts; no view uses them |

## Menu bar (tray) icons

`tray/tray-template.svg` and `tray/tray-warning-template.svg` are black-only silhouettes of the mark (cat head with headphones over the console; the warning variant cuts a "!" into the crate). macOS tints `*Template.png` files for light and dark menu bars, so they must stay single-colour with alpha.

```sh
cd tray
rsvg-convert -w 16 -h 16 tray-template.svg -o trayTemplate.png
rsvg-convert -w 32 -h 32 tray-template.svg -o trayTemplate@2x.png
rsvg-convert -w 16 -h 16 tray-warning-template.svg -o trayWarningTemplate.png
rsvg-convert -w 32 -h 32 tray-warning-template.svg -o trayWarningTemplate@2x.png
```
