'use strict';

// Runs bin/kitty.js as a real process against fake PATH entries.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const LAUNCHER = path.resolve(__dirname, '..', 'bin', 'kitty.js');
const posixOnly = { skip: process.platform === 'win32' ? 'POSIX shell scripts' : false };

function tmpdir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-launch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeExe(file, body) {
  fs.writeFileSync(file, body);
  fs.chmodSync(file, 0o755);
}

function launch(args, env) {
  return spawnSync(process.execPath, [LAUNCHER, ...args], {
    env: { ...env, PATH: env.PATH },
    encoding: 'utf8',
    timeout: 20000,
  });
}

test('forwards argv, stdout and the exit code of the Python kitty', posixOnly, (t) => {
  const dir = tmpdir(t);
  // Starts with a Python shebang line so the resolver accepts it, but is run
  // by sh so the test does not need a specific Python on the host.
  writeExe(
    path.join(dir, 'kitty'),
    '#!/bin/sh\n# python console script stand-in\necho "args:$*"\necho "guard:$KITTY_NPM_LAUNCHER"\nexit 3\n',
  );
  const res = launch(['ls', '--json'], { PATH: dir });
  assert.equal(res.status, 3, res.stderr);
  assert.match(res.stdout, /^args:ls --json$/m);
  assert.match(res.stdout, /^guard:1$/m);
});

test('prints the install hint and exits 127 when nothing is installed', (t) => {
  const dir = tmpdir(t);
  const res = launch(['--help'], { PATH: dir, KITTY_PYTHON: path.join(dir, 'no-such-python') });
  assert.equal(res.status, 127);
  assert.match(res.stderr, /pipx install kitty-game-composer/);
  assert.equal(res.stdout, '');
});

test('a wrapper on PATH that calls the launcher again does not loop', posixOnly, (t) => {
  const dir = tmpdir(t);
  // Looks like a Python script to the resolver but re-enters the launcher.
  writeExe(
    path.join(dir, 'kitty'),
    `#!/bin/sh\n# python\nexec "${process.execPath}" "${LAUNCHER}" "$@"\n`,
  );
  const res = launch(['ps'], { PATH: dir, KITTY_PYTHON: path.join(dir, 'no-such-python') });
  // Second launcher sees the guard, skips PATH, finds no Python, and stops.
  assert.equal(res.status, 127);
  assert.match(res.stderr, /pipx install kitty-game-composer/);
});
