# RFC: Declarative configuration and template capabilities

Status: proposal; audit current implementation before changing schema.

- Preserve apiVersion with explicit migrations; retain name as stable identifier and add optional project/game metadata (title, description, author, version, cover, gallery, icon, genre, developer, year, tags; local or remote assets).
- Keep runtime.engine, default kiri; alternative engines such as Docker require compatible adapters.
- Keep independent services with global defaults, explicit inheritance, reusable profiles and per-service overrides. Define deterministic precedence and validate resolved configuration.
- Investigate legacy system field; remove if unused, with migration if necessary. Console platform, optional model and region; prefer detection where supported.
- Environment: reusable profiles and full OS/distribution/build/command/args/working directory/environment configuration.
- Emulator: pinned versions, local or remote sources, integrity checks and reusable registry profiles. YAML is source of truth; expose all supported emulator settings through template-defined options and translate into arguments, config files or APIs. Never silently ignore unsupported settings.
- Templates MUST declare capabilities, typed options, defaults and constraints for the specific OS/emulator combination, including audio, video and graphics acceleration. No invented generic audio/video settings. User overrides are declarative; UI can derive controls from template schemas. Validate capabilities against actual runtime and emulator versions.
- Game: local files, URLs, pinned Git revisions and archives; integrity verification, optional patches, expansions and BIOS supplied lawfully.
- Controls: coordinate with PR #4; do not duplicate its implementation.
- Resources: CPU/memory, optional GPU/VRAM limits where supported, automatic sizing and reusable performance profiles.
- Storage: persistent, temporary, shared and read-only volumes; coordinate with PR #2 for portable saves and snapshots.
- Network: isolated, bridge, host where supported, private shared networks, ports and egress policy; coordinate with PR #1.
- UI: declarative native/web presentation, window size, fullscreen, autostart and emulator UI visibility. Audit existing outputs and lifecycle fields; distinguish presentation routing from template-specific rendering/audio settings.
- Acceptance: audit existing schema and adapters; test validation, inheritance, portability, unsupported options and actual emulator configuration; preserve backwards compatibility. No claim of implementation in this RFC.
