'use strict';

// Finds the Python Kitty CLI (PyPI: kitty-game-composer) without running it.
// Order: a Python `kitty` script on PATH, then `<python> -m gamecomposer.cli`.
// Everything that touches the system is injectable so the tests stay hermetic.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Written into the child environment so a launcher started by a launcher
// (for example through a wrapper script on PATH) never searches PATH again.
const GUARD_ENV = 'KITTY_NPM_LAUNCHER';
// Present in bin/kitty.js; a PATH entry containing it is this launcher.
const LAUNCHER_MARKER = 'kitty-game-composer-npm-launcher';
const INSTALL_HINT = [
  'kitty: the Kitty CLI (Python) is not installed.',
  '',
  'Install it with:',
  '  pipx install kitty-game-composer',
  '',
  'or, inside a virtual environment:',
  '  python3 -m pip install kitty-game-composer',
  '',
  'Then run this command again. Set KITTY_PYTHON to pick a specific interpreter.',
].join('\n');
const NOT_FOUND_EXIT = 127;
const HEAD_BYTES = 512;

function readHead(file, fsImpl = fs) {
  let fd;
  try {
    fd = fsImpl.openSync(file, 'r');
    const buf = Buffer.alloc(HEAD_BYTES);
    const n = fsImpl.readSync(fd, buf, 0, HEAD_BYTES, 0);
    return buf.subarray(0, n).toString('utf8');
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { fsImpl.closeSync(fd); } catch { /* already closed */ }
    }
  }
}

function realpath(file, fsImpl = fs) {
  try {
    return fsImpl.realpathSync(file);
  } catch {
    return null;
  }
}

// pip and pipx write console scripts as text with a Python shebang, either
// `#!/path/python` or the `#!/bin/sh` + `exec python` form for long paths.
// Native binaries (such as the unrelated kitty terminal emulator) and npm
// shims fail this check.
function isPythonScript(head) {
  if (typeof head !== 'string' || !head.startsWith('#!')) return false;
  if (head.includes(LAUNCHER_MARKER)) return false;
  const firstLines = head.split('\n').slice(0, 3).join('\n');
  return /python/i.test(firstLines);
}

function pathCandidates(name, env, platform) {
  const pathVar = env.PATH ?? env.Path ?? '';
  const delimiter = platform === 'win32' ? ';' : ':';
  // On Windows pip installs kitty.exe; npm's kitty.cmd / kitty.ps1 shims are skipped.
  const names = platform === 'win32' ? [`${name}.exe`] : [name];
  const out = [];
  for (const dir of pathVar.split(delimiter)) {
    if (!dir) continue;
    for (const n of names) out.push(path.join(dir, n));
  }
  return out;
}

function isExecutableFile(file, fsImpl, platform) {
  try {
    const st = fsImpl.statSync(file);
    if (!st.isFile()) return false;
    if (platform === 'win32') return true;
    fsImpl.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findKittyOnPath({ env, platform, selfPath, fsImpl = fs }) {
  const self = selfPath ? realpath(selfPath, fsImpl) ?? selfPath : null;
  for (const candidate of pathCandidates('kitty', env, platform)) {
    if (!isExecutableFile(candidate, fsImpl, platform)) continue;
    const real = realpath(candidate, fsImpl) ?? candidate;
    if (self && real === self) continue;
    if (platform === 'win32') {
      // pip's kitty.exe is a native wrapper; it cannot be this Node script.
      return candidate;
    }
    if (isPythonScript(readHead(real, fsImpl))) return candidate;
  }
  return null;
}

function pythonCandidates(env, platform) {
  const list = [env.KITTY_PYTHON, env.GAMECOMPOSER_PYTHON, 'python3'];
  if (platform === 'win32') list.push('py', 'python');
  else list.push('python');
  return [...new Set(list.filter(Boolean))];
}

function canImport(python, env, run = spawnSync) {
  const res = run(python, ['-c', 'import gamecomposer.cli'], {
    env,
    stdio: 'ignore',
    windowsHide: true,
  });
  return !res.error && res.status === 0;
}

/**
 * @returns {{command: string, args: string[], via: 'path'|'python'} | null}
 */
function resolveKitty({
  env = process.env,
  platform = process.platform,
  selfPath,
  fsImpl = fs,
  run = spawnSync,
} = {}) {
  if (!env[GUARD_ENV]) {
    const found = findKittyOnPath({ env, platform, selfPath, fsImpl });
    if (found) return { command: found, args: [], via: 'path' };
  }
  for (const python of pythonCandidates(env, platform)) {
    if (canImport(python, env, run)) {
      return { command: python, args: ['-m', 'gamecomposer.cli'], via: 'python' };
    }
  }
  return null;
}

module.exports = {
  GUARD_ENV,
  LAUNCHER_MARKER,
  INSTALL_HINT,
  NOT_FOUND_EXIT,
  isPythonScript,
  pathCandidates,
  findKittyOnPath,
  pythonCandidates,
  canImport,
  resolveKitty,
};
