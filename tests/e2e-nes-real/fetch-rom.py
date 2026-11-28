"""Fetch and independently verify the pinned real mike42 NES game.

Writes only inside examples/nes/evidence-real/. No other file is touched.
"""
import hashlib
import json
import os
import subprocess
import tempfile
from datetime import datetime, timezone

from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
EVIDENCE = REPO / "examples" / "nes" / "evidence-real"
DEST = EVIDENCE / "table_tennis_v1.0.nes"
IDENTITY = EVIDENCE / "rom-identity.json"
URL = (
    "https://github.com/mike42/8bit-table-tennis/releases/download/v1.0/"
    "table_tennis_v1.0.nes"
)
EXPECTED_SHA256 = "05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3"
EXPECTED_SIZE = 40976


def iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    started = iso()
    fd, tmp = tempfile.mkstemp(prefix="table_tennis_", suffix=".nes", dir=EVIDENCE)
    os.close(fd)
    command = [
        "curl", "-fLsS", "--retry", "2", "--connect-timeout", "20",
        "--max-time", "120", "-o", tmp,
        "-w", "%{http_code}\n%{url_effective}", URL,
    ]
    proc = subprocess.run(command, capture_output=True, text=True)
    record = {
        "startedAt": started,
        "finishedAt": iso(),
        "pinnedUrl": URL,
        "fetchCommand": command,
        "fetchExitCode": proc.returncode,
        "curlStderr": proc.stderr.strip(),
        "expected": {"sha256": EXPECTED_SHA256, "size": EXPECTED_SIZE},
    }
    lines = (proc.stdout or "").splitlines()
    if lines:
        record["httpStatus"] = int(lines[0]) if lines[0].isdecimal() else lines[0]
    if len(lines) > 1:
        record["effectiveUrl"] = lines[1]
    if proc.returncode != 0:
        record.update({"outcome": "INCONCLUSIVE", "reason": "pinned URL fetch failed"})
        IDENTITY.write_text(json.dumps(record, indent=2) + "\n")
        print(json.dumps(record, indent=2))
        raise SystemExit(1)

    size = os.path.getsize(tmp)
    digest = sha256(tmp)
    with open(tmp, "rb") as handle:
        magic = handle.read(4)
    record.update({
        "downloaded": {
            "size": size,
            "sha256": digest,
            "inesMagicHex": magic.hex(),
            "inesMagicAscii": magic.decode("ascii", "replace"),
        },
        "sha256Match": digest == EXPECTED_SHA256,
        "sizeMatch": size == EXPECTED_SIZE,
        "verification": "independent hashlib.sha256 over full downloaded body",
    })
    if digest == EXPECTED_SHA256 and size == EXPECTED_SIZE:
        os.replace(tmp, DEST)
        record.update({
            "outcome": "VERIFIED_REAL_GAME",
            "savedAs": str(DEST),
            "savedSha256": sha256(DEST),
            "savedSize": DEST.stat().st_size,
        })
    else:
        os.unlink(tmp)
        record.update({"outcome": "INCONCLUSIVE", "reason": "digest or size mismatch; no substitute ROM used"})
    record["finishedAt"] = iso()
    IDENTITY.write_text(json.dumps(record, indent=2) + "\n")
    print(json.dumps(record, indent=2))
    if record["outcome"] != "VERIFIED_REAL_GAME":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
