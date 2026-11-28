"""Analyse the canvas-element frames captured by run.js.

Reads tests/e2e-nes-game/artifacts/sessions.json, writes
tests/e2e-nes-game/artifacts/analysis.json. Uses Pillow only to decode the
PNGs; no image is generated or altered.
"""
import hashlib
import json
from collections import Counter
from pathlib import Path

from PIL import Image, ImageChops

REPO = Path(__file__).resolve().parents[2]
ART = REPO / 'tests' / 'e2e-nes-game' / 'artifacts'


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def frame_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = list(im.get_flattened_data())
    counter = Counter(px)
    # Strip the CSS border/background; keep the canvas interior only.
    inset = 6
    interior = im.crop((inset, inset, w - inset, h - inset))
    icounter = Counter(interior.get_flattened_data())
    # Locate the dominant non-black, non-page-background fill and crop exactly
    # to it: that is the actual emulated picture, with no CSS chrome at all.
    page_bg = (23, 27, 35)
    fill, fill_count = max(
        ((c, n) for c, n in counter.items() if c not in ((0, 0, 0), page_bg)),
        key=lambda item: item[1],
    )
    fill_px = im.load()
    xs, ys = [], []
    for y in range(h):
        for x in range(w):
            if fill_px[x, y] == fill:
                xs.append(x)
                ys.append(y)
    box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
    content = im.crop(box)
    ccounter = Counter(content.get_flattened_data())
    return {
        'sha256': digest(path),
        'dimensions': {'width': w, 'height': h},
        'fullDistinctColors': len(counter),
        'interiorDistinctColors': len(icounter),
        'interiorTopColors': [
            {'rgb': list(rgb), 'pixels': n, 'fraction': round(n / (interior.width * interior.height), 5)}
            for rgb, n in icounter.most_common(4)
        ],
        'canvasContentBox': list(box),
        'canvasContentPixels': fill_count,
        'canvasContentDistinctColors': len(ccounter),
        'canvasContentColors': [{'rgb': list(rgb), 'pixels': n} for rgb, n in ccounter.most_common(4)],
        '_image': im,
        '_interior': interior,
    }


def diff_stats(a, b):
    d = ImageChops.difference(a, b)
    bbox = d.getbbox()
    pixels = list(d.get_flattened_data())
    changed = sum(1 for p in pixels if p != (0, 0, 0))
    return {
        'changedPixels': changed,
        'totalPixels': len(pixels),
        'changedFraction': round(changed / len(pixels), 6),
        'diffBoundingBox': list(bbox) if bbox else None,
    }


def main():
    data = json.loads((ART / 'sessions.json').read_text())
    out = {
        'sourceSessionsSha256': digest(ART / 'sessions.json'),
        'method': 'PNG element screenshots decoded with Pillow; full-frame and interior (6px inset, excludes CSS border) colour counts; exact-RGB consecutive diffs',
        'sessions': [],
    }
    for session in data['sessions']:
        frames = []
        images = []
        for frame in session['frames']:
            p = REPO / frame['file']
            st = frame_stats(p)
            images.append(st.pop('_image'))
            frames.append({
                'index': frame['index'], 'label': frame['label'],
                'capturedStartIso': frame['capturedStartIso'],
                'msSincePlaying': frame['msSincePlaying'],
                'screenshotSha256': st['sha256'],
                'screenshotMatchesSessionsJson': st['sha256'] == frame['screenshot']['sha256'],
                **{k: v for k, v in st.items() if not k.startswith('_')},
            })
        diffs = []
        for i in range(1, len(images)):
            ds = diff_stats(images[i - 1], images[i])
            ds['from'] = frames[i - 1]['label']
            ds['to'] = frames[i]['label']
            ds['inputWindow'] = (
                'enter' in frames[i]['label'] or 'arrowdown' in frames[i]['label'] or 'x-' in frames[i]['label']
            )
            diffs.append(ds)
        interiors = [frame_stats(REPO / f['file'])['_interior'] for f in session['frames']]
        interior_diffs = []
        for i in range(1, len(interiors)):
            ds = diff_stats(interiors[i - 1], interiors[i])
            ds['from'] = frames[i - 1]['label']
            ds['to'] = frames[i]['label']
            interior_diffs.append(ds)
        out['sessions'].append({
            'session': session['session'],
            'counts': session['counts'],
            'canvasInfo': session['canvasInfo'],
            'frames': frames,
            'consecutiveFullFrameDiffs': diffs,
            'consecutiveInteriorDiffs': interior_diffs,
            'maxInteriorDistinctColors': max(f['interiorDistinctColors'] for f in frames),
            'allFramesSingleInteriorColor': all(f['interiorDistinctColors'] == 1 for f in frames),
            'maxCanvasContentDistinctColors': max(f['canvasContentDistinctColors'] for f in frames),
            'allFramesSingleCanvasContentColor': all(f['canvasContentDistinctColors'] == 1 for f in frames),
            'zeroDiffTransitions': [d['to'] for d in interior_diffs if d['changedPixels'] == 0],
        })
    (ART / 'analysis.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps({
        'analysis': str(ART / 'analysis.json'),
        'sessions': [{
            'session': s['session'],
            'maxInteriorDistinctColors': s['maxInteriorDistinctColors'],
            'allFramesSingleInteriorColor': s['allFramesSingleInteriorColor'],
            'maxCanvasContentDistinctColors': s['maxCanvasContentDistinctColors'],
            'allFramesSingleCanvasContentColor': s['allFramesSingleCanvasContentColor'],
            'zeroDiffTransitions': s['zeroDiffTransitions'],
            'counts': s['counts'],
        } for s in out['sessions']],
    }, indent=2))


if __name__ == '__main__':
    main()
