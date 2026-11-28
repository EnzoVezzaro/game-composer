#!/bin/sh
# Reproduce the narrow macOS host-local SNES evidence run.
# Orchestration only: no container, daemon, deployment or production action.
set -eu

HERE=$(dirname "$0")
ROOT=$(realpath "$HERE/../..")
ART="$ROOT/tests/e2e-snes-real/artifacts"
PORT=${PLAYER_PORT:-5601}
mkdir -p "$ART"

python3 "$HERE/fetch-assets.py" "$ART/http-verification.json" "$ART/assets"

TMP=$(mktemp -d)
cp "$ROOT/examples/snes/image/serve.py" "$TMP/serve.py"
cp "$ROOT/examples/snes/image/player.html" "$TMP/player.html"
python3 - "$ROOT" "$TMP" "$ART/server-digests.json" "$PORT" "$ART" <<'PY'
import hashlib, json, sys
from pathlib import Path
root, tmp, out, port, art = (Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]),
                             sys.argv[4], Path(sys.argv[5]))
src_server = (root / 'examples/snes/image/serve.py').read_text()
old, new = '("0.0.0.0", 8080)', f'("127.0.0.1", {port})'
assert src_server.count(old) == 1, 'unexpected listen literal in shipped server'
(tmp / 'serve.py').write_text(src_server.replace(old, new))
assert new in (tmp / 'serve.py').read_text()
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
report = {
    'servedPort': int(port),
    'servePySource': 'examples/snes/image/serve.py',
    'servePyCopyOnlyPortLiteralChanged': True,
    'playerHtmlSource': 'examples/snes/image/player.html',
    'digests': {
        'serve.py.source': sha(root / 'examples/snes/image/serve.py'),
        'serve.py.copy': sha(tmp / 'serve.py'),
        'player.html.source': sha(root / 'examples/snes/image/player.html'),
        'player.html.copy': sha(tmp / 'player.html'),
        'emulator.js.served': sha(art / 'assets/emulator.js'),
        'rom.sfc.served': sha(art / 'assets/rom.sfc'),
    },
}
out.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
PY

GAMECOMPOSER_EMULATOR_SOURCE="$ART/assets/emulator.js" \
  python3 "$TMP/serve.py" "$ART/assets/rom.sfc" > "$ART/server.log" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$TMP"' EXIT INT TERM
sleep 1
for route in / /emulator.js /rom; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}${route}")
  test "$code" = 200
done

NODE_PATH="$(npm root -g):$HOME/.local/lib/node_modules" PLAYER_URL="http://127.0.0.1:${PORT}/" \
  node "$HERE/run.js"
python3 "$HERE/analyze.py"
