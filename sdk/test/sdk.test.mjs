import assert from "node:assert/strict";
import test from "node:test";
import { createGameComposerClient, ConfigParseError, parseConfig } from "../dist/index.js";
import { ConfigSourceValidationError } from "../dist/config.js";

const HASH = "a".repeat(64);
const urlSourceConfig = (source) =>
  `services:\n  demo:\n    game:\n      source:\n${source.split("\n").map((line) => `        ${line}`).join("\n")}\n`;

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

test("parseConfig accepts valid URL sources and ignores non-URL sources", () => {
  for (const valid of [
    `url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: 1`,
    `url: https://example.com/game.zip\nsha256: ${"A".repeat(64)}`,
    "path: ./local/game",
  ]) {
    assert.doesNotThrow(() => parseConfig(urlSourceConfig(valid)), valid);
  }
});

test("parseConfig rejects invalid URL sources with typed, coded errors", () => {
  const cases = [
    ["url: 42", "invalid_url"],
    ["url: not a url", "invalid_url"],
    [`url: http://example.com/game.zip\nsha256: ${HASH}`, "insecure_url"],
    [`url: file:///etc/passwd\nsha256: ${HASH}`, "insecure_url"],
    ["url: https://example.com/game.zip", "invalid_sha256"],
    ["url: https://example.com/game.zip\nsha256: short", "invalid_sha256"],
    [`url: https://example.com/game.zip\nsha256: ${"a".repeat(65)}`, "invalid_sha256"],
    [`url: https://example.com/game.zip\nsha256: ${"g".repeat(64)}`, "invalid_sha256"],
    [`url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: 0`, "invalid_max_bytes"],
    [`url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: -5`, "invalid_max_bytes"],
    [`url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: 1.5`, "invalid_max_bytes"],
    [`url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: "10"`, "invalid_max_bytes"],
    [`url: https://example.com/game.zip\nsha256: ${HASH}\nmaxBytes: .inf`, "invalid_max_bytes"],
  ];
  for (const [source, code] of cases) {
    assert.throws(() => parseConfig(urlSourceConfig(source), { sourceName: "sample.yml" }), (error) => {
      assert.ok(error instanceof ConfigSourceValidationError, source);
      assert.equal(error.name, "ConfigSourceValidationError");
      assert.equal(error.code, code, source);
      assert.equal(error.sourceName, "sample.yml");
      assert.equal(error.sourcePath, "services.demo.game.source");
      assert.match(error.message, /^sample\.yml: services\.demo\.game\.source: /);
      return true;
    });
  }
});

test("parseConfig validates emulator URL sources too", () => {
  const yaml = "services:\n  demo:\n    emulator:\n      source:\n        url: http://example.com/emu\n";
  assert.throws(() => parseConfig(yaml), (error) => {
    assert.ok(error instanceof ConfigSourceValidationError);
    assert.equal(error.sourcePath, "services.demo.emulator.source");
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
  assert.deepEqual(requests.map((request) => request.operation), ["up", "status", "down"]);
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
  assert.deepEqual(requests.map((request) => request.operation), ["up", "status"]);
});

test("client propagates adapter failures without converting them to success", async () => {
  const failure = new Error("runtime unavailable");
  const client = createGameComposerClient({ invoke: async () => { throw failure; } });
  await assert.rejects(client.down(), (error) => error.name === "LifecycleTransportError" && error.cause === failure);
});

test("lifecycle errors share a typed base class", async () => {
  const { LifecycleError, LifecycleTimeoutError, LifecycleAbortedError, LifecycleTransportError } =
    await import("../dist/lifecycle.js");
  for (const ErrorClass of [LifecycleTimeoutError, LifecycleAbortedError, LifecycleTransportError]) {
    assert.ok(ErrorClass.prototype instanceof LifecycleError);
  }
  const error = new LifecycleTimeoutError("status", 10);
  assert.equal(error.name, "LifecycleTimeoutError");
  assert.equal(error.operation, "status");
});

test("timeout aborts the signal forwarded to the adapter", async () => {
  const { LifecycleTimeoutError } = await import("../dist/lifecycle.js");
  let seen;
  const client = createGameComposerClient({
    invoke(request) {
      seen = request.signal;
      return new Promise(() => {});
    },
  });
  await assert.rejects(client.status({ timeoutMs: 5 }), LifecycleTimeoutError);
  assert.equal(seen.aborted, true);
  assert.ok(seen.reason instanceof LifecycleTimeoutError);
});

test("caller abort rejects with LifecycleAbortedError and cancels the adapter", async () => {
  const { LifecycleAbortedError } = await import("../dist/lifecycle.js");
  let seen;
  const client = createGameComposerClient({
    invoke(request) {
      seen = request.signal;
      return new Promise(() => {});
    },
  });
  const controller = new AbortController();
  const pending = client.down({ signal: controller.signal, timeoutMs: 1000 });
  controller.abort("user cancelled");
  await assert.rejects(pending, (error) => {
    assert.ok(error instanceof LifecycleAbortedError);
    assert.equal(error.operation, "down");
    assert.equal(error.cause, "user cancelled");
    return true;
  });
  assert.equal(seen.aborted, true);
});

test("pre-aborted signal rejects without invoking the adapter", async () => {
  const { LifecycleAbortedError } = await import("../dist/lifecycle.js");
  let calls = 0;
  const client = createGameComposerClient({ invoke: async () => { calls += 1; } });
  await assert.rejects(client.up({ signal: AbortSignal.abort() }), LifecycleAbortedError);
  assert.equal(calls, 0);
});

test("adapter failures become LifecycleTransportError with the original cause", async () => {
  const { LifecycleTransportError } = await import("../dist/lifecycle.js");
  const original = new Error("adapter exploded");
  const asyncClient = createGameComposerClient({ invoke: async () => { throw original; } });
  const syncClient = createGameComposerClient({ invoke() { throw original; } });
  for (const client of [asyncClient, syncClient]) {
    await assert.rejects(client.status(), (error) => {
      assert.ok(error instanceof LifecycleTransportError);
      assert.equal(error.operation, "status");
      assert.equal(error.cause, original);
      return true;
    });
  }
});

test("a result that arrives before the timeout resolves and does not mutate options", async () => {
  const client = createGameComposerClient({ invoke: async (request) => request.operation });
  const options = Object.freeze({ projectDirectory: "/p", timeoutMs: 1000 });
  assert.equal(await client.up(options), "up");
  assert.deepEqual(options, { projectDirectory: "/p", timeoutMs: 1000 });
});

test("non-number timeout values are rejected", async () => {
  const client = createGameComposerClient({ invoke: async () => "unexpected" });
  await assert.rejects(client.up({ timeoutMs: "5" }), RangeError);
  await assert.rejects(client.up({ timeoutMs: -1 }), RangeError);
});

test("services, instance and newInstance reach the transport unchanged", async () => {
  const seen = [];
  const client = createGameComposerClient({ invoke: async (request) => { seen.push(request); return "ok"; } });
  await client.up({ configPath: "/p/gamecomposer.yml", services: ["nes"], newInstance: true });
  await client.down({ configPath: "/p/gamecomposer.yml", services: ["nes"], instance: "2" });
  assert.deepEqual(seen.map(({ operation, services, instance, newInstance }) => ({ operation, services, instance, newInstance })), [
    { operation: "up", services: ["nes"], instance: undefined, newInstance: true },
    { operation: "down", services: ["nes"], instance: "2", newInstance: undefined },
  ]);
});

const H = "b".repeat(64);
const registryEntries = [
  { kind: "template", id: "10-console-duo", name: "Duo", consoles: ["nes", "snes"], files: [], manifest: { path: "m", size: 1, sha256: H }, assets: [] },
  { kind: "console", id: "ejs-gba-mgba", name: "Game Boy Advance (EmulatorJS mGBA)", platform: "gba", model: "Game Boy Advance", core: "gba", files: [], supportedControls: [], buildContext: "x", emulator: { name: "mGBA", version: "4.2.3", source: { url: "https://cdn.test/l.js", sha256: H } } },
  { kind: "console", id: "ejs-a2600-stella", name: "Atari 2600", platform: "a2600", core: "stella2014", files: [], supportedControls: [], buildContext: "x", emulator: { name: "stella", version: "1", source: { url: "https://cdn.test/l.js", sha256: H } } },
  { kind: "game", id: "db-xniq", name: "xniq", platform: "gba", consoles: ["ejs-gba-mgba"], tags: ["homebrew"], files: [], rom: { fileName: "x.gba", bundled: false, url: "https://rom.test/x.gba", sha256: H } },
  { kind: "controller", id: "phone-virtual", name: "Phone", virtual: true, gamepads: 1, buttons: [], files: [], defaultMapping: { gba: {}, nes: {} } },
  { kind: "controller", id: "xbox-pad", name: "Xbox", gamepads: 1, buttons: [], files: [], defaultMapping: { gba: {}, nes: {}, snes: {} } },
  { kind: "controller", id: "gba-pad", name: "GBA pad", gamepads: 1, buttons: [], files: [], defaultMapping: { gba: { a: "south" } } },
  { kind: "controller", id: "legacy-pad", name: "Old pad", gamepads: 1, buttons: [], files: [] },
];

test("registry helpers: entryPlatforms covers every kind", async () => {
  const { entryPlatforms } = await import("../dist/index.js");
  const ids = Object.fromEntries(registryEntries.map((e) => [e.id, entryPlatforms(e)]));
  assert.deepEqual(ids["10-console-duo"], ["nes", "snes"]);
  assert.deepEqual(ids["ejs-gba-mgba"], ["gba"]);
  assert.deepEqual(ids["db-xniq"], ["gba"]);
  assert.deepEqual(ids["xbox-pad"], ["gba", "nes", "snes"]);
  assert.deepEqual(ids["legacy-pad"], []);
});

test("registry helpers: filterEntries matches kind, platform and text like the CLI", async () => {
  const { filterEntries } = await import("../dist/index.js");
  const ids = (filter) => filterEntries(registryEntries, filter).map((e) => e.id);
  assert.deepEqual(ids({ platform: "GBA", kind: "controller" }), ["phone-virtual", "xbox-pad", "gba-pad"]);
  assert.deepEqual(ids({ platform: "ejs-gba-mgba" }), ["db-xniq"]);
  assert.deepEqual(ids({ query: "stella" }), ["ejs-a2600-stella"]);
  assert.deepEqual(ids({ query: "homebrew", kind: "game" }), ["db-xniq"]);
  assert.equal(filterEntries(registryEntries).length, registryEntries.length);
});

test("registry helpers: defaultController prefers dedicated, then generic, then virtual pads", async () => {
  const { defaultController } = await import("../dist/index.js");
  assert.equal(defaultController(registryEntries, "gba")?.id, "gba-pad");
  assert.equal(defaultController(registryEntries, "nes")?.id, "xbox-pad");
  assert.equal(defaultController(registryEntries.filter((e) => e.id !== "xbox-pad"), "nes")?.id, "phone-virtual");
  assert.equal(defaultController(registryEntries, "vb"), undefined);
});

test("registry helpers: registryIndexUrl pins a commit", async () => {
  const { registryIndexUrl, REGISTRY_REPO } = await import("../dist/index.js");
  assert.equal(registryIndexUrl("a".repeat(40)), `https://raw.githubusercontent.com/${REGISTRY_REPO}/${"a".repeat(40)}/index.json`);
  assert.throws(() => registryIndexUrl("main"), TypeError);
});
