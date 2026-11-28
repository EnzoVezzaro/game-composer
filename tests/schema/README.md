# Schema validation evidence — GC closeout item 159 (hy4 H7)

**Scope / ownership:** this directory only (`tests/schema/`). No source, spec,
example, or root manifest was edited. All checks are read-only; an in-memory
copy was used for the negative control.

**Question:** does `specs/game-compose.schema.json` (Draft 2020-12) accept the
three shipped v0.2 manifests?

**Result: PASS — 3/3 manifests, 0 validation errors.** Schema itself passes
`Draft202012Validator.check_schema`.

## Environment

```
Python 3.14.7
PyYAML 6.0.4
jsonschema 4.26.0
pytest 9.2.0        (cross-check only)
```

`jsonschema` and `PyYAML` are the versions resolved from the constraints in
`pyproject.toml` (`jsonschema>=4.18,<5`, `PyYAML>=6,<7`). Because the system
Python is PEP 668 "externally managed", they were installed into a venv
**outside the repo** at
`/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv`:

```
python3 -m venv /private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv
PY=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv/bin/python
"$PY" -m pip install 'jsonschema>=4.18,<5' 'PyYAML>=6,<7'
```

## Files

| File | Purpose |
|---|---|
| `validate_manifests.py` | Read-only validator: schema check + all three manifests; also pytest-compatible `test_*` functions |
| `validation-run.log` | Raw stdout/stderr + exit code of command 1 |
| `pytest-run.log` | Raw output of command 2 |
| `core-load-run.log` | Raw output of command 3 (cross-check via the package loader) |
| `negative-control-run.log` | Raw output of command 4 (proof that errors are reported) |

## Command 1 — direct validation (primary)

Exact command, run from the repo root:

```
PY=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv/bin/python
"$PY" tests/schema/validate_manifests.py
```

Exact output (identical to `validation-run.log`):

```
schema: specs/game-compose.schema.json | check_schema: PASS
PASS examples/nes: examples/nes/gamecomposer.yml | errors: 0
PASS examples/snes: examples/snes/gamecomposer.yml | errors: 0
PASS root: gamecomposer.yml | errors: 0

SUMMARY: 3/3 manifests passed
FAILED: none
EXIT_CODE=0
```

What it checks: loads the schema, runs `Draft202012Validator.check_schema`,
parses each YAML with `yaml.safe_load`, then runs
`Draft202012Validator(schema).iter_errors(document)` for each manifest. Errors,
if any, are printed as `<field path>: <message>` and the process exits 1;
exit 2 means a load/parse error.

## Command 2 — pytest entry points (cross-check)

```
PY=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv/bin/python
"$PY" -m pytest -q tests/schema/validate_manifests.py
```

```
..                                                                       [100%]
2 passed in 2.23s
EXIT_CODE=0
```

## Command 3 — package loader cross-check (cross-check)

Uses `gamecomposer.core.load`, which validates through the symlink
`gamecomposer/game-compose.schema.json -> ../specs/game-compose.schema.json`
and also normalizes paths / checks dependency order.

```
PY=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv/bin/python
"$PY" - <<'PY'
from gamecomposer.core import load
for label, path in (
    ("examples/nes", "examples/nes/gamecomposer.yml"),
    ("examples/snes", "examples/snes/gamecomposer.yml"),
    ("root", "gamecomposer.yml"),
):
    try:
        doc = load(path)
        print(f"PASS {label}: {path} (services={list(doc['services'])})")
    except Exception as exc:
        print(f"FAIL {label}: {path}: {type(exc).__name__}: {exc}")
PY
```

```
PASS examples/nes: examples/nes/gamecomposer.yml (services=['nes'])
PASS examples/snes: examples/snes/gamecomposer.yml (services=['snes'])
PASS root: gamecomposer.yml (services=['nes'])
EXIT_CODE=0
```

## Command 4 — negative control (error reporting is live)

An **in-memory** deep copy of the NES manifest with `runtime` removed and
`apiVersion` changed; no file on disk was modified.

```
PY=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-h7-venv/bin/python
"$PY" - <<'PY'
import copy, json
from pathlib import Path
import yaml
from jsonschema import Draft202012Validator
schema = json.loads(Path("specs/game-compose.schema.json").read_text())
doc = yaml.safe_load(Path("examples/nes/gamecomposer.yml").read_text())
bad = copy.deepcopy(doc)
bad.pop("runtime")
bad["apiVersion"] = "gamecomposer.dev/v0.1"
errors = sorted(Draft202012Validator(schema).iter_errors(bad), key=lambda e: tuple(map(str, e.absolute_path)))
print(f"NEGATIVE CONTROL (in-memory copy, no file changed): {len(errors)} errors expected")
for e in errors:
    print(f"  - {'.'.join(map(str, e.absolute_path)) or '<root>'}: {e.message}")
PY
```

```
NEGATIVE CONTROL (in-memory copy, no file changed): 2 errors expected
  - <root>: 'runtime' is a required property
  - apiVersion: 'gamecomposer.dev/v0.2' was expected
EXIT_CODE=0
```

## Pass/fail summary

| Artifact | Command 1 | Command 2 | Command 3 | Errors |
|---|---|---|---|---|
| `specs/game-compose.schema.json` (`check_schema`) | PASS | PASS | — | none |
| `examples/nes/gamecomposer.yml` | PASS | PASS | PASS | none |
| `examples/snes/gamecomposer.yml` | PASS | PASS | PASS | none |
| `gamecomposer.yml` (root) | PASS | PASS | PASS | none |
| Negative control (expected to fail) | 2 errors, as expected | — | — | shown above |

**Errors found in the three shipped manifests: none.** No source edits were
made; no push, merge, or deploy was performed.

## Notes / limitations

- `jsonschema` does not enable format checking by default, and neither does
  `gamecomposer.core.load`; URI validation here relies on the schema's explicit
  `^https://` pattern. This matches the production validation path.
- This validates schema conformance only. It does not fetch remote URLs,
  verify SHA-256 digests, build images, launch Kiri, or claim playability.
