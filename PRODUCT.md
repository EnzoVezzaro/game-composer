# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Creators who publish and launch console sandboxes without touching the CLI, and developers who debug manifests, ports and sandbox instances. Both audiences are equally important; the desktop UI must serve them at once.

## Product Purpose

Kitty declares and launches Kiri-backed game environments from portable manifests. The desktop app lets a user browse a remote catalog of templates, consoles, games and controllers, preview a manifest without creating anything, run a step-by-step wizard that creates a sandbox only on Create, edit and validate the manifest in place, and see the status and details of every running sandbox.

## Positioning

A portable manifest is the unit of work: the same YAML runs in the CLI and in the desktop app, with verified local files and named sandbox instances rather than a single implicit container.

## Operating Context

Real Kiri sandboxes, local ROM files chosen from the user's computer, Docker-style instances per project, and a macOS menu bar status item with live insight. The app runs on macOS as the development host; Linux is the target host.

## Capabilities and Constraints

- Electron shell with a plain HTML/CSS/JavaScript renderer; keep the existing stack, routes, IPC contract and tests.
- Remote registry catalog plus a local library that never uploads the user's own files.
- Wizard covers the manifest schema, accepts local ROMs by file picker and drag/drop, and writes path plus SHA-256.
- All sandboxes overview reads live Kiri state; several instances of the same project can run at once.
- Product name is Kitty; the cat brand asset is a binding identity commitment and must stay.
- The documented contrast defect (dark-on-dark headings under system-light theme) was fixed by giving each theme a whole palette; see DESIGN.md.
- Visual direction comes from DESIGN.md, which maps three external references onto these screens. It changes no product fact, route, workflow or copy.

## Brand Commitments

Name: Kitty. Logo: the existing cat brand asset (same file names, do not substitute a fox or a generic mark). Preserve all product facts, workflows and terminology.

## Evidence on Hand

Real-app acceptance screenshots under desktop/docs/screenshots/174/ (registry, preview, wizard, manifest validation, overview) and /175/ (native menu). Green suites: pytest 215, desktop 185, SDK 18. Real two-session Kiri MVP gate PASS under tests/e2e-desktop/artifacts/nes-sandbox/.

## Product Principles

- One portable manifest drives CLI and desktop alike.
- Preview before creation; create only on an explicit Create action.
- Show live runtime truth, never a simulated sandbox.
- Keep identity and assets stable while improving how work is read and done.

## Accessibility & Inclusion

Visible text must meet contrast in both light and dark system themes; controls must be keyboard reachable with a visible focus state.
