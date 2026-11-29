#!/usr/bin/env node
// kitty-game-composer-npm-launcher: thin launcher for the Python Kitty CLI.
// It never installs anything and makes no network calls.
'use strict';

const { spawn } = require('node:child_process');
const {
  GUARD_ENV,
  INSTALL_HINT,
  NOT_FOUND_EXIT,
  resolveKitty,
} = require('../lib/resolve.js');

function main() {
  const target = resolveKitty({ selfPath: __filename });
  if (!target) {
    process.stderr.write(`${INSTALL_HINT}\n`);
    process.exitCode = NOT_FOUND_EXIT;
    return;
  }

  const child = spawn(target.command, [...target.args, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, [GUARD_ENV]: '1' },
    windowsHide: false,
  });

  // The terminal sends Ctrl-C to the whole process group, so the child gets it
  // too. Stay alive until the child exits so its exit code is the one we return.
  const forward = (signal) => {
    if (signal !== 'SIGINT') child.kill(signal);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, forward);

  child.on('error', (err) => {
    process.stderr.write(`kitty: could not start ${target.command}: ${err.message}\n`);
    process.exitCode = 1;
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.removeListener(s, forward);
      process.kill(process.pid, signal);
      return;
    }
    process.exitCode = code ?? 1;
  });
}

main();
