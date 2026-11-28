import assert from "node:assert/strict";
import test from "node:test";
import { createGameComposerClient, ConfigParseError, parseConfig } from "../dist/index.js";

test("parseConfig returns a read-only mapping and preserves nested values", () => {
  const config = parseConfig("name: demo\ncustom:\n  enabled: true\n");
  assert.equal(config.name, "demo");
  assert.deepEqual(config.custom, { enabled: true });
  assert.equal(Object.isFrozen(config), true);
});

test("parseConfig rejects malformed YAML and non-mapping roots with source context", () => {
  assert.throws(() => parseConfig("name: [", { sourceName: "sample.yml" }), (error) => {
    assert.ok(error instanceof ConfigParseError);
    assert.match(error.message, /^sample\.yml:/);
    return true;
  });
  assert.throws(() => parseConfig("- item\n"), ConfigParseError);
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
});
