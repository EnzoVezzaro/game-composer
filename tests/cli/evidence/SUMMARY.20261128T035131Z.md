# Real CLI lifecycle evidence — local-source NES

- run_id (UTC): `20261128T035131Z`
- manifest: `tests/cli/gamecomposer.local.yml`
- project_id: `19bdbea938a0`, container: `gc-19bdbea938a0-nes`
- player URL from `up`: `http://127.0.0.1:54288/`

## Captured files

- `config.20261128T035131Z.txt`
- `down.20261128T035131Z.txt`
- `environment.20261128T035131Z.txt`
- `http-jsnes.20261128T035131Z.txt`
- `http-license.20261128T035131Z.txt`
- `http-rom.20261128T035131Z.txt`
- `http-root.20261128T035131Z.txt`
- `kiri-inspect.20261128T035131Z.txt`
- `kiri-logs.20261128T035131Z.txt`
- `kiri-ps-after.20261128T035131Z.txt`
- `kiri-ps.20261128T035131Z.txt`
- `status.20261128T035131Z.txt`
- `up.20261128T035131Z.txt`

## Boundary

This run proves CLI command execution, Kiri container state, and HTTP delivery of the
player/emulator/ROM/license routes from local `path` sources. It does **not** verify
input handling, rendered frames, or game play. No playability claim is made here.
