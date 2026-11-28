# Kitty brand assets

The mark pairs a cat with a game crate. Its ears, face, and crate controls keep the silhouette recognizable at small sizes; the cat silhouette also works in monochrome.

| File | Use |
|---|---|
| `mark-light.svg` / `mark-dark.svg` | Cat and game crate for light / dark backgrounds |
| `lockup-light.svg` / `lockup-dark.svg` | Mark with Kitty wordmark |
| `mark-small.svg` | Simplified high-contrast mark for small sizes |
| `app-icon.svg` | Dark app tile source |
| `png/icon-{16,32,48,64,128,256,512,1024}.png` | Raster icon set |
| `app-icon.icns` | macOS icon set |

The wordmark remains live SVG text in a system sans stack. Convert it to outlines before using the lockup outside an SVG renderer with those fonts.

Rebuild PNGs with `rsvg-convert`; rebuild the ICNS from the PNG sources with `iconutil` on macOS.
