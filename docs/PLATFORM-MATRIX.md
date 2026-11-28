# Platform Matrix — Kiri runtime

**Scope.** This matrix records **Kiri / host-OS compatibility only** for the Game Composer runtime. Kiri is the Docker-API-compatible container runtime used to compose and run Game Composer workloads; it is not a game itself. A row marked `SUPPORTED` means the Kiri engine can be installed and can serve its API on that host OS, with an exact command that demonstrates it. It does **not** mean a game is playable there — see [Playability boundary](#playability-boundary).

**Status key**

| Status | Meaning |
| --- | --- |
| `SUPPORTED` | Affirmative evidence exists: either executed locally in this workspace, or published by Kiri's vendor docs with a reproducible Kiri command. Beta status is called out in Notes where it applies. |
| `UNKNOWN` | No affirmative evidence was found. The command listed is the one that *would* establish support; it has not been run. |

**Evidence tier** distinguishes what was actually run here:

- `local` — executed in this workspace on macOS `darwin/arm64`, Kiri `0.2.2` (see [Local evidence](#local-evidence)).
- `vendor` — documented at docs.runkiri.com; the command is taken from Kiri's own command table, not executed on that host here.

## Matrix

| Host OS | Status | Evidence tier | Exact Kiri command that proves it | Notes |
| --- | --- | --- | --- | --- |
| **Windows** (10/11, x64 or ARM) | `SUPPORTED` (beta) | vendor | `kiri version` then `kiri ps` in PowerShell / cmd / Git Bash; engine-side check `kiri diag report --out <path>` (on Windows `kiri diag` runs in the WSL distro) | Kiri's engine runs in WSL2 behind `kiri-win.exe`, which serves the Docker API on `\\.\pipe\kiri` via the `kiri` docker context. Beta: installers are not yet code-signed and setup needs one admin approval for WSL2. Windows 10/11 only. |
| **macOS** (14+, Apple silicon or Intel) | `SUPPORTED` | local + vendor | `kiri version` then `kiri boot --pings 2` then `kiri ps` | Verified here: `kiri version` reports Client `OS/Arch: darwin/arm64`, Server Kiri with Engine `27.5.1`, `OS/Arch: linux/arm64`, Kiri `0.2.2`; `kiri boot --pings 2` boots the guest and shuts it down successfully; `kiri ps` lists running Game Composer containers. Signed/notarized app, own Linux VM. |
| **Linux** (systemd, x86-64 or ARM) | `SUPPORTED` | vendor | `kiri version` then `kiri ps` (companion service check: `systemctl status kiri`) | No VM: the same engine runs on the host kernel as `kiri.service`, API on `/run/kiri/docker.sock`. `.deb`/`.rpm` or `curl -fsSL runkiri.com/install.sh | bash`. Static binaries, so any systemd distro is covered by vendor docs; Windows' `kiri bridge` is the Linux-only companion command. |
| **SteamOS** (Steam Deck) | `UNKNOWN` | none | On a Deck in Desktop Mode: `curl -fsSL runkiri.com/install.sh | bash` then `kiri version` and `kiri ps` (expect Client `OS/Arch: linux/amd64` and the engine on the host kernel) | Kiri publishes no SteamOS support statement. Do **not** infer support from the Linux row: SteamOS 3 is Arch-based with a mostly read-only root filesystem and a console mode, and the install script picks `.deb`/`.rpm` packages; this combination is untested. No Kiri command has been run on SteamOS, so support stays UNKNOWN until the command above succeeds on real hardware. |

## Local evidence

Executed read-only Kiri commands in this workspace (`darwin/arm64`, Kiri `0.2.2`):

```text
$ kiri version
Client: Docker Engine - Community
 Version:           29.7.2
 OS/Arch:           darwin/arm64
 Context:           default

Server: Kiri
 Engine:
  Version:          27.5.1
  OS/Arch:          linux/arm64
 Kiri:
  Version:          0.2.2

$ kiri boot --pings 2
  VM configured + started        220.7 ms
  agent ready                    297.0 ms
  guest: kernel -> PID 1          51.7 ms
  guest: PID 1 -> ready            1.2 ms
  guest memory                     987 MiB total, 933 MiB available
  vsock round trip (    2)    p50  152.0 µs   p99  152.0 µs
  shutdown -> stopped              2.7 ms

$ kiri ps
CONTAINER ID   IMAGE                                 COMMAND   STATUS          PORTS
934b74ece71c   gamecomposer-e7b05b83e5f0-nes:local   ...       Up 3 minutes    127.0.0.1:61777->8080/tcp
eb5943218063   ubuntu:24.04                          ...       Up 26 minutes   machine-gamecomposer-probe
```

`kiri update --check` returned `io: Invalid argument (os error 22)` on this host; that is an update-feed check, not an engine-health signal, and is not used as evidence here.

## Playability boundary

**No game playability is claimed in this document.** Kiri engine compatibility (a container starts, the Docker API answers) is a necessary precondition, not proof that a game runs. A playability claim for any OS requires real launch → input → display E2E on that OS: launch the game container, send input, and observe rendered frames. None of that E2E is recorded here. The running `gamecomposer-...-nes:local` container on the macOS host is evidence only that Kiri serves a container there, not that a game was launched, accepted input, or displayed anything.

## Sources

- Kiri install / platform support: <https://docs.runkiri.com/install>
- Kiri CLI command table and platform column: <https://docs.runkiri.com/cli>
- Kiri on Windows (WSL2, named pipe, beta): <https://docs.runkiri.com/windows>
- Kiri on Linux (systemd, no VM, packages): <https://docs.runkiri.com/linux>
- Kiri FAQ (Mac/Windows/Linux, Rosetta, Intel): <https://docs.runkiri.com/faq>
- Local Kiri binary: `/Users/mac/.kiri/bin/kiri` (`kiri --help`, `kiri version`, `kiri boot`, `kiri ps`)
