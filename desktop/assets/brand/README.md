# Game Composer brand mark

A fox dropping into a game crate. The crate front carries a d-pad and two face buttons, so the box reads as "games", not shipping. The fox was chosen because it is quick, curious and a long-standing game-mascot shape, and its two triangle ears survive at 16 px, where most animal silhouettes turn into a blob. The mark is original: the shapes, palette and wordmark are not derived from any other brand.

| File | Use |
|---|---|
| `mark-light.svg` | Mark on light backgrounds (dark green crate) |
| `mark-dark.svg` | Mark on dark backgrounds (lime crate); used in the app header |
| `lockup-light.svg`, `lockup-dark.svg` | Mark + "Game Composer" wordmark, horizontal |
| `mark-small.svg` | Simplified tile for 16–32 px (no inner ears, no controls, larger eyes) |
| `app-icon.svg` | App icon tile, source for 48–1024 px |
| `png/icon-{16,32,48,64,128,256,512,1024}.png` | Raster icon set; 16/32 come from `mark-small.svg` |
| `app-icon.icns` | macOS icon set built with `iconutil` |

Palette: fox `#EE7A30` / `#F28C45`, cheeks `#FFF4E8`, inner ears `#FFE1C4`, crate dark `#1F3B2B`, crate lime `#B0F078`, tile `#14201A`.

The wordmark is live SVG text in a system sans stack (Inter, -apple-system, Segoe UI, Helvetica, Arial), weight 700. Convert it to outlines before using the lockup outside a browser or an SVG renderer with those fonts.

Rebuild the rasters after editing an SVG:

```sh
for s in 16 32; do rsvg-convert -w $s -h $s mark-small.svg -o png/icon-$s.png; done
for s in 48 64 128 256 512 1024; do rsvg-convert -w $s -h $s app-icon.svg -o png/icon-$s.png; done
```
