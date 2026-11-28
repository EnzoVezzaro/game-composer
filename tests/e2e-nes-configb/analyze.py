"""Analyse CONFIG B canvas frames and apply explicit, honest PASS gates.

Reads tests/e2e-nes-configb/artifacts/{manifest-validation,http-verification,sessions}.json
and the canvas-only PNGs under examples/nes/evidence-configb/session-{1,2}/.
Writes analysis.json and gate-assessment.json next to them. Pillow is used only
to decode PNGs; no image is generated or altered.
"""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

from PIL import Image, ImageChops

REPO = Path(__file__).resolve().parents[2]
ART = REPO / 'tests' / 'e2e-nes-configb' / 'artifacts'

KNOWN = {
    'serve.py': '6f96b09713208e747e31bddd1021469800cb2e1b03907ba76946c5e0eb9414d1',
    'player.html': '757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97',
    'jsnes.min.js': '574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e',
    'JSNES-LICENSE': '530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a',
    'table_tennis_v1.0.nes': '05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3',
}


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def open_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    pixels = list(im.getdata())
    counter = Counter(pixels)
    downsample = Counter(
        p for i, p in enumerate(pixels)
        if (i % w) % 4 == 0 and (i // w) % 4 == 0
    )
    return im, {
        'sha256': digest(path), 'width': w, 'height': h,
        'distinctColorsExact': len(counter),
        'distinctColorsDownsample4': len(downsample),
        'topColors': [{'rgb': list(rgb), 'pixels': n} for rgb, n in counter.most_common(6)],
    }


def diff_stats(a, b):
    d = ImageChops.difference(a, b)
    pixels = list(d.getdata())
    changed = sum(1 for p in pixels if p != (0, 0, 0))
    bbox = d.getbbox()
    area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) if bbox else None
    return {
        'changedPixels': changed,
        'totalPixels': len(pixels),
        'changedFraction': round(changed / len(pixels), 6),
        'diffBoundingBox': list(bbox) if bbox else None,
        'diffBoundingBoxArea': area,
    }


def load(name):
    return json.loads((ART / name).read_text())


def has_abs_path(text):
    return any(s in text for s in ('/Users/', '/var/folders', '/private/var', '/tmp/nes-'))


def main():
    validation = load('manifest-validation.json')
    http = load('http-verification.json')
    data = load('sessions.json')

    out = {
        'sourceArtifacts': {
            'manifestValidationSha256': digest(ART / 'manifest-validation.json'),
            'httpVerificationSha256': digest(ART / 'http-verification.json'),
            'sessionsSha256': digest(ART / 'sessions.json'),
        },
        'method': (
            'Pillow decode of canvas-only PNGs (raw 256x240 intrinsic canvas and canvas-element '
            'screenshot); exact SHA-256, exact + 4px-downsampled distinct-colour counts, and '
            'exact-RGB consecutive diffs with changed-pixel bounding boxes.'
        ),
        'sessions': [],
    }

    for session in data['sessions']:
        frames, raw_images, element_images = [], [], []
        for frame in session['frames']:
            raw_path = REPO / frame['rawCanvasFile']
            elem_path = REPO / frame['screenshotFile']
            raw_im, raw_stats = open_stats(raw_path)
            elem_im, elem_stats = open_stats(elem_path)
            raw_images.append(raw_im)
            element_images.append(elem_im)
            frames.append({
                'index': frame['index'], 'label': frame['label'], 'action': frame['action'],
                'capturedStartIso': frame['capturedStartIso'],
                'msSincePlaying': frame['msSincePlaying'],
                'rawCanvasPngSha256': raw_stats['sha256'],
                'rawCanvasPngMatchesSessionsJson': raw_stats['sha256'] == frame['rawCanvasPng']['sha256'],
                'rawCanvasDimensions': [raw_stats['width'], raw_stats['height']],
                'rawDistinctColorsExact': raw_stats['distinctColorsExact'],
                'rawDistinctColorsDownsample4': raw_stats['distinctColorsDownsample4'],
                'rawTopColors': raw_stats['topColors'],
                'elementScreenshotSha256': elem_stats['sha256'],
                'elementScreenshotMatchesSessionsJson': elem_stats['sha256'] == frame['elementScreenshot']['sha256'],
                'elementDistinctColorsExact': elem_stats['distinctColorsExact'],
                'liveCanvasExactColors': frame['liveCanvas']['distinctColorsExact'],
            })
        raw_diffs, element_diffs = [], []
        for i in range(1, len(frames)):
            for target, images in ((raw_diffs, raw_images), (element_diffs, element_images)):
                ds = diff_stats(images[i - 1], images[i])
                ds['from'] = frames[i - 1]['label']
                ds['to'] = frames[i]['label']
                ds['inputWindow'] = bool(
                    frames[i]['action']['press'] or frames[i]['action']['down'] or frames[i]['action']['up']
                )
                target.append(ds)

        # Pair real held-key down/up events into explicit hold durations.
        holds = {}
        for ev in session.get('holdEvents', []):
            holds.setdefault(ev['key'], {})[ev['event']] = ev
        hold_durations = {}
        for key, pair in holds.items():
            if 'down' in pair and 'up' in pair:
                hold_durations[key] = {
                    'downAt': pair['down']['at'], 'upAt': pair['up']['at'],
                    'holdMs': pair['up']['msSincePlaying'] - pair['down']['msSincePlaying'],
                    'jsnesButton': pair['down']['jsnesButton'],
                    'keyCode': pair['down']['keyCode'],
                }

        raw_counts = [f['rawDistinctColorsExact'] for f in frames]
        down_counts = [f['rawDistinctColorsDownsample4'] for f in frames]
        input_diffs = [d for d in raw_diffs if d['inputWindow'] and d['changedPixels'] > 0]
        title_labels = [f['label'] for f in frames if f['label'].startswith('title-idle')]

        # Gate G7 evidence: the Enter transition and subsequent ball/paddle motion.
        enter_transitions = [
            d for d in raw_diffs
            if d['to'] == 'enter-down-510'
            and d['changedPixels'] >= 1000
            and d['diffBoundingBoxArea'] is not None
            and d['diffBoundingBoxArea'] >= 10000
        ]
        motion_diffs = [
            d for d in raw_diffs
            if re.match(r'^(x-|arrowdown-|arrowup-)', d['to']) and d['changedPixels'] >= 20
        ]
        distinct_raw_shas = len(set(f['rawCanvasPngSha256'] for f in frames))

        out['sessions'].append({
            'session': session['session'],
            'counts': session['counts'],
            'canvasInfo': session['canvasInfo'],
            'statusText': session['statusText'],
            'contextStorageState': session['contextStorageState'],
            'observedKeyEvents': session['observedKeys'],
            'jsnesButtonCalls': session.get('buttonCalls', []),
            'holdDurations': hold_durations,
            'frames': frames,
            'consecutiveRawCanvasDiffs': raw_diffs,
            'consecutiveElementScreenshotDiffs': element_diffs,
            'rawCanvasDistinctColors': {
                'minExact': min(raw_counts), 'maxExact': max(raw_counts),
                'minDownsample4': min(down_counts), 'maxDownsample4': max(down_counts),
                'allFramesSingleFill': all(c <= 2 for c in raw_counts),
            },
            'distinctRawCanvasDigests': distinct_raw_shas,
            'identicalTitleFrames': len(set(
                f['rawCanvasPngSha256'] for f in frames if f['label'] in title_labels
            )) == 1,
            'inputWindowRawDiffsWithChanges': len(input_diffs),
            'nonzeroRawDiffs': sum(1 for d in raw_diffs if d['changedPixels'] > 0),
            'enterTransitionEvidence': enter_transitions,
            'motionDiffEvidence': motion_diffs,
            'allRawShaMatchSessionsJson': all(f['rawCanvasPngMatchesSessionsJson'] for f in frames),
            'allElementShaMatchSessionsJson': all(f['elementScreenshotMatchesSessionsJson'] for f in frames),
        })

    (ART / 'analysis.json').write_text(json.dumps(out, indent=2) + '\n')

    # ---- Explicit gates. Every gate must be backed by the artifacts above. ----
    gates = {}
    validation_ok = (
        validation.get('passed') is True
        and all(v['valid'] and not v['hasUrlSource'] for v in validation['sources'].values())
        and validation['romRehash']['matchesKnownRealGame'] is True
    )
    gates['G1_manifest_local_sources_validated'] = {
        'passed': validation_ok,
        'evidence': {
            'passed': validation.get('passed'),
            'emulator': validation['sources']['emulator']['resolvedRepoRelativePath'],
            'game': validation['sources']['game']['resolvedRepoRelativePath'],
            'hasUrlSource': [v['hasUrlSource'] for v in validation['sources'].values()],
            'romRehash': validation['romRehash'],
        },
    }
    git = http['serveCopy']
    server_ok = (
        git['onlyPortLiteralChanged'] is True
        and git['changedLine']['from'] == '("0.0.0.0",8080)'
        and re.fullmatch(r'\("0\.0\.0\.0",\d+\)', git['changedLine']['to']) is not None
        and not has_abs_path(git['unifiedDiffSanitized'])
        and git['originalSha256'] == KNOWN['serve.py']
        and not has_abs_path((ART / 'server.log').read_text())
        and all(
            a['sha256'] == KNOWN[Path(a['committedRepoRelativePath']).name]
            for a in git['tempAssetSymlinks']
        )
    )
    gates['G2_server_copy_only_port_changed'] = {
        'passed': bool(server_ok),
        'evidence': {
            'onlyPortLiteralChanged': git['onlyPortLiteralChanged'],
            'changedLine': git['changedLine'],
            'originalSha256': git['originalSha256'],
            'tempAssetSymlinks': git['tempAssetSymlinks'],
            'unifiedDiffSanitized': git['unifiedDiffSanitized'],
        },
    }
    responses = http['responses']
    http_ok = (
        all(responses[r]['status'] == 200 for r in ('/', '/rom', '/jsnes.js', '/license'))
        and all(responses[r]['digestMatchesCommittedBlob'] for r in ('/', '/rom', '/jsnes.js', '/license'))
        and responses['/rom']['digestMatchesManifestPin'] is True
        and responses['/jsnes.js']['digestMatchesManifestPin'] is True
        and http['romMatchesPinnedRealGame'] is True
    )
    gates['G3_http_routes_byte_identical'] = {
        'passed': bool(http_ok), 'evidence': responses,
    }

    sessions = out['sessions']
    started_ok = all(
        s['canvasInfo']['intrinsicWidth'] > 0 and 'Playing' in s['statusText']
        for s in sessions
    ) and len(sessions) == 2
    gates['G4_two_fresh_sessions_playing'] = {
        'passed': bool(started_ok),
        'evidence': [{
            'session': s['session'], 'canvas': s['canvasInfo'],
            'status': s['statusText'], 'storage': s['contextStorageState'],
        } for s in sessions],
    }
    clean_ok = all(
        sum(s['counts'].values()) == 0 for s in sessions
    )
    gates['G5_zero_runtime_errors'] = {
        'passed': bool(clean_ok), 'evidence': [s['counts'] for s in sessions],
    }
    input_evidence = []
    input_ok = True
    for s in sessions:
        keys = s['observedKeyEvents']
        buttons = s['jsnesButtonCalls']
        held = s['holdDurations']
        detail = {}
        for key, code, button in (
            ('Enter', 13, 3), ('x', 88, 0), ('ArrowDown', 40, 5), ('ArrowUp', 38, 4)
        ):
            detail[key] = {
                'keydown': any(k['key'] == key and k['keyCode'] == code and k['type'] == 'keydown' for k in keys),
                'keyup': any(k['key'] == key and k['keyCode'] == code and k['type'] == 'keyup' for k in keys),
                'buttonDown': any(b['method'] == 'buttonDown' and b['button'] == button for b in buttons),
                'buttonUp': any(b['method'] == 'buttonUp' and b['button'] == button for b in buttons),
                'heldMs': held.get(key, {}).get('holdMs', 0),
            }
            for flag in ('keydown', 'keyup', 'buttonDown', 'buttonUp'):
                input_ok = input_ok and detail[key][flag]
            input_ok = input_ok and detail[key]['heldMs'] >= 300
        input_evidence.append({'session': s['session'], 'keys': detail})
    gates['G6_real_held_input_reached_jsnes'] = {
        'passed': bool(input_ok), 'evidence': input_evidence,
    }
    frames_ok = True
    frame_evidence = []
    for s in sessions:
        detail = {
            'session': s['session'],
            'dimensions': [s['frames'][0]['rawCanvasDimensions']],
            'all256x240': all(f['rawCanvasDimensions'] == [256, 240] for f in s['frames']),
            'minExactColors': s['rawCanvasDistinctColors']['minExact'],
            'allFramesSingleFill': s['rawCanvasDistinctColors']['allFramesSingleFill'],
            'identicalTitleFrames': s['identicalTitleFrames'],
            'distinctRawCanvasDigests': s['distinctRawCanvasDigests'],
            'enterTransition': s['enterTransitionEvidence'],
            'motionDiffs': s['motionDiffEvidence'][:6],
            'allRawShaMatch': s['allRawShaMatchSessionsJson'],
            'allElementShaMatch': s['allElementShaMatchSessionsJson'],
        }
        ok = (
            detail['all256x240']
            and not detail['allFramesSingleFill']
            and detail['minExactColors'] >= 3
            and detail['identicalTitleFrames']
            and detail['distinctRawCanvasDigests'] >= 2
            and len(detail['enterTransition']) >= 1
            and len(detail['motionDiffs']) >= 1
            and detail['allRawShaMatch'] and detail['allElementShaMatch']
        )
        frames_ok = frames_ok and ok
        detail['passed'] = ok
        frame_evidence.append(detail)
    gates['G7_recognisable_input_correlated_canvas_change'] = {
        'passed': bool(frames_ok), 'evidence': frame_evidence,
    }

    all_passed = all(g['passed'] for g in gates.values())
    assessment = {
        'verdict': 'PASS' if all_passed else 'INCONCLUSIVE',
        'scope': (
            'macOS host-local only: shipped player.html + committed jsnes.min.js + real pinned '
            'game, local project-relative manifest sources, two fresh browser sessions, real '
            'held keyboard input, recognisable canvas-only frame change correlated to input.'
        ),
        'gates': gates,
        'failedGates': [name for name, g in gates.items() if not g['passed']],
        'analysisSha256': digest(ART / 'analysis.json'),
    }
    (ART / 'gate-assessment.json').write_text(json.dumps(assessment, indent=2) + '\n')
    print(json.dumps({
        'verdict': assessment['verdict'],
        'failedGates': assessment['failedGates'],
        'gateStatus': {k: v['passed'] for k, v in gates.items()},
        'sessions': [{
            'session': s['session'], 'colors': s['rawCanvasDistinctColors'],
            'enterTransitions': len(s['enterTransitionEvidence']),
            'motionDiffs': len(s['motionDiffEvidence']),
            'counts': s['counts'],
        } for s in sessions],
    }, indent=2))


if __name__ == '__main__':
    main()
