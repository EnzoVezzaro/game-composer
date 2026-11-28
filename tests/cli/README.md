# Real CLI lifecycle evidence — local-source NES

**Owner:** GC closeout item 159 / H4. **Scope:** this directory only. No files under
`gamecomposer/` were modified; no push, merge, or deploy was performed.

This area captures what happens when the **actual gamecomposer CLI** drives a real
Kiri runtime for the NES example built entirely from **local `path` sources** —
no HTTPS download, no SHA-256 URL cache. The manifest
[`gamecomposer.local.yml`](gamecomposer.local.yml) is a local-source variant of
`examples/nes/gamecomposer.yml`; [`image/`](image) and [`green.nes`](green.nes)
are byte-identical copies of the `examples/nes` fixtures, kept inside the
manifest's project directory so Kiri bind mounts resolve to real local files.

## Reproduce

```sh
cd <repo-root>
python3 -m venv --system-site-packages tests/cli/.venv
tests/cli/.venv/bin/python -m pip install 'jsonschema>=4.18,<5'
./tests/cli/run.sh
```

`run.sh` runs `python3 -m gamecomposer.cli` (the real CLI module — the
`gamecompose` console script is not on this machine's `PATH`) with `config`,
`up`, `status`, `down`, and brackets them with `kiri ps`, `kiri inspect`,
`kiri logs`, and `curl`. Every capture file carries a UTC timestamp, the exact
command, and its exit code. The script removes its own container on exit.

## Evidence inventory

Two runs are preserved. Both are real executions against Kiri; all files are in
[`evidence/`](evidence) with the run ID in each filename.

| Run ID (UTC) | Result |
| --- | --- |
| `20261128T035019Z` | Full `config`/`up`/`status`/`down` cycle succeeded. First `curl /` got an empty reply (curl 52) before the guest server accepted the connection; the other three HTTP routes returned 200 with byte-exact local-source matches. |
| `20261128T035131Z` | Clean cycle. Added bounded HTTP retries, which recorded the one transient empty reply then a 200. All captures exit 0. **This is the reference run.** |

Reference-run facts, each backed by a timestamped file:

- `up.20261128T035131Z.txt` — `nes: started http://127.0.0.1:54288/` (exit 0).
- `status.20261128T035131Z.txt` — `nes: running http://127.0.0.1:54288/` (exit 0).
- `down.20261128T035131Z.txt` — `nes: removed; saves and user data preserved` (exit 0).
- `kiri-inspect.20261128T035131Z.txt` — `State.Status: running`, `Running: true`,
  port `127.0.0.1:54288 -> 8080/tcp`, `gamecomposer.project=19bdbea938a0`, and
  **read-only** bind mounts of `tests/cli/image/jsnes.min.js` and
  `tests/cli/green.nes` into the guest.
- `kiri-ps.20261128T035131Z.txt` — live container `gc-19bdbea938a0-nes` among
  unrelated containers owned by other worktrees.
- `kiri-logs.20261128T035131Z.txt` — guest server logged `GET /`, `/jsnes.js`,
  `/rom`, `/license`, all `200`.
- `kiri-ps-after.20261128T035131Z.txt` — no container with this name after `down`.
- HTTP bodies matched the local sources byte for byte (SHA-256 from each
  `http-*.20261128T035131Z.txt`):

| Route | Status | Bytes | SHA-256 matches local file |
| --- | --- | --- | --- |
| `/` | 200 | 3544 | `image/player.html` |
| `/jsnes.js` | 200 | 125207 | `image/jsnes.min.js` |
| `/rom` | 200 | 24592 | `green.nes` |
| `/license` | 200 | 10758 | `image/JSNES-LICENSE` |

## Boundary — what this does and does not prove

This is **lifecycle and transport evidence**, not playability evidence. It shows
that the CLI starts and removes a real Kiri container, that the container reports
running with the expected labels/mounts/port, and that the guest HTTP server
delivers the player page, emulator script, cartridge, and license from the
declared local files. It does **not** exercise keyboard or gamepad input, render
or compare frames, exercise save/load, or repeat a fresh session. No claim that
the game is playable is made here, and a static manifest/config check alone is
not being presented as runtime evidence. A playability claim still requires a
completed E2E report for a named emulator/game/browser pair.
