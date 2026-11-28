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

The wordmark is live SVG text in a system sans stack (Inter, -apple-system, Segoe UI, Helvetica, Arial), weight 700. Convert it to outlines before using the lockup outside a browser or an SVG renderer with those fonts.

Rebuild the rasters after editing an SVG:

```sh
for s in 16 32; do rsvg-convert -w $s -h $s mark-small.svg -o png/icon-$s.png; done
for s in 48 64 128 256 512 1024; do rsvg-convert -w $s -h $s app-icon.svg -o png/icon-$s.png; done
```

## Menu bar (tray) icons

`tray/tray-template.svg` and `tray/tray-warning-template.svg` are black-only silhouettes of the mark (fox head with eye cut-outs over the crate; the warning variant cuts a "!" into the crate). macOS tints `*Template.png` files for light and dark menu bars, so they must stay single-colour with alpha.

```sh
cd tray
rsvg-convert -w 16 -h 16 tray-template.svg -o trayTemplate.png
rsvg-convert -w 32 -h 32 tray-template.svg -o trayTemplate@2x.png
rsvg-convert -w 16 -h 16 tray-warning-template.svg -o trayWarningTemplate.png
rsvg-convert -w 32 -h 32 tray-warning-template.svg -o trayWarningTemplate@2x.png
```
