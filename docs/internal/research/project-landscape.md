# Project landscape: adjacent work and reuse boundaries

**Reviewed:** 2026-11-27
**Purpose:** identify what Game Composer can learn from existing projects without mistaking a partial overlap for a complete Docker Compose-style gaming runtime.

## Summary

This review did not find one project that combines a declarative game environment, runtime orchestration, CLI, SDK, desktop app, and browser surface as one coherent product. The closest references cover different layers. Game Composer should borrow interface ideas and interoperability patterns, not assume any project proves GPU, controller, audio, or browser-streaming support for Kiri.

## Projects

| Project | What its primary docs/source say it does | Relevance and limits | License |
|---|---|---|---|
| [Kiri](https://github.com/libracoder/kiri) | Docker-compatible container runtime for macOS, Windows, and Linux; exposes Docker/Compose/buildx workflows. | Candidate execution engine. Compose compatibility does not establish game-device support. This review found no documented proof of GPU acceleration/passthrough, controller access, low-latency audio/video, or browser streaming for emulators. These are Gate 0 prototype questions. | Apache-2.0 (repo license metadata) |
| [OpenCade](https://github.com/Zendevve/OpenCade) | Rust server, Tauri/React desktop client, emulator adapter SDK, TOML game definitions, safe local launch, and netplay features. Its README explicitly calls several networking and real two-machine scenarios unproven/experimental. | Useful examples for adapter boundaries, declarative game definitions, safe process launching, and desktop UX. It targets arcade matchmaking/netplay, not general-purpose container orchestration or arbitrary hosted game environments. | Apache-2.0 |
| [GameForge Portal](https://github.com/onegayunicorn/gameforge-portal) | Windows/Electron launcher plus installable PWA; includes a CLI and JSON game-project schema, serves a local catalog, and documents features not implemented. | Useful for how CLI, desktop wrapper, and PWA can share a project catalog. It is focused on building/browsing web-game projects; it does not establish emulation containers, physical controller passthrough, or generic game streaming. License should be confirmed from its `LICENSE` file before copying any implementation. | Not verified in this review |
| [EmuPlay](https://github.com/tacocats/EmuPlay) | Client project with Android TV, Apple TV, emulation, streaming, and RomM integration; repository README describes streaming games and is MIT-licensed. | Relevant client reference for TV/mobile controls and streaming UX. Its documented setup relies on a separately deployed server stack; it is not a hosted public game service or a general Compose-compatible runtime. Verify the exact current server contract before integrating. | MIT |
| [RomM](https://github.com/rommapp/romm) and [EmulatorJS docs](https://github.com/rommapp/docs/blob/main/docs/using/in-browser-play/emulatorjs.md) | RomM manages a self-hosted game library; its docs describe in-browser play through EmulatorJS, which uses RetroArch cores compiled to WebAssembly/Emscripten. | Useful for library metadata and browser emulation. This is a browser/emulation stack, not a universal native-container orchestrator; legal game-file sourcing remains the operator’s responsibility. | Verify component/repository licenses before reuse |
| [Gaseous](https://github.com/gaseous-project/gaseous-server) | Self-hosted ROM manager with built-in web-based emulator; repo includes server, CLI, and configurator components. | Useful reference for library management, metadata, and web-emulator integration. It is not evidence of arbitrary OCI game environments, desktop runtime management, or native GPU/controller passthrough. | AGPL-3.0; assess obligations before code reuse or linking/distribution |

## What this means for Game Composer

1. **Treat Kiri as a replaceable backend.** Define Game Composer's runtime adapter contract independently, then implement the Kiri adapter behind it.
2. **Prototype hardware access before polishing the product surfaces.** On a supported Linux host, prove one legal/homebrew game can launch with working accelerated graphics, audio, controller input, persistent saves, and clean shutdown. Record host/runtime versions and measured results.
3. **Keep library, runtime, and streaming separate.** A catalog/ROM manager, an emulator process, and a video/control transport are distinct components with different host and security requirements.
4. **Use source-first research.** For public source repositories, inspect source, docs, tests, and licenses directly. REA's own skill says to skip REA for ordinary source-repository architecture analysis and reserve it for shipped binaries or behavior not established by source.
5. **Do not infer compatibility from platform labels.** “Apple TV,” “Android TV,” or “browser” in a repository topic is not a verified end-to-end device result. Require a reproducible test on the actual target.

## Sources

- Kiri README and license: https://github.com/libracoder/kiri
- Kiri feature documentation: https://docs.runkiri.com/features/
- OpenCade README, architecture, and license: https://github.com/Zendevve/OpenCade and https://github.com/Zendevve/OpenCade/blob/main/docs/ARCHITECTURE.md
- GameForge Portal README: https://github.com/onegayunicorn/gameforge-portal
- EmuPlay README/license: https://github.com/tacocats/EmuPlay
- RomM web-emulation docs: https://github.com/rommapp/docs/blob/main/docs/using/in-browser-play/emulatorjs.md
- Gaseous README/license: https://github.com/gaseous-project/gaseous-server
- REA skill: https://github.com/morluto/rea/blob/main/.agents/skills/reverse-engineer-anything/SKILL.md

This is a source/docs review only; no repositories were installed, executed, or decompiled.
