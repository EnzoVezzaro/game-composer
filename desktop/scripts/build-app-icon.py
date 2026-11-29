#!/usr/bin/env python3
"""Build the Kitty desktop app icon set from the owner logo (logo-design skill, Assets mode).

    python3 desktop/scripts/build-app-icon.py --skill <path-to>/logo-design

Inputs : desktop/assets/brand/kitty-logo-transparent.png (owner logo, 1080x1080, transparent copy)
Outputs: desktop/assets/brand/icon/      skill variants (SVG) + web icon set
         desktop/assets/brand/png/icon-{16..1024}.png, desktop/assets/brand/app-icon.icns

Two drawings, as the skill asks for small sizes:
  * large tier (>= 64 px): the logo's own cat-on-console art, cut from the logo (no redraw),
    floating props removed, the console edge (hidden by the wordmark in the logo) faded into the ground;
  * small tier (16/32/48 px): a 16-unit pixel head of the same cat (ears, lime headphone cups,
    wink + lime eye, white muzzle, pink nose), drawn on the pixel grid so 16 and 32 px stay crisp.
Needs: Python 3 + Pillow + numpy, rsvg-convert (or another render_png.py backend), macOS iconutil.
"""
import argparse
import base64
import io
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.normpath(os.path.join(HERE, '..', 'assets', 'brand'))
ICON_DIR = os.path.join(BRAND, 'icon')
PNG_DIR = os.path.join(BRAND, 'png')
GROUND = '#100b18'  # the logo's own flat ground
TITLE = 'Kitty'

# Logo pixel boxes (x0, y0, x1, y1) of floating props that are not part of the cat/console mark.
PROPS = [(285, 380, 352, 492), (285, 310, 345, 362), (695, 316, 760, 382), (735, 382, 800, 448),
         (255, 530, 290, 570), (725, 525, 750, 560), (728, 566, 765, 606), (746, 455, 765, 535)]
MARK_BOX = (288, 222, 762, 606)  # cat head, paws and console top; the KITTY wordmark starts below
FADE_PX = 70

# Small-size cut: 16 x 13 pixel head on the logo palette (rim = the logo's purple rim light).
HEAD = [
    '.O............O.',
    '.OO..........OO.',
    '.OPO........OPO.',
    '.OPPOOOOOOOOPPO.',
    '.OFFFFFFFFFFFFO.',
    'GOFFFFFFFFFFFFOG',
    'GOFFDDFFFFEEFFOG',
    'GOFFFFFWWFEEFFOG',
    'GOFFFFWWWWFFFFOG',
    'GOFFFWWNNWWFFFOG',
    '.OFFWWDWWDWWFFO.',
    '..OFFWWDDWWFFO..',
    '...OOOOOOOOOO...',
]
PAL = {'O': '#7e62c8', 'F': '#40305a', 'P': '#f6759a', 'W': '#f4ece2', 'E': '#b9f53a',
       'D': '#1e1428', 'G': '#8fd62e', 'N': '#f6759a'}


def cut_mark(src):
    im = Image.open(src).convert('RGBA')
    draw = ImageDraw.Draw(im)
    for box in PROPS:
        draw.rectangle(box, fill=(0, 0, 0, 0))
    a = np.array(im.crop(MARK_BOX))
    h = a.shape[0]
    for i in range(FADE_PX):
        y = h - FADE_PX + i
        a[y, :, 3] = (a[y, :, 3] * (1 - (i + 1) / FADE_PX) ** 1.6).astype('uint8')
    return Image.fromarray(a)


def master_svg(mark):
    buf = io.BytesIO()
    mark.save(buf, 'PNG', optimize=True)
    w, h = mark.size
    data = base64.b64encode(buf.getvalue()).decode('ascii')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img"><title>{TITLE}</title>'
            f'<image width="{w}" height="{h}" href="data:image/png;base64,{data}"/></svg>\n')


def head_rects(dx=0, dy=0):
    out = []
    for y, row in enumerate(HEAD):
        x = 0
        while x < len(row):
            c = row[x]
            if c == '.':
                x += 1
                continue
            run = 1
            while x + run < len(row) and row[x + run] == c:
                run += 1
            out.append(f'<rect x="{x + dx}" y="{y + dy}" width="{run}" height="1" fill="{PAL[c]}"/>')
            x += run
    return ''.join(out)


def small_svg():
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 13" width="16" height="13" '
            f'shape-rendering="crispEdges" role="img"><title>{TITLE}</title>{head_rects()}</svg>\n')


def small_fav_svg():
    """Grid-aligned transparent 16 x 16 favicon (the skill's square_wrap pads by 2 % and goes off-grid)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" role="img">'
            f'<title>{TITLE}</title><g shape-rendering="crispEdges">{head_rects(0, 1)}</g></svg>\n')


def crisp(path):
    """square_wrap drops shape-rendering; put it back so 1-unit pixels do not show seams."""
    with open(path) as fh:
        txt = fh.read()
    txt = txt.replace('<g transform=', '<g shape-rendering="crispEdges" transform=', 1)
    with open(path, 'w') as fh:
        fh.write(txt)


def small_tile_svg():
    """Grid-aligned 16 x 16 tile: renders pixel-exact at 16, 32 and 48 px."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" role="img">'
            f'<title>{TITLE}</title><rect width="16" height="16" rx="3.5" fill="{GROUND}"/>'
            f'<g shape-rendering="crispEdges">{head_rects(0, 1)}</g></svg>\n')


def run(cmd):
    print('$', ' '.join(cmd))
    subprocess.run(cmd, check=True)


def render(skill, svg, png, size):
    run([sys.executable, os.path.join(skill, 'scripts', 'render_png.py'), svg, '-o', png, '--size', str(size)])


def mac_grid(tile_png, size):
    """macOS Big Sur grid: 824/1024 tile centred with a soft drop shadow on a transparent canvas."""
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    side = round(size * 824 / 1024)
    tile = Image.open(tile_png).convert('RGBA').resize((side, side), Image.LANCZOS)
    off = (size - side) // 2
    shadow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    alpha = tile.getchannel('A').point(lambda v: v * 0.45)
    shadow.paste((0, 0, 0, 255), (off, off + round(size * 10 / 1024)), alpha)
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(size * 14 / 1024)))
    canvas.alpha_composite(tile, (off, off))
    # hairline rim so the dark tile separates from a dark Dock/taskbar
    rim = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle((off, off, off + side - 1, off + side - 1), radius=side * 0.225,
                                          outline=(126, 98, 200, 90), width=max(1, round(size / 256)))
    canvas.alpha_composite(rim)
    return canvas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--skill', required=True, help='path to the logo-design skill folder')
    a = ap.parse_args()
    skill = os.path.abspath(a.skill)
    os.makedirs(ICON_DIR, exist_ok=True)

    master = os.path.join(ICON_DIR, 'kitty-icon.svg')
    small = os.path.join(ICON_DIR, 'kitty-icon-small.svg')
    tile16 = os.path.join(ICON_DIR, 'kitty-icon-tile-16.svg')
    with open(master, 'w') as fh:
        fh.write(master_svg(cut_mark(os.path.join(BRAND, 'kitty-logo-transparent.png'))))
    with open(small, 'w') as fh:
        fh.write(small_svg())
    with open(tile16, 'w') as fh:
        fh.write(small_tile_svg())

    ev = os.path.join(skill, 'scripts', 'export_variants.py')
    common = ['--title', TITLE, '--icon-bg', GROUND, '--icon-fg', 'keep']
    # Small-size cut: favicon + small app tile + full web/PWA icon set.
    run([sys.executable, ev, master, '--name', 'kitty-icon', '--only', 'favicon', 'app-icon',
         '--favicon-source', small, '--icon-scale', '0.72', '--optical-offset', '-0.02',
         '--web-icons', '--out-dir', ICON_DIR] + common)
    web = os.path.join(ICON_DIR, 'web')
    os.makedirs(web, exist_ok=True)
    for f in ['favicon.ico', 'favicon.svg', 'favicon-16.png', 'favicon-32.png', 'favicon-48.png',
              'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'maskable-512.png',
              'site.webmanifest', 'head-snippet.html']:
        shutil.move(os.path.join(ICON_DIR, f), os.path.join(web, f))
    os.replace(os.path.join(ICON_DIR, 'kitty-icon-app-icon.svg'), os.path.join(ICON_DIR, 'kitty-icon-app-icon-small.svg'))
    for f in ('kitty-icon-favicon.svg', 'kitty-icon-app-icon-small.svg'):
        crisp(os.path.join(ICON_DIR, f))
    # Small-size care: replace the off-grid favicon rasters with pixel-exact renders of the 16-unit head.
    fav16 = os.path.join(ICON_DIR, 'kitty-icon-favicon-16.svg')
    with open(fav16, 'w') as fh:
        fh.write(small_fav_svg())
    shutil.copy(fav16, os.path.join(web, 'favicon.svg'))
    for size in (16, 32, 48):
        render(skill, fav16, os.path.join(web, f'favicon-{size}.png'), size)
    run([sys.executable, os.path.join(skill, 'scripts', 'render_png.py'), fav16, '--ico',
         os.path.join(web, 'favicon.ico'), '--ico-sizes', '16', '32', '48'])
    # Large tier: the logo art itself on the logo-ground tile, optically nudged up.
    run([sys.executable, ev, master, '--name', 'kitty-icon', '--only', 'square', 'app-icon',
         '--icon-scale', '0.84', '--optical-offset', '0.01', '--out-dir', ICON_DIR] + common)

    os.makedirs(PNG_DIR, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        big = os.path.join(tmp, 'tile-big.png')
        render(skill, os.path.join(ICON_DIR, 'kitty-icon-app-icon.svg'), big, 1024)
        for size in (16, 32, 48):
            render(skill, tile16, os.path.join(PNG_DIR, f'icon-{size}.png'), size)
        for size in (64, 128, 256, 512, 1024):
            mac_grid(big, size).save(os.path.join(PNG_DIR, f'icon-{size}.png'), optimize=True)

        iconset = os.path.join(tmp, 'kitty.iconset')
        os.makedirs(iconset)
        for name, size in [('icon_16x16.png', 16), ('icon_16x16@2x.png', 32), ('icon_32x32.png', 32),
                           ('icon_32x32@2x.png', 64), ('icon_128x128.png', 128), ('icon_128x128@2x.png', 256),
                           ('icon_256x256.png', 256), ('icon_256x256@2x.png', 512), ('icon_512x512.png', 512),
                           ('icon_512x512@2x.png', 1024)]:
            shutil.copy(os.path.join(PNG_DIR, f'icon-{size}.png'), os.path.join(iconset, name))
        run(['iconutil', '-c', 'icns', iconset, '-o', os.path.join(BRAND, 'app-icon.icns')])
    print('done')


if __name__ == '__main__':
    main()
