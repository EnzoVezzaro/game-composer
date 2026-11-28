"""Analyse real-game NES canvas frames captured by run.js.

Reads tests/e2e-nes-real/artifacts/sessions.json and writes analysis.json next
to it. Pillow is used only to decode PNGs; no image is generated or altered.
"""
import hashlib
import json
from collections import Counter
from pathlib import Path

from PIL import Image, ImageChops

REPO = Path(__file__).resolve().parents[2]
ART = REPO / 'tests' / 'e2e-nes-real' / 'artifacts'


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def open_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    pixels = list(im.getdata())
    counter = Counter(pixels)
    downsample = Counter(p for i, p in enumerate(pixels) if (i % w) % 4 == 0 and (i // w) % 4 == 0)
    return im, {
        'sha256': digest(path),
        'width': w, 'height': h,
        'distinctColorsExact': len(counter),
        'distinctColorsDownsample4': len(downsample),
        'topColors': [{'rgb': list(rgb), 'pixels': n} for rgb, n in counter.most_common(6)],
    }


def diff_stats(a, b):
    d = ImageChops.difference(a, b)
    pixels = list(d.getdata())
    changed = sum(1 for p in pixels if p != (0, 0, 0))
    bbox = d.getbbox()
    area = None
    if bbox:
        area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
    return {
        'changedPixels': changed,
        'totalPixels': len(pixels),
        'changedFraction': round(changed / len(pixels), 6),
        'diffBoundingBox': list(bbox) if bbox else None,
        'diffBoundingBoxArea': area,
        'diffBoundingBoxAreaFraction': round(area / len(pixels), 6) if area is not None else 0,
    }


def main():
    data = json.loads((ART / 'sessions.json').read_text())
    out = {
        'sourceSessionsSha256': digest(ART / 'sessions.json'),
        'method': ('Pillow decode of canvas-element screenshots and raw intrinsic canvas PNGs; '
                   'exact and 4px-downsampled distinct-colour counts; exact-RGB consecutive diffs'),
        'sessions': [],
    }
    for session in data['sessions']:
        frames = []
        element_images = []
        raw_images = []
        for frame in session['frames']:
            elem_path = REPO / frame['screenshotFile']
            raw_path = REPO / frame['rawCanvasFile']
            elem_im, elem_stats = open_stats(elem_path)
            raw_im, raw_stats = open_stats(raw_path)
            element_images.append(elem_im)
            raw_images.append(raw_im)
            frames.append({
                'index': frame['index'], 'label': frame['label'], 'action': frame['action'],
                'capturedStartIso': frame['capturedStartIso'],
                'msSincePlaying': frame['msSincePlaying'],
                'elementScreenshotSha256': elem_stats['sha256'],
                'elementScreenshotMatchesSessionsJson': elem_stats['sha256'] == frame['elementScreenshot']['sha256'],
                'elementScreenshotDimensions': [elem_stats['width'], elem_stats['height']],
                'elementDistinctColorsExact': elem_stats['distinctColorsExact'],
                'elementDistinctColorsDownsample4': elem_stats['distinctColorsDownsample4'],
                'elementTopColors': elem_stats['topColors'],
                'rawCanvasPngSha256': raw_stats['sha256'],
                'rawCanvasPngMatchesSessionsJson': raw_stats['sha256'] == frame['rawCanvasPng']['sha256'],
                'rawCanvasDimensions': [raw_stats['width'], raw_stats['height']],
                'rawDistinctColorsExact': raw_stats['distinctColorsExact'],
                'rawDistinctColorsDownsample4': raw_stats['distinctColorsDownsample4'],
                'rawTopColors': raw_stats['topColors'],
                'liveCanvasDownsampleColors': frame['liveCanvas']['distinctColorsDownsample4'],
                'liveCanvasExactColors': frame['liveCanvas']['distinctColorsExact'],
            })
        raw_diffs = []
        element_diffs = []
        for i in range(1, len(frames)):
            for target, images in ((raw_diffs, raw_images), (element_diffs, element_images)):
                ds = diff_stats(images[i - 1], images[i])
                ds['from'] = frames[i - 1]['label']
                ds['to'] = frames[i]['label']
                ds['inputWindow'] = bool(frames[i]['action']['press'] or frames[i]['action']['down'] or frames[i]['action']['up'])
                target.append(ds)
        raw_counts = [f['rawDistinctColorsExact'] for f in frames]
        down_counts = [f['rawDistinctColorsDownsample4'] for f in frames]
        input_diffs = [d for d in raw_diffs if d['inputWindow'] and d['changedPixels'] > 0]
        out['sessions'].append({
            'session': session['session'],
            'counts': session['counts'],
            'canvasInfo': session['canvasInfo'],
            'observedKeyEvents': [
                k for k in session['observedKeys'] if k['type'] in ('keydown', 'keyup')
            ],
            'jsnesButtonCalls': session.get('buttonCalls', []),
            'frames': frames,
            'consecutiveRawCanvasDiffs': raw_diffs,
            'consecutiveElementScreenshotDiffs': element_diffs,
            'rawCanvasDistinctColors': {
                'minExact': min(raw_counts), 'maxExact': max(raw_counts),
                'minDownsample4': min(down_counts), 'maxDownsample4': max(down_counts),
                'allFramesSingleFill': all(c <= 2 for c in raw_counts),
            },
            'inputWindowRawDiffsWithChanges': len(input_diffs),
            'largestInputWindowRawDiff': max(input_diffs, key=lambda d: d['changedPixels']) if input_diffs else None,
            'nonzeroRawDiffs': sum(1 for d in raw_diffs if d['changedPixels'] > 0),
            'zeroRawDiffs': [d['to'] for d in raw_diffs if d['changedPixels'] == 0],
        })
    (ART / 'analysis.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps({
        'analysis': str(ART / 'analysis.json'),
        'sessions': [{
            'session': s['session'],
            'rawColors': s['rawCanvasDistinctColors'],
            'nonzeroRawDiffs': s['nonzeroRawDiffs'],
            'inputWindowRawDiffsWithChanges': s['inputWindowRawDiffsWithChanges'],
            'largestInputWindowRawDiff': s['largestInputWindowRawDiff'],
            'zeroRawDiffs': s['zeroRawDiffs'],
            'counts': s['counts'],
        } for s in out['sessions']],
    }, indent=2))


if __name__ == '__main__':
    main()
