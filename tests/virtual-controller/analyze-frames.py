"""Compare two player frames captured during the phone-controller E2E run.

Usage: python3 analyze-frames.py BEFORE.png AFTER.png
Prints JSON: changed pixel ratio and mean absolute RGB difference.
"""
import json
import sys

from PIL import Image, ImageChops, ImageStat

before = Image.open(sys.argv[1]).convert("RGB")
after = Image.open(sys.argv[2]).convert("RGB")
if before.size != after.size:
    raise SystemExit(f"frame sizes differ: {before.size} vs {after.size}")
diff = ImageChops.difference(before, after)
pixels = list(diff.get_flattened_data() if hasattr(diff, "get_flattened_data") else diff.getdata())
changed = sum(1 for pixel in pixels if any(channel > 8 for channel in pixel))
means = ImageStat.Stat(diff).mean
print(json.dumps({
    "size": list(before.size),
    "changedPixels": changed,
    "totalPixels": len(pixels),
    "changedRatio": round(changed / len(pixels), 6),
    "meanAbsoluteRgbDifference": round(sum(means) / len(means), 4),
}))
