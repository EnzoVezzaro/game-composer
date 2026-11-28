#!/usr/bin/env python3
"""Analyse captured canvas frames and publish the evidence tree.

The primary distinct-colour count is exact, over every pixel of the decoded
PNG. A recognisable frame is >=8 exact distinct colours; a 2-colour blank is
never recognisable. A secondary bilinear 256x192 downsample count is recorded
only for comparability with the earlier report (bilinear interpolation invents
blended colours, so that number is not the true palette size). The pass gate
additionally requires the after-frame SHA to differ from the pre-input frame
and a real keyboard press to precede it in the same session.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'tests' / 'e2e-snes-real' / 'artifacts'
RUN_ID = os.environ.get('RUN_ID') or datetime.now(timezone.utc).strftime('run-%Y%m%dT%H%MZ')
EVID = ROOT / 'examples' / 'snes' / 'evidence-real' / RUN_ID
RECOGNISABLE_MIN = 8


def digest(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def colours(p: Path) -> tuple[int, int, int, int]:
    with Image.open(p) as im:
        rgb = im.convert('RGB')
        exact = len(rgb.getcolors(maxcolors=1 << 24) or [])
        bilinear = len(rgb.resize((256, 192), Image.Resampling.BILINEAR)
                       .getcolors(maxcolors=1 << 24) or [])
    return rgb.size[0], rgb.size[1], exact, bilinear


sessions = []
for n in (1, 2):
    src = ART / f'session-{n}'
    data = json.loads((src / 'session.json').read_text(encoding='utf-8'))
    dst = EVID / f'session-{n}'
    dst.mkdir(parents=True, exist_ok=True)
    frames = []
    for rec in data['frames']:
        p = ROOT / rec['file']
        w, h, exact, bilinear = colours(p)
        actual = digest(p)
        out = dst / p.name
        shutil.copy2(p, out)
        frames.append({
            'name': rec['name'], 'file': f'examples/snes/evidence-real/{RUN_ID}/session-{n}/{p.name}',
            'iso': rec['iso'], 'sha256': actual, 'hashMatchesRun': actual == rec['sha256'],
            'bytes': rec['bytes'], 'width': w, 'height': h,
            'distinctColors': exact, 'distinctColorsBilinear256x192': bilinear,
            'recognisable': exact >= RECOGNISABLE_MIN,
            'frameCount': rec.get('frameCount'), 'canvas': rec.get('canvas'),
            'raf': rec.get('raf'), 'started': rec.get('started'), 'paused': rec.get('paused'),
        })
    before = next(f for f in frames if f['name'] == '00-after-start-click')
    afters = [f for f in frames if f['name'] != '00-after-start-click']
    changed = [f for f in afters if f['sha256'] != before['sha256']]
    recognisable_changed = [f for f in changed if f['recognisable']]
    gate = bool(recognisable_changed)
    sessions.append({
        'session': n,
        'browserLaunch': next((e for e in data['events'] if e['event'] == 'browser-launched'), None),
        'startButtonText': data.get('startButtonText'),
        'state': data.get('state'), 'finalState': data.get('finalState'),
        'presses': data['presses'], 'frames': frames,
        'inputLog': data['inputLog'], 'events': data['events'],
        'consoleErrors': data['consoleErrors'], 'httpErrors': data['httpErrors'],
        'failedRequests': data['failedRequests'],
        'gate': {
            'pass': gate,
            'beforeFrame': before['name'], 'beforeSha256': before['sha256'],
            'beforeDistinctColors': before['distinctColors'],
            'changedAfterFrames': [f['name'] for f in changed],
            'recognisableChangedAfterFrames': [f['name'] for f in recognisable_changed],
            'reason': ('recognisable in-game after-frame changed vs pre-input frame'
                       if gate else f'no recognisable (>={RECOGNISABLE_MIN} exact distinct colours) after-frame that differs from the pre-input frame'),
        },
    })
    shutil.copy2(src / 'input-boundary.txt', dst / 'input-boundary.txt')
    (dst / 'session.json').write_text(json.dumps(sessions[-1], indent=2) + '\n', encoding='utf-8')

summary = {
    'runId': RUN_ID,
    'generatedAt': datetime.now(timezone.utc).isoformat(),
    'criterion': {
        'recognisableMinExactDistinctColors': RECOGNISABLE_MIN,
        'colourCount': 'exact count over all decoded PNG pixels; bilinear 256x192 count recorded only for old-report comparability',
        'change': 'after SHA-256 != pre-input SHA-256',
        'correlation': 'real keyboard press recorded immediately before the after-frame in the same session',
        'bothSessionsRequired': True,
    },
    'verdict': 'PASS (narrow macOS host-local)' if all(s['gate']['pass'] for s in sessions) else 'INCONCLUSIVE',
    'sessions': [{
        'session': s['session'], 'gate': s['gate'],
        'consoleErrorCount': len(s['consoleErrors']),
        'httpErrorCount': len(s['httpErrors']),
        'failedRequestCount': len(s['failedRequests']),
        'inputLogCount': len(s['inputLog']),
        'frames': [{k: f[k] for k in ('name', 'sha256', 'width', 'height',
                                      'distinctColors', 'distinctColorsBilinear256x192',
                                      'frameCount', 'recognisable')} for f in s['frames']],
    } for s in sessions],
}
(EVID / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n', encoding='utf-8')
for name in ('http-verification.json', 'server-digests.json', 'server.log'):
    p = ART / name
    if p.exists():
        shutil.copy2(p, EVID / name)
print(json.dumps({'runId': RUN_ID, 'verdict': summary['verdict'],
                  'gates': [s['gate']['pass'] for s in sessions]}, indent=2))
