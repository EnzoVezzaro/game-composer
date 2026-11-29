#!/usr/bin/env python3
"""Build the README art in docs/readme/.

- hero.png        static banner: the real Kitty lockup (desktop/assets/brand/logo/kitty-lockup-alpha.png)
                  over a dark voxel/pixel backdrop drawn here. The logo itself is never redrawn.
- strip.svg       animated voxel strip with a terminal line (CSS motion, off under prefers-reduced-motion).
- pipeline.svg    animated "how it works" diagram (manifest -> Python validation -> Kiri -> player).

Needs: python3, rsvg-convert, magick (ImageMagick 7) and pngquant.
Run from the repo root:  python3 docs/readme/build-readme-assets.py
Output is deterministic (fixed random seed).
"""
from __future__ import annotations

import random
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "readme"
LOGO = ROOT / "desktop" / "assets" / "brand" / "logo" / "kitty-lockup-alpha.png"

# Palette sampled from kitty_logo.png and the app icon tile.
BG = "#100b18"
BG2 = "#1a1226"
GRID = "#211833"
INK = "#f3eee4"
MUTED = "#a99fbd"
LIME = "#b6f03c"
CUBES = [  # (top, left, right)
    ("#b6f03c", "#86c22a", "#5f8f1c"),  # lime
    ("#57b8ff", "#3a8ad6", "#2a64a0"),  # blue
    ("#a77bff", "#7d55d6", "#5a3aa3"),  # purple
    ("#43e0c2", "#2fb299", "#218272"),  # mint
    ("#ff8fb8", "#d66b93", "#a34d6f"),  # pink (ear colour)
]
GRASS = ("#7cc93a", "#8a5a3b", "#6b4329")
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"


def cube(x: float, y: float, s: float, colors: tuple[str, str, str], extra: str = "") -> str:
    """Isometric cube; (x, y) is the top vertex, s is the edge length."""
    t, l, r = colors
    h = s * 0.5
    top = f"{x},{y} {x + s},{y + h} {x},{y + s} {x - s},{y + h}"
    left = f"{x - s},{y + h} {x},{y + s} {x},{y + 2 * s} {x - s},{y + s + h}"
    right = f"{x + s},{y + h} {x},{y + s} {x},{y + 2 * s} {x + s},{y + s + h}"
    return (
        f'<g{extra}><polygon points="{top}" fill="{t}"/>'
        f'<polygon points="{left}" fill="{l}"/><polygon points="{right}" fill="{r}"/></g>'
    )


def grass_cube(x: float, y: float, s: float) -> str:
    g, d, dd = GRASS
    h = s * 0.5
    out = cube(x, y, s, (g, d, dd))
    # grass lip on the side faces
    out += f'<polygon points="{x - s},{y + h} {x},{y + s} {x},{y + s + s * 0.28} {x - s},{y + h + s * 0.28}" fill="#68b52f"/>'
    out += f'<polygon points="{x + s},{y + h} {x},{y + s} {x},{y + s + s * 0.28} {x + s},{y + h + s * 0.28}" fill="#4f9a22"/>'
    return out


def hero_backdrop(w: int, h: int) -> str:
    rnd = random.Random(201)
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="crispEdges">',
        f'<defs><radialGradient id="glow" cx="50%" cy="46%" r="46%"><stop offset="0" stop-color="#2b1f45"/>'
        f'<stop offset="1" stop-color="{BG}"/></radialGradient></defs>',
        f'<rect width="{w}" height="{h}" fill="url(#glow)"/>',
    ]
    for gx in range(0, w, 16):
        parts.append(f'<rect x="{gx}" y="0" width="1" height="{h}" fill="{GRID}" opacity=".55"/>')
    for gy in range(0, h, 16):
        parts.append(f'<rect x="0" y="{gy}" width="{w}" height="1" fill="{GRID}" opacity=".55"/>')
    for _ in range(90):  # pixel stars, kept off the logo column
        sx = rnd.randrange(0, w // 8) * 8
        if w * 0.3 < sx < w * 0.7:
            continue
        sy = rnd.randrange(0, int(h * 0.7) // 8) * 8
        c = rnd.choice([INK, LIME, "#57b8ff", "#a77bff"])
        parts.append(f'<rect x="{sx}" y="{sy}" width="4" height="4" fill="{c}" opacity="{rnd.choice([.35, .55, .8])}"/>')
    placed = [(150, 120, 30, 0), (250, 230, 18, 1), (95, 300, 14, 2), (330, 90, 12, 3),
              (w - 160, 110, 28, 1), (w - 270, 220, 16, 0), (w - 110, 290, 18, 4), (w - 330, 70, 11, 2),
              (200, 400, 10, 3), (w - 220, 400, 10, 0)]
    for x, y, s, ci in placed:
        parts.append(cube(x, y, s, CUBES[ci]))
    # voxel ground row
    s = 22
    for i, x in enumerate(range(-s, w + 2 * s, 2 * s)):
        parts.append(grass_cube(x, h - 62 + (i % 2) * 0, s))
    parts.append("</svg>")
    return "".join(parts)


def build_hero() -> None:
    w, h = 1280, 560
    with tempfile.TemporaryDirectory() as tmp:
        tmpd = Path(tmp)
        (tmpd / "bg.svg").write_text(hero_backdrop(w, h))
        subprocess.run(["rsvg-convert", str(tmpd / "bg.svg"), "-o", str(tmpd / "bg.png")], check=True)
        subprocess.run([
            "magick", str(tmpd / "bg.png"),
            "(", str(LOGO), "-resize", "x430", ")",
            "-gravity", "north", "-geometry", "+0+30", "-composite",
            str(tmpd / "hero-full.png"),
        ], check=True)
        subprocess.run(["pngquant", "--force", "--quality", "70-92", "--output", str(OUT / "hero.png"),
                        str(tmpd / "hero-full.png")], check=True)


STRIP_CSS = """
.bob{animation:bob 3.2s ease-in-out infinite;transform-box:fill-box}
.d1{animation-delay:-.4s}.d2{animation-delay:-.9s}.d3{animation-delay:-1.5s}.d4{animation-delay:-2.1s}.d5{animation-delay:-2.7s}
.tw{animation:tw 2.4s steps(2) infinite}.t1{animation-delay:-.6s}.t2{animation-delay:-1.2s}.t3{animation-delay:-1.8s}
.type{animation:type 7s steps(14) infinite}
.out{animation:out 7s linear infinite}
.cur{animation:mv 7s steps(14) infinite,blink 1s steps(1) infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes tw{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes type{0%{width:0}30%,100%{width:172px}}
@keyframes mv{0%{transform:translateX(-172px)}30%,100%{transform:translateX(0)}}
@keyframes out{0%,34%{opacity:0}40%,92%{opacity:1}100%{opacity:0}}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.bob,.tw,.type,.out,.cur{animation:none}.type{width:172px}.out{opacity:1}.cur{transform:none}}
"""


def build_strip() -> None:
    w, h = 1280, 132
    rnd = random.Random(7)
    p = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" '
        f'aria-label="Voxel cubes floating above a terminal line: gamecompose up, manifest valid, Kiri sandbox up, player on 127.0.0.1">',
        f"<style>{STRIP_CSS}</style>",
        '<defs><clipPath id="c"><rect width="1280" height="132" rx="14"/></clipPath>'
        '<clipPath id="typeclip"><rect class="type" x="0" y="0" width="172" height="132"/></clipPath></defs>',
        f'<g clip-path="url(#c)"><rect width="{w}" height="{h}" fill="{BG}"/>',
    ]
    for gx in range(0, w, 16):
        p.append(f'<rect x="{gx}" y="0" width="1" height="{h}" fill="{GRID}" opacity=".5"/>')
    for i in range(26):
        sx, sy = rnd.randrange(720 // 8, w // 8) * 8, rnd.randrange(1, h // 8 - 1) * 8
        p.append(f'<rect class="tw t{i % 4}" x="{sx}" y="{sy}" width="4" height="4" fill="{rnd.choice([INK, LIME, "#57b8ff"])}"/>')
    # cubes on the right half
    for i, (x, s) in enumerate([(800, 16), (880, 22), (968, 14), (1040, 20), (1120, 16), (1196, 24)]):
        p.append(cube(x, 44 - s * 0.4, s, CUBES[i % len(CUBES)], f' class="bob d{i % 6}"'))
    # terminal line
    p.append(f'<g font-family="{MONO}" font-size="20">')
    p.append(f'<text x="40" y="58" fill="{LIME}">$</text>')
    p.append(f'<g transform="translate(64 0)"><g clip-path="url(#typeclip)"><text x="0" y="58" fill="{INK}">gamecompose up</text></g>'
             f'<text class="out" x="0" y="92" fill="{MUTED}" font-size="16">manifest ok · sha-256 ok · kiri sandbox up · player 127.0.0.1</text></g>')
    p.append(f'<rect class="cur" x="236" y="42" width="11" height="20" fill="{LIME}"/>')
    p.append("</g></g></svg>")
    (OUT / "strip.svg").write_text("".join(p))


PIPE_CSS = """
.pkt{animation:run 6s linear infinite}
.p2{animation-delay:-2s}.p3{animation-delay:-4s}
.pulse{animation:pulse 2s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes run{0%{transform:translateX(0);opacity:0}6%{opacity:1}94%{opacity:1}100%{transform:translateX(930px);opacity:0}}
@keyframes pulse{0%,100%{opacity:.55}50%{opacity:1}}
@media (prefers-reduced-motion: reduce){.pkt,.pulse{animation:none}.pkt{opacity:0}}
"""


def build_pipeline() -> None:
    w, h = 1280, 320
    steps = [
        ("gamecomposer.yml", "one manifest", "desktop · CLI · SDK"),
        ("Python validator", "JSON Schema, paths", "SHA-256 per asset"),
        ("Kiri runtime", "Linux sandbox", "no Docker daemon"),
        ("Kitty player", "127.0.0.1 only", "overlay · saves · pad"),
    ]
    p = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" '
        f'aria-label="How Kitty works: gamecomposer.yml goes to the Python validator, then the Kiri runtime starts a Linux sandbox, then the Kitty player opens on 127.0.0.1">',
        f"<style>{PIPE_CSS}</style>",
        f'<rect width="{w}" height="{h}" rx="16" fill="{BG}"/>',
    ]
    for gx in range(0, w, 16):
        p.append(f'<rect x="{gx}" y="8" width="1" height="{h - 16}" fill="{GRID}" opacity=".45"/>')
    box_w, box_h, gap, x0, y0 = 250, 150, 60, 55, 92
    rail_y = y0 + box_h / 2
    p.append(f'<rect x="{x0 + box_w / 2}" y="{rail_y - 2}" width="{3 * (box_w + gap)}" height="4" fill="#2e2442"/>')
    for k in range(3):  # dashed pixel rail between boxes
        sx = x0 + box_w + k * (box_w + gap)
        for dx in range(6, gap - 4, 12):
            p.append(f'<rect class="pulse" x="{sx + dx}" y="{rail_y - 3}" width="6" height="6" fill="{LIME}"/>')
    for cls in ("", " p2", " p3"):
        p.append(f'<g class="pkt{cls}">' + cube(x0 + box_w / 2, rail_y - 10, 8, CUBES[0]) + "</g>")
    for i, (title, l1, l2) in enumerate(steps):
        bx = x0 + i * (box_w + gap)
        top, left, _ = CUBES[i]
        p.append(f'<rect x="{bx + 6}" y="{y0 + 6}" width="{box_w}" height="{box_h}" fill="#07050b"/>')
        p.append(f'<rect x="{bx}" y="{y0}" width="{box_w}" height="{box_h}" fill="{BG2}" stroke="{top}" stroke-width="3"/>')
        p.append(f'<rect x="{bx}" y="{y0}" width="{box_w}" height="10" fill="{top}"/>')
        p.append(cube(bx + 36, y0 + 30, 14, CUBES[i]))
        p.append(f'<text x="{bx + 64}" y="{y0 + 58}" font-family="{MONO}" font-size="12" fill="{MUTED}">0{i + 1}</text>')
        p.append(f'<text x="{bx + 22}" y="{y0 + 96}" font-family="{MONO}" font-size="19" font-weight="700" fill="{INK}">{title}</text>')
        p.append(f'<text x="{bx + 22}" y="{y0 + 120}" font-family="{MONO}" font-size="14" fill="{MUTED}">{l1}</text>')
        p.append(f'<text x="{bx + 22}" y="{y0 + 139}" font-family="{MONO}" font-size="14" fill="{MUTED}">{l2}</text>')
    p.append(f'<text x="{x0}" y="56" font-family="{MONO}" font-size="16" fill="{LIME}">// how a session starts</text>')
    p.append(f'<text x="{x0}" y="{h - 34}" font-family="{MONO}" font-size="14" fill="{MUTED}">'
             'a bad digest, path or schema error stops the launch before Kiri runs anything</text>')
    p.append("</svg>")
    (OUT / "pipeline.svg").write_text("".join(p))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build_hero()
    build_strip()
    build_pipeline()
    for f in ("hero.png", "strip.svg", "pipeline.svg"):
        print(f, (OUT / f).stat().st_size, "bytes")
