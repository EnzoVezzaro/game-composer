import type { GameComposerManifest, LibrarySourceRequest } from "../src/index.js";

const pin = "a".repeat(64);
const manifest = {
  apiVersion: "gamecomposer.dev/v0.2",
  name: "mixed",
  template: { url: "https://example.test/gamecomposer.yml", sha256: pin },
  runtime: { engine: "kiri" },
  services: {
    nes: {
      console: { platform: "nes" },
      environment: { os: "linux", image: `python:3.12-alpine@sha256:${pin}`, command: ["/usr/bin/env"], args: [], workingDir: "/gamecomposer", env: {} },
      emulator: { source: { url: "https://example.test/core.js", sha256: pin }, executable: "/usr/local/bin/python", args: [] },
      game: { title: "Local", source: { path: "/srv/games/green.nes", sha256: pin } },
      controls: { gamepads: 1, mapping: {}, profile: { path: "./controller/pad.json" } },
      resources: { cpus: 1, memory: "256MiB" },
      storage: { saves: "./data/saves", writable: "./data/user", mounts: [{ source: { url: "https://example.test/x", sha256: pin }, target: "/opt/x" }] },
      network: { mode: "bridge" },
      outputs: { video: "browser-local", audio: "none" },
      lifecycle: { restart: "never", stopGraceSeconds: 3 },
    },
  },
} satisfies GameComposerManifest;

const byUrl: LibrarySourceRequest = { kind: "console", url: "https://example.test/core.js", sha256: pin, baseId: "jsnes-nes" };
const byPath: LibrarySourceRequest = { kind: "controller", path: "/home/me/pad.json" };
// @ts-expect-error a URL source needs its sha256 pin
const missingPin: LibrarySourceRequest = { kind: "game", url: "https://example.test/g.nes" };

void manifest; void byUrl; void byPath; void missingPin;
