# Schema swarm validation

Validated the committed manifests and schema from base revision
`770a9a460877bcb80290b30f700a04cb62961a73`.

Command:

```sh
uv run --with 'PyYAML>=6,<7' --with 'jsonschema>=4.18,<5' -- python tests/schema-swarm/validate.py
```

Result: **PASS** (exit code 0).

```text
gamecomposer.yml: PASS
examples/nes/gamecomposer.yml: PASS
examples/snes/gamecomposer.yml: PASS
```

The validator applies JSON Schema Draft 2020-12 with URI format checking to
each manifest using `specs/game-compose.schema.json`.
