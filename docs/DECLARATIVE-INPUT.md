# Declarative Input System & Portable Controller Profiles (RFC)

## Goals
YAML is the source of truth for input configuration. Support automatic, manual and hybrid mapping equally, offline, without mandatory accounts or registry. UI edits must round-trip to YAML without silently losing unrelated fields. Preserve backward compatibility with existing manifests.

## Proposed schema (illustrative, not existing API)
```yaml
input:
  players:
    - slot: 1
      device: auto
      mapping: hybrid
      profile: ./profiles/dualshock.yaml
      overrides:
        south: game.b
    - slot: 2
      device: auto
      mapping: auto
```
Version profile schema; support inline profiles, relative local files and optional pinned registry/Git references. Profiles declare device matching (standard layout, vendor/product where available, not machine-specific IDs), logical controls, button/axis mappings, dead zones, sensitivity, inversion, vibration where supported, accessibility and optional player assignment. Manual mode requires explicit mappings; auto selects compatible profiles deterministically; hybrid overlays explicit overrides. Document precedence and conflicts; reject invalid mappings with actionable errors. Export self-contained configurations with resolved profiles; never include secrets or machine-specific bindings by default.

## Architecture
Physical input providers (keyboard, USB/Bluetooth gamepads, browser Gamepad API and native host as supported) -> normalized virtual controls -> emulator-specific adapters. Declare supported capabilities and report unsupported features, never silently claim support. Handle hotplug, reconnect, stable player slots, multiple controllers, focus loss and release of held inputs. Remote multiplayer input may use the same normalized interface with authorization and isolation; no dependency on multiplayer implementation. No arbitrary executable code in profiles.

## Profile registries
Ship curated offline defaults for Xbox, PlayStation, Nintendo, generic controllers and keyboard; support community registries, Git URLs and local collections. Registries optional and discovery-only; version/pin profiles, validate schema and integrity, cache locally, explicit updates, export/import, search by device/console/accessibility. No central server required. Profiles are portable declarative data, not executable plugins.

## Acceptance
1. Schema validation, deterministic auto/manual/hybrid resolution, overrides and backwards compatibility tests.
2. NES and SNES adapters with actual gameplay input verification, not just simulated frames; document platform/device limitations.
3. Test keyboard, representative USB/Bluetooth controllers, two players, hotplug, reconnect, focus loss, unsupported controls and duplicate assignments.
4. UI mapping wizard, live input preview, profile import/export and YAML round-trip; transfer profile to another compatible machine and verify identical logical mappings offline.
5. Registry discovery, pinned offline cache, malformed profile rejection and no mandatory network access.
6. Document configuration examples and emulator capability matrix; do not claim hardware tests without evidence.

Design RFC only; implementation and testing remain pending.
