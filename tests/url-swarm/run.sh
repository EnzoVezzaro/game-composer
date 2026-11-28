#!/bin/sh
# Offline Config A verification. No install, no network, no Kiri, no writes
# outside this directory (PYTHONDONTWRITEBYTECODE avoids __pycache__ elsewhere).
set -eu
cd "$(dirname "$0")"
PYTHON=python3
# Reuse the pre-existing H5 venv read-only when present so jsonschema is
# available; nothing is installed and no network is contacted.
if [ -x ../url-source/.venv/bin/python ]; then
  PYTHON=../url-source/.venv/bin/python
fi
export PYTHONDONTWRITEBYTECODE=1
exec "$PYTHON" verify_config_a.py "$@"
