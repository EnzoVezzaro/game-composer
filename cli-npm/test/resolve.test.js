'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  GUARD_ENV,
  isPythonScript,
  pathCandidates,
  findKittyOnPath,
  pythonCandidates,
  resolveKitty,
} = require('../lib/resolve.js');

const LAUNCHER = path.resolve(__dirname, '..', 'bin', 'kitty.js');
const posixOnly = { skip: process.platform === 'win32' ? 'POSIX PATH layout' : false };

function tmpdir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeExe(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  fs.chmodSync(file, 0o755);
  return file;
}

const noPython = () => ({ status: 1 });

test('isPythonScript accepts pip and pipx console scripts', () => {
  assert.equal(isPythonScript('#!/home/u/.local/pipx/venvs/kitty/bin/python\nimport sys\n'), true);
  assert.equal(isPythonScript('#!/usr/bin/env python3\n'), true);
  // pip's form for interpreter paths that are too long or contain spaces
  assert.equal(isPythonScript("#!/bin/sh\n'''exec' \"/a b/python3.12\" \"$0\" \"$@\"\n' '''\n"), true);
});

test('isPythonScript rejects node shims, this launcher and native binaries', () => {
  assert.equal(isPythonScript('#!/usr/bin/env node\nrequire("x")\n'), false);
  assert.equal(isPythonScript('#!/usr/bin/env node\n// kitty-game-composer-npm-launcher\n'), false);
  assert.equal(isPythonScript('#!/usr/bin/env python3\n# kitty-game-composer-npm-launcher\n'), false);
  assert.equal(isPythonScript('\x7fELF\x02\x01\x01python'), false);
  assert.equal(isPythonScript('import sys  # python, but no shebang'), false);
  assert.equal(isPythonScript(null), false);
});

test('pathCandidates splits PATH per platform', () => {
  assert.deepEqual(pathCandidates('kitty', { PATH: '/a::/b' }, 'linux'), ['/a/kitty', '/b/kitty']);
  const win = pathCandidates('kitty', { Path: 'C:\\x;C:\\y' }, 'win32');
  assert.equal(win.length, 2);
  assert.ok(win.every((p) => p.endsWith('kitty.exe')));
});

test('pythonCandidates puts overrides first and drops duplicates', () => {
  assert.deepEqual(
    pythonCandidates({ KITTY_PYTHON: '/opt/py', GAMECOMPOSER_PYTHON: 'python3' }, 'linux'),
    ['/opt/py', 'python3', 'python'],
  );
});

test('finds a Python kitty after skipping a native binary and a node shim', posixOnly, (t) => {
  const dir = tmpdir(t);
  writeExe(path.join(dir, 'native', 'kitty'), '\x7fELF binary of a terminal emulator');
  writeExe(path.join(dir, 'npm', 'kitty'), '#!/usr/bin/env node\nconsole.log(1)\n');
  const py = writeExe(path.join(dir, 'pipx', 'kitty'), '#!/usr/bin/env python3\nimport sys\n');
  const env = { PATH: ['native', 'npm', 'pipx'].map((d) => path.join(dir, d)).join(':') };
  assert.equal(findKittyOnPath({ env, platform: 'linux', selfPath: LAUNCHER }), py);
});

test('follows a pipx symlink to the real script', posixOnly, (t) => {
  const dir = tmpdir(t);
  const real = writeExe(path.join(dir, 'venv', 'bin', 'kitty'), '#!/x/venv/bin/python\n');
  fs.mkdirSync(path.join(dir, 'bin'));
  fs.symlinkSync(real, path.join(dir, 'bin', 'kitty'));
  const env = { PATH: path.join(dir, 'bin') };
  assert.equal(findKittyOnPath({ env, platform: 'linux' }), path.join(dir, 'bin', 'kitty'));
});

test('recursion guard: a symlink to this launcher on PATH is skipped', posixOnly, (t) => {
  const dir = tmpdir(t);
  fs.symlinkSync(LAUNCHER, path.join(dir, 'kitty'));
  const env = { PATH: dir };
  assert.equal(findKittyOnPath({ env, platform: 'linux', selfPath: LAUNCHER }), null);
});

test('recursion guard: a non-executable file is skipped', posixOnly, (t) => {
  const dir = tmpdir(t);
  fs.writeFileSync(path.join(dir, 'kitty'), '#!/usr/bin/env python3\n');
  fs.chmodSync(path.join(dir, 'kitty'), 0o644);
  assert.equal(findKittyOnPath({ env: { PATH: dir }, platform: 'linux' }), null);
});

test('recursion guard: with the guard env set, PATH is not searched', posixOnly, (t) => {
  const dir = tmpdir(t);
  writeExe(path.join(dir, 'kitty'), '#!/usr/bin/env python3\n');
  const env = { PATH: dir, [GUARD_ENV]: '1' };
  assert.equal(resolveKitty({ env, platform: 'linux', run: noPython }), null);
  assert.equal(resolveKitty({ env: { PATH: dir }, platform: 'linux', run: noPython }).via, 'path');
});

test('falls back to python -m gamecomposer.cli when importable', () => {
  const calls = [];
  const run = (cmd, args) => {
    calls.push([cmd, ...args]);
    return { status: cmd === 'python3' ? 0 : 1 };
  };
  const got = resolveKitty({ env: { PATH: '' }, platform: 'linux', run });
  assert.deepEqual(got, { command: 'python3', args: ['-m', 'gamecomposer.cli'], via: 'python' });
  assert.deepEqual(calls, [['python3', '-c', 'import gamecomposer.cli']]);
});

test('KITTY_PYTHON is tried before python3', () => {
  const tried = [];
  const run = (cmd) => { tried.push(cmd); return { status: 0 }; };
  const got = resolveKitty({ env: { PATH: '', KITTY_PYTHON: '/opt/py' }, platform: 'linux', run });
  assert.equal(got.command, '/opt/py');
  assert.deepEqual(tried, ['/opt/py']);
});

test('spawn errors count as not importable', () => {
  const run = () => ({ error: new Error('ENOENT'), status: null });
  assert.equal(resolveKitty({ env: { PATH: '' }, platform: 'linux', run }), null);
});
