// QA launcher: boots the real app (renderer, preload, IPC handlers, Python
// bridge) but refuses operations that would create, start or stop containers.
// `config`, `status` and `logs` reach the real Python API and Kiri (read-only).
// Blocked operations fail with the exact message gamecomposer/runtime.py raises
// when Kiri is not installed, so the Kiri-unavailable error path can be walked
// without touching a live Kiri daemon.
//
//   npx electron scripts/qa-launch.cjs
//   GC_QA_SIMULATED_STATUS=1 npx electron scripts/qa-launch.cjs   # fake "running" rows, screenshots only
//   GC_QA_NO_VENV=1 npx electron scripts/qa-launch.cjs            # ignore GAMECOMPOSER_PYTHON and .venv (clean machine)
process.env.GAMECOMPOSER_DESKTOP_NO_BOOT = '1';
const { boot } = require('../src/app.cjs');
const { createPythonApiTransport } = require('../src/python-api-bridge.cjs');
const { locatePython } = require('../src/python-locator.cjs');

const BLOCKED = new Set(['up', 'stop', 'down']);
const KIRI_MISSING = 'RuntimeError_: Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.';

function guardedTransport(options) {
  const real = createPythonApiTransport(options);
  return Object.freeze({
    invoke(request) {
      if (BLOCKED.has(request.operation)) {
        const error = new Error(`Python API operation "${request.operation}" exited with code 1: ${KIRI_MISSING}`);
        error.code = 'PYTHON_API_OPERATION_FAILED';
        return Promise.reject(error);
      }
      if (process.env.GC_QA_SIMULATED_STATUS && request.operation === 'status') {
        return Promise.resolve('nes: running http://127.0.0.1:49153/\nsnes: exited');
      }
      if (process.env.GC_QA_SIMULATED_STATUS && request.operation === 'logs') {
        return Promise.resolve('--- nes ---\n[player] serving /gamecomposer on 0.0.0.0:8080\n[player] GET / 200\n[player] GET /emulator/jsnes.min.js 200\n[player] GET /game/table_tennis_v1.0.nes 200');
      }
      return real.invoke(request);
    },
  });
}

// Clean-machine mode: the real locator, minus GAMECOMPOSER_PYTHON and the repo .venv.
function cleanMachineLocator(options) {
  const env = { ...process.env };
  delete env.GAMECOMPOSER_PYTHON;
  return locatePython({ ...options, env, exists: (file) => !file.includes(`${require('node:path').sep}.venv${require('node:path').sep}`) });
}

boot({
  transportFactory: guardedTransport,
  ...(process.env.GC_QA_NO_VENV ? { pythonLocator: cleanMachineLocator } : {}),
  onWindow: (window) => {
    if (process.env.GC_QA_TITLE) window.setTitle(process.env.GC_QA_TITLE);
  },
});
