import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { localPathProblem, manifestSources, parseConfig } from "../dist/index.js";
import { ConfigSourceValidationError } from "../dist/config.js";

const example = (name) => readFileSync(new URL(`../../examples/sources/${name}/gamecomposer.yml`, import.meta.url), "utf8");
const HASH = "a".repeat(64);

for (const name of ["local", "remote", "mixed"]) {
  test(`parseConfig accepts the ${name} sources example`, () => {
    const config = parseConfig(example(name));
    const labels = manifestSources(config).map(([label]) => label);
    assert.ok(labels.includes("services.nes.controls.profile"));
    assert.ok(labels.includes("template") || name === "mixed");
  });
}

test("manifestSources lists every kind in both forms", () => {
  const forms = (name) => Object.fromEntries(manifestSources(parseConfig(example(name)))
    .map(([label, source]) => [label, "url" in source ? "url" : "path"]));
  assert.equal(forms("local")["services.nes.game.source"], "path");
  assert.equal(forms("remote")["services.nes.storage.mounts[0].source"], "url");
  assert.equal(forms("mixed")["services.nes.emulator.source"], "url");
  assert.equal(forms("mixed")["services.nes.game.source"], "path");
});

const withSource = (where, source) => {
  const text = example("local");
  const doc = parseConfig(text);
  const copy = JSON.parse(JSON.stringify(doc));
  const service = copy.services.nes;
  if (where === "game") service.game.source = source;
  if (where === "emulator") service.emulator.source = source;
  if (where === "profile") service.controls.profile = source;
  if (where === "mount") service.storage.mounts = [{ source, target: "/opt/x" }];
  if (where === "template") copy.template = source;
  return JSON.stringify(copy);
};

for (const where of ["game", "emulator", "profile", "mount", "template"]) {
  test(`${where}: absolute and ./ paths are accepted`, () => {
    parseConfig(withSource(where, { path: "/srv/games/a.bin" }));
    parseConfig(withSource(where, { path: "./a/b.bin" }));
  });
  for (const bad of ["../escape.bin", "./a/../../b", "/srv/../etc/passwd", "relative.bin", "file:///etc/passwd", "~/a.bin"]) {
    test(`${where}: unsafe path ${bad} is rejected`, () => {
      assert.throws(() => parseConfig(withSource(where, { path: bad })),
        (error) => error instanceof ConfigSourceValidationError && error.code === "invalid_path");
    });
  }
  for (const [url, code] of [["http://x.test/a", "insecure_url"], ["file:///etc/passwd", "insecure_url"],
    ["https://u:p@x.test/a", "insecure_url"], ["not a url", "invalid_url"]]) {
    test(`${where}: URL ${url} is rejected with ${code}`, () => {
      assert.throws(() => parseConfig(withSource(where, { url, sha256: HASH })),
        (error) => error instanceof ConfigSourceValidationError && error.code === code);
    });
  }
  test(`${where}: a URL without a sha256 pin is rejected`, () => {
    assert.throws(() => parseConfig(withSource(where, { url: "https://x.test/a" })),
      (error) => error.code === "invalid_sha256" && error.sourcePath.length > 0);
  });
}

test("runtime image digest and build path are validated", () => {
  const doc = JSON.parse(JSON.stringify(parseConfig(example("remote"))));
  doc.services.nes.environment.image = "python:3.12@sha256:short";
  assert.throws(() => parseConfig(JSON.stringify(doc)), (error) => error.code === "invalid_image");
  const local = JSON.parse(JSON.stringify(parseConfig(example("local"))));
  local.services.nes.environment.build = "../image";
  assert.throws(() => parseConfig(JSON.stringify(local)), (error) => error.code === "invalid_path");
});

test("localPathProblem explains each rejection", () => {
  assert.equal(localPathProblem("./ok/file"), null);
  assert.equal(localPathProblem("/abs/file"), null);
  assert.match(localPathProblem("https://x"), /URL/);
  assert.match(localPathProblem("x/y"), /start with/);
  assert.match(localPathProblem("./a/../b"), /segments/);
});
