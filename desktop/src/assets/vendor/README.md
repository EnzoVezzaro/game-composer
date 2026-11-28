# Local vendor assets

- `three.min.js` — Three.js r158 UMD build copied from the pinned local dependency
  `three@0.158.0` (`node_modules/three/build/three.min.js`). This is the only script loaded by
  `index.html` besides first-party modules, so the sandboxed `file://` renderer keeps
  `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` and strict CSP.
- `THREE-LICENSE.txt` — MIT licence for Three.js r158.

`src/scenes/voxel-scene.js` never imports Three.js; the shell passes the local `window.THREE` in
through its injectable API. If WebGL or the script is unavailable the module returns a safe static
handle and the UI shows a text-only status strip instead.
