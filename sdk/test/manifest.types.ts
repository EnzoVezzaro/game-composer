import type { GameComposerManifest } from "../src/config.js";

const manifest = {
  apiVersion: "gamecomposer.dev/v0.2",
  name: "color-arcade",
  runtime: { engine: "kiri" },
  services: {
    nes: {
      console: { platform: "nes" },
      environment: {
        os: "linux",
        build: "./examples/nes/image",
        command: ["/usr/bin/env"],
        args: [],
        workingDir: "/gamecomposer",
        env: {},
      },
      emulator: {
        source: {
          url: "https://example.test/emulator.js",
          sha256: "a".repeat(64),
        },
        executable: "/usr/bin/python",
        args: ["serve.py"],
      },
      game: {
        title: "Homebrew Demo",
        source: { path: "./games/demo.nes" },
      },
      controls: { gamepads: 1, mapping: { a: "south" } },
      resources: { cpus: 1, memory: "256MiB" },
      storage: { saves: "./data/saves", writable: "./data/user" },
      network: { mode: "bridge" },
      outputs: { video: "browser-local", audio: "none", port: 8080 },
      lifecycle: { restart: "never", stopGraceSeconds: 3 },
    },
  },
} satisfies GameComposerManifest;

void manifest;
