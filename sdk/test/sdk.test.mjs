import assert from "node:assert/strict";
import test from "node:test";
import { createGameComposerClient, ConfigParseError, parseConfig } from "../dist/index.js";

test("parseConfig returns a read-only mapping and preserves nested values", () => {
  const config = parseConfig("name: demo\ncustom:\n  enabled: true\n");
  assert.equal(config.name, "demo");
  assert.deepEqual(config.custom, { enabled: true });
  assert.equal(Object.isFrozen(config), true);
});

test("parseConfig preserves unknown keys and accepts an empty mapping", () => {
  assert.deepEqual(parseConfig("{}\n"), {});
  assert.deepEqual(parseConfig("version: 1\nfutureField:\n  nested: value\n"), {
    version: 1,
    futureField: { nested: "value" },
  });
});

test("parseConfig reads YAML using the v0.2 manifest structure", () => {
  const manifest = parseConfig(`apiVersion: gamecomposer.dev/v0.2
name: color-arcade
runtime:
  engine: kiri
services:
  nes:
    console: { platform: nes }
    environment:
      os: linux
      build: ./examples/nes/image
      command: [/usr/bin/env]
      args: []
      workingDir: /gamecomposer
      env: {}
    emulator:
      source:
        url: https://example.test/emulator.js
        sha256: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
      executable: /usr/bin/python
      args: [serve.py]
    game:
      title: Homebrew Demo
      source: { path: ./games/demo.nes }
    controls: { gamepads: 1, mapping: { a: south } }
    resources: { cpus: 1, memory: 256MiB }
    storage: { saves: ./data/saves, writable: ./data/user }
    network: { mode: bridge }
    outputs: { video: browser-local, audio: none, port: 8080 }
    lifecycle: { restart: never, stopGraceSeconds: 3 }
`);
  assert.equal(manifest.apiVersion, "gamecomposer.dev/v0.2");
  assert.equal(manifest.runtime.engine, "kiri");
  assert.deepEqual(manifest.services.nes.game.source, { path: "./games/demo.nes" });
  assert.equal(manifest.services.nes.outputs.port, 8080);
});

test("parseConfig rejects malformed YAML, non-mapping roots, null, and duplicates", () => {
  assert.throws(() => parseConfig("name: [", { sourceName: "sample.yml" }), (error) => {
    assert.ok(error instanceof ConfigParseError);
    assert.match(error.message, /^sample\.yml:/);
    return true;
  });
  assert.throws(() => parseConfig("- item\n"), ConfigParseError);
  assert.throws(() => parseConfig("null\n"), ConfigParseError);
  assert.throws(() => parseConfig("name: first\nname: second\n"), (error) => {
    assert.ok(error instanceof ConfigParseError);
    assert.match(error.message, /^gamecomposer\.yml:/);
    return true;
  });
});

test("client forwards up, status, and down requests and preserves adapter results", async () => {
  const requests = [];
  const controller = new AbortController();
  const options = {
    projectDirectory: "/project",
    configPath: "/project/gamecomposer.yml",
    signal: controller.signal,
  };
  const expected = (operation) => ({ operation, services: ["nes"], state: "running" });
  const client = createGameComposerClient({
    async invoke(request) {
      requests.push(request);
      return expected(request.operation);
    },
  });
  assert.deepEqual(await client.up(options), expected("up"));
  assert.deepEqual(await client.status(options), expected("status"));
  assert.deepEqual(await client.down(options), expected("down"));
  assert.deepEqual(requests, ["up", "status", "down"].map((operation) => ({ ...options, operation })));
});

test("lifecycle calls default to no path overrides", async () => {
  const requests = [];
  const client = createGameComposerClient({
    async invoke(request) {
      requests.push(request);
      return request.operation;
    },
  });
  assert.equal(await client.up(), "up");
  assert.equal(await client.status(), "status");
  assert.deepEqual(requests, [{ operation: "up" }, { operation: "status" }]);
});

test("client propagates adapter failures without converting them to success", async () => {
  const failure = new Error("runtime unavailable");
  const client = createGameComposerClient({ invoke: async () => { throw failure; } });
  await assert.rejects(client.down(), (error) => error === failure);
});
