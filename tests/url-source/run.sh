#!/bin/sh
# Bootstrap a local venv on first run, then run the read-only verification.
# Nothing is installed into the repository outside .venv/ (gitignored).
set -eu
cd "$(dirname "$0")"
PYTHON=.venv/bin/python
if [ ! -x "$PYTHON" ]; then
  python3 -m venv .venv
  "$PYTHON" -m pip install -q 'PyYAML>=6,<7' 'jsonschema>=4.18,<5'
fi
exec "$PYTHON" test_url_source.py "$@"
