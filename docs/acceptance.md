# Kitty acceptance and evidence tracking

The release claim is tied to a recorded run on a named host, Linux guest image, Kiri version, emulator and game digests, and controller. Record launch, input-correlated display, audio, saves, and teardown separately. A container start or HTTP response alone is not a playability pass.

## Per-host emulator acceptance

Each cell is an evidence state. Keep **UNKNOWN** and **BLOCKED** visible until a qualifying run updates it. A complete playability pass requires every row for that host and console to pass in a real run; browser-side emulation does not satisfy the in-sandbox gate.

| Host OS | Console | Launch in sandbox | Input-correlated display | Audible audio | Save / restore | Teardown | Overall |
|---|---|---|---|---|---|---|---|
| macOS | NES | **REPORTED** — container starts; emulator executes in host browser | **REPORTED** — browser-side input changes display; not sandboxed emulation | **UNKNOWN** | **UNKNOWN** | **REPORTED** — container lifecycle exercised, not a full acceptance record | **BLOCKED** — fails in-sandbox emulator gate |
| macOS | SNES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| Windows | NES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| Windows | SNES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| Linux | NES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| Linux | SNES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| SteamOS | NES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |
| SteamOS | SNES | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** | **UNKNOWN** |

Host compatibility is tracked separately in the [platform matrix](PLATFORM-MATRIX.md). Windows, Linux, and SteamOS host support remain UNKNOWN until observed on those hosts. Linux is the only guest target for the first milestone.

## Evidence labels and provenance

**OBSERVED** means directly inspected or executed. **REPORTED** means described in an existing report but not independently rerun. **UNKNOWN** means no qualifying evidence is recorded. **BLOCKED** means a dependency prevents the check.

Registry attestations bind manifest/template, image, emulator, and game digests to a runner identity. They are **PROVENANCE only**, not proof of correctness or playability.

## Run record required for each pass

Record host OS/version and hardware, Kiri version, Linux guest image digest, manifest/template digest, emulator and game digests, runner identity, controller, exact commands, timestamps, and artifacts. For display, capture before/after frames correlated with the input event. For audio, record a captured output and listener observation. For saves, create and restore one across stop/start or teardown/recreate as the acceptance target requires. For teardown, verify Kitty-owned runtime objects are removed and persistent save data behaves as expected.

The existing NES desktop report is browser-local emulation: JSNES runs in the host browser, while the sandbox serves assets. The [sandbox gate audit](MVP-SANDBOX-GATE-AUDIT.md) explicitly says this does not meet the in-sandbox emulator gate. Do not promote this report to a sandboxed playability PASS.
