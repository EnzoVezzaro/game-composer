# Kitty landing copy draft

## Fact sheet (from README.md, docs/ and committed screenshots)

- What it is: Kitty describes a game session in `gamecomposer.yml` and launches it through the local Kiri runtime. It calls `kiri`, never `docker`.
- Who it is for: creators publishing sandboxes and developers debugging them, equally.
- What exists: remote template catalog (18 templates in the current app capture); 10 example templates in `templates/`; preview-before-create wizard; local ROM selection; manifest validation; live all-sandboxes overview; macOS menu bar status item.
- Runtime scope: Linux target host and only guest OS in scope; macOS is the development host with Kiri in its VM. Windows and SteamOS hosts out of scope.
- Evidence, scoped: two real Kiri NES runs passed CLI lifecycle and byte-exact HTTP delivery; two fresh host-local browser sessions tied a held key to a repeatable display change. Narrow input-correlated evidence, not playability.
- SNES: Kit's Rooftop Run, MIT licensed code and CC0 game assets; 8-Bit Table Tennis from mike42. No commercial ROMs, BIOS or firmware bundled.
- Users can load any game file from their own computer; the registry lists only games whose licence allows redistribution.
- Limits to admit: no native remote streaming, no public game catalog, no cross-host scheduling; player links bind to loopback. Playability, gamepad behaviour, audio and saves are not claimed.
- Install channels: desktop releases (arm64 dmg available on v0.2.0; x86_64 AppImage and amd64 deb still coming), Python CLI `kitty` via pipx, npm launcher, SDK on npm (published), and the registry in its own repo. CLI packages are not published yet.
- Main action: Get Kitty, to the `#start` install section on the page and the guide at https://github.com/EnzoVezzaro/game-composer/blob/main/docs/INSTALL.md. Docs link: ../README.md.
- Own material: the owner's kitty_logo.png and its crops in desktop/assets/brand; real app screenshots listed in landing/CREDITS.md.

Voice: technical-dry with proof (copy-registers.md 2). Pairs: exact, not cold; sure, not loud; dry only where a limit is stated. Person: "you" for what the buyer gets, the product as subject in feature lines. Sentences: mostly 8 to 16 words, one longer one where it explains a mechanism. Humour: none. House words: manifest, sandbox, Kiri, template, ROM, loopback. Never: virtue words about ourselves, a pun on the name, a strip of invented figures.

## Plan

Line 1: software (site-kind software), a manifest-driven game sandbox desktop app for creators and developers.

Line 2: hero collage; palette green-black-bone (a near-black green ground and muted green accent answer the dark crate of the cat brand and the app's own status greens, while the cat keeps its full colours); pairing Host Grotesk + JetBrains Mono; nav-centre; footer-statement; close-word; surface-pairs; solid-arrow buttons rendered as the dealt arrow look; the client's cat lockup replaces the dealt ring mark; one dealt moment, line-carries-colour in Evidence. No shader effect; one soft lit ground in the hero frame only.

- hero: what Kitty is and who it is for; picture: the Sandboxes window with a status card; kind: object (app window); 1 screen; entrance: the name arrives first, then what to do.
- catalog: preview before create; picture: one app frame, template list beside an open manifest; kind: object (app window); 1 screen; no moment.
- wizard: three real creation steps; picture: local ROM, checksum, manifest review fragments; kind: UI fragments; 1 screen.
- sandboxes: live overview and menu bar status; picture: status rows and a tray card; kind: UI fragments; 1 screen.
- evidence: scoped proof and its limits; picture: a ruled rows list on a new ground; kind: type (rows); 1 screen; line-carries-colour makes the ground change a visible line, then rests.
- questions: the buyer's last questions; picture: open FAQ text; kind: type; 1 screen; the calm section before the close.
- footer.closing: Get Kitty; picture: the name set wide; kind: type; 1 screen.

## Hero

Game sandbox app for creators and developers

Kitty reads a gamecomposer.yml manifest, verifies its pinned assets and launches the session through the local Kiri runtime. Preview a template before you create it.

Get Kitty

Read the docs

Ten example templates in the repository.

## Catalog

Preview every sandbox before you create it

Search the catalog by template, console, game or controller. Open a manifest read-only, then bring your own ROM or use a pinned URL.

## Wizard

Create a sandbox in three steps

Choose a source

Select a local ROM file or a pinned URL, then name the game.

Check the manifest

The manifest declares the emulator, controls, resources, storage, network and player output.

Review and create

Review the parsed manifest before Kitty builds the image on Kiri.

## Sandboxes

One overview for every sandbox

Each row shows status, CPU and memory, its loopback URL and the last action. Up, Stop, Logs and Down target one service and instance. A macOS menu bar item shows the snapshot without opening the app.

## Evidence

Evidence, with its limits

Two NES sessions tied a held key to a repeatable display change on the host-local player. That is narrow input-correlated evidence, not playability.

Two Kiri runs

CLI config, up, status and down passed. The served page, emulator, ROM and licence came back byte-exact over HTTP.

Host-local player

Two fresh browser sessions reached the same display change while a key was held. Audio, gamepad, saves and game availability are not claimed.

Open homebrew

Kit's Rooftop Run ships under MIT with CC0 game assets. No commercial ROMs, BIOS, firmware or credentials are bundled.

## Get Kitty / Start

Get Kitty

The desktop app ships as release assets, the kitty CLI as a Python package and a small npm launcher, and the SDK on npm. Everything is MIT licensed.

Desktop: Kitty-0.2.0-arm64.dmg (macOS arm64) is available on v0.2.0; Kitty-0.2.0-x86_64.AppImage and kitty_0.2.0_amd64.deb (Linux) are still coming.

CLI: pipx install kitty-game-composer and npx @kitty-game-composer/cli --help. Neither package is published yet (404 today).

SDK: @kitty-game-composer/sdk is published on npm. npm i @kitty-game-composer/sdk is the whole install.

Registry: templates, consoles, games and controllers live in their own repo; open a PR there to contribute one.

Full steps, including running from source, are in the install guide. Releases, Changelog and Issues link alongside.

Install the SDK from npm

The Kitty SDK gives your own scripts and tools typed calls for manifests and sandbox lifecycle. It's on npm as @kitty-game-composer/sdk under the MIT licence. This is the whole install. The package name links to https://www.npmjs.com/package/@kitty-game-composer/sdk.

$ npm i @kitty-game-composer/sdk

$ pipx install kitty-game-composer

The kitty command line tool is packaged as kitty-game-composer for pipx, with an npm launcher, @kitty-game-composer/cli. Neither is published yet; the install guide at https://github.com/EnzoVezzaro/game-composer/blob/main/docs/INSTALL.md has the current steps.

The desktop app is separate. It needs Python 3.10 or newer, Node.js with npm, and the Kiri CLI on your PATH.

Prefer running the desktop app from source? The collapsed note points at the desktop README and keeps the five commands from the repository root.

## Questions

Does Kitty need Docker?

No. Kitty calls the Kiri CLI by argument vector. There is no user-managed Docker daemon, Compose file or image to install.

Which hosts work today?

Linux is the target host and the only guest OS in scope. macOS is the development host, with Kiri running through its VM. Windows and SteamOS are out of scope.

Can I use my own ROM?

Yes. The wizard takes a local ROM file and checks it against the SHA-256 declared in the manifest before launch.

Does Kitty stream to other players?

No. Player links bind to loopback. Native remote streaming, a public catalog and cross-host scheduling are not implemented.

Where do saves go?

Save and user-data directories are declared in the manifest and stay inside the project. Down removes Kiri containers and keeps those directories.

## Footer

Get Kitty

Open source under MIT. Third-party code and assets keep their own licences.

Kitty

Catalog

Preview

Create

Overview

Evidence

Questions

Read the docs

Repository

Source: GitHub, Registry, Releases, Changelog, Issues and npm (https://www.npmjs.com/package/@kitty-game-composer/sdk). Get Kitty buttons point to the `#start` install section, not to the private app repo.

Kitty

MIT licence

© 2026 Kitty
