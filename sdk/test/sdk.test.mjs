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

test("parseConfig rejects malformed YAML and non-mapping roots with source context", () => {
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

test("client forwards up, down, and status through its adapter", async () => {
  const requests = [];
  const client = createGameComposerClient({
    async invoke(request) {
      requests.push(request);
      return { operation: request.operation };
    },
  });
  const options = { projectDirectory: "/project", configPath: "/project/gamecomposer.yml" };
  assert.deepEqual(await client.up(options), { operation: "up" });
  assert.deepEqual(await client.down(options), { operation: "down" });
  assert.deepEqual(await client.status(options), { operation: "status" });
  assert.deepEqual(requests.map(({ operation }) => operation), ["up", "down", "status"]);
  assert.equal(requests[0].configPath, options.configPath);
  assert.deepEqual(requests[0], { ...options, operation: "up" });
});

test("lifecycle calls pass cancellation signals and default to no path overrides", async () => {
  const requests = [];
  const controller = new AbortController();
  const client = createGameComposerClient({
    async invoke(request) {
      requests.push(request);
      return request.operation;
    },
  });

  assert.equal(await client.up({ signal: controller.signal }), "up");
  assert.deepEqual(requests, [{ operation: "up", signal: controller.signal }]);
  assert.equal(await client.status(), "status");
  assert.deepEqual(requests[1], { operation: "status" });
});

test("lifecycle calls preserve adapter failures", async () => {
  const failure = new Error("adapter unavailable");
  const client = createGameComposerClient({
    async invoke() {
      throw failure;
    },
  });

  await assert.rejects(client.down(), (error) => error === failure);
});
