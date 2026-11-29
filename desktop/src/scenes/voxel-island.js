// Studio home hero: a procedural floating voxel island (grass, trees, a retro
// computer with the Kitty cat on its screen, a cat beside it, ladders, crates,
// clouds). UMD and injectable like voxel-scene.js: Three.js is passed in, the
// voxel list is a pure function tested in Node, and WebGL work stays here.
// The island is decoration: it carries no product state and draws no metric.
(function defineVoxelIsland(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCVoxelIsland = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  const COLORS = Object.freeze({
    grass: ['#7cc93a', '#6cbc33', '#8bd645'],
    grassSide: '#5aa02a',
    dirt: ['#8b5e37', '#7a512f', '#94683d'],
    stone: ['#6f6a7d', '#5d586b', '#7d7889'],
    trunk: '#6e4a2c',
    leaf: ['#3f8a2a', '#4f9e31', '#5fb238'],
    case: '#e6ebee',
    caseDark: '#b9c3cc',
    bezel: '#2f3542',
    screen: '#79c4ea',
    screenLit: '#a6ddf5',
    lime: '#c7f144', // owner reference lime accent
    catFur: '#3d3654',
    catWhite: '#f6f1e7',
    catPink: '#f08db0',
    wood: '#c48a4b',
    woodDark: '#8f5a2c',
    ladder: '#e0a341',
    cloud: '#ffffff',
    cloudShade: '#e6eef2',
    spark: ['#7fe7c4', '#6fd8ef', '#b8f03a'],
  });

  function seeded(seed) {
    let state = 2166136261;
    for (const char of String(seed)) { state ^= char.charCodeAt(0); state = Math.imul(state, 16777619); }
    return () => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return ((state >>> 0) % 100000) / 100000;
    };
  }

  // Returns { solid: [...], fine: [...], clouds: [...] }. `solid` voxels are
  // unit cubes, `fine` voxels are half-size (screen pixels, ladder rungs, cat
  // details), `clouds` drift independently. Every entry: { x, y, z, color }.
  function buildIsland(seed = 'kitty') {
    const r = seeded(seed);
    const pick = (list) => list[Math.floor(r() * list.length)];
    const solid = [];
    const fine = [];
    const clouds = [];
    const taken = new Set();
    const put = (x, y, z, color) => {
      const key = `${x},${y},${z}`;
      if (taken.has(key)) return;
      taken.add(key);
      solid.push(Object.freeze({ x, y, z, color }));
    };
    const fineAt = (x, y, z, color) => fine.push(Object.freeze({ x, y, z, color }));

    // Island body: a squashed disc of grass over dirt, tapering into stone.
    // A wide plateau: stretched along the screen's horizontal axis (x - z)
    // so it reads like a floating island seen from the side.
    const R = 6.5;
    const surface = new Map();
    for (let x = -11; x <= 11; x += 1) {
      for (let z = -11; z <= 11; z += 1) {
        const u = (x - z) / Math.SQRT2;
        const v = (x + z) / Math.SQRT2;
        const d = Math.sqrt((u / 1.7) ** 2 + v * v) + r() * 0.9;
        if (d > R) continue;
        const depth = Math.max(1, Math.round((R - d) * 0.9 + r() * 1.5));
        put(x, 0, z, pick(COLORS.grass));
        surface.set(`${x},${z}`, true);
        for (let y = 1; y <= depth; y += 1) {
          put(x, -y, z, y <= 2 ? pick(COLORS.dirt) : pick(COLORS.stone));
        }
      }
    }
    const onIsland = (x, z) => surface.has(`${x},${z}`);

    // Retro computer on a desk at the back.
    for (let x = -3; x <= 2; x += 1) for (let z = -5; z <= -3; z += 1) if (onIsland(x, z)) put(x, 1, z, COLORS.caseDark);
    for (let x = -2; x <= 1; x += 1) for (let y = 2; y <= 5; y += 1) for (let z = -5; z <= -4; z += 1) put(x, y, z, COLORS.case);
    for (let y = 2; y <= 4; y += 1) put(3, y, -4, COLORS.caseDark); // tower
    put(3, 5, -4, COLORS.case);
    // Screen: 8 x 6 half-voxels on the monitor's front face (z = -3.5 plane),
    // showing the Kitty cat face in lime on blue.
    const face = [
      '.L....L.',
      '.LL..LL.',
      '.LLLLLL.',
      '.L.LL.L.',
      '.LLLLLL.',
      '..LLLL..',
    ];
    face.forEach((row, j) => {
      [...row].forEach((cell, i) => {
        fineAt(-2.25 + i * 0.5, 5.25 - j * 0.5, -3.3, cell === 'L' ? COLORS.lime : (j + i) % 3 ? COLORS.screen : COLORS.screenLit);
      });
    });
    // Keyboard.
    for (let i = 0; i < 6; i += 1) fineAt(-2.25 + i * 0.5, 1.6, -2.6, i % 2 ? COLORS.bezel : COLORS.caseDark);

    // The Kitty cat sitting on the grass in front of the desk, in brand
    // colours: a 4 x 5 x 3 half-voxel figure facing the viewer.
    const catRows = [
      // front view rows, top to bottom; F fur, W white, L lime, P pink, H headphone
      'F..F',
      'FFFF',
      'LFFL',
      'FWWF',
      'FWWF',
    ];
    catRows.forEach((row, j) => [...row].forEach((cell, i) => {
      if (cell === '.') return;
      const color = { F: COLORS.catFur, W: COLORS.catWhite, L: COLORS.lime, P: COLORS.catPink, H: COLORS.bezel }[cell];
      const y = 1.25 + (catRows.length - 1 - j) * 0.5;
      for (let k = 0; k < 3; k += 1) fineAt(3 + i * 0.5, y, 0.5 + k * 0.5, k === 2 ? color : (cell === 'L' ? COLORS.bezel : COLORS.catFur));
    }));
    fineAt(3.5, 2.75, 1.6, COLORS.lime); fineAt(4, 2.75, 1.6, COLORS.lime); // eyes over the face plane
    fineAt(4.5, 1.25, 0.25, COLORS.catFur); fineAt(5, 1.75, 0.25, COLORS.catFur); // tail

    // Trees around the rim.
    const trees = [[-7, 4], [-5, 6], [-6, 1], [7, -5], [5, -7], [8, -8], [-2, 4]];
    for (const [tx, tz] of trees) {
      if (!onIsland(tx, tz)) continue;
      const height = 2 + Math.floor(r() * 2);
      for (let y = 1; y <= height; y += 1) put(tx, y, tz, COLORS.trunk);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (let dy = 0; dy <= 2; dy += 1) {
            const corner = Math.abs(dx) + Math.abs(dz) === 2;
            if (corner && (dy === 2 || r() > 0.55)) continue;
            put(tx + dx, height + 1 + dy, tz + dz, pick(COLORS.leaf));
          }
        }
      }
    }

    // Crates near the front.
    for (const [cx, cz, stack] of [[4, -1, 2], [5, -1, 1], [4, 0, 1], [-4, 1, 1]]) {
      if (!onIsland(cx, cz)) continue;
      for (let y = 1; y <= stack; y += 1) put(cx, y, cz, y % 2 ? COLORS.wood : COLORS.woodDark);
    }

    // Ladders down the front and right edges (half-voxel rails and rungs).
    const ladder = (x, z, from, to, axis) => {
      for (let y = from; y >= to; y -= 0.5) {
        const a = axis === 'x' ? [x - 0.25, z] : [x, z - 0.25];
        const b = axis === 'x' ? [x + 0.75, z] : [x, z + 0.75];
        fineAt(a[0], y, a[1], COLORS.ladder);
        fineAt(b[0], y, b[1], COLORS.ladder);
        if (Math.round(y * 2) % 2 === 0) fineAt(axis === 'x' ? x + 0.25 : x, y, axis === 'x' ? z : z + 0.25, COLORS.woodDark);
      }
    };
    ladder(-3, 9.1, 0.5, -3.5, 'x');
    ladder(9.1, -3, 0.5, -3, 'z');

    // Clouds and floating sparks.
    const cloud = (cx, cy, cz, w) => {
      for (let i = 0; i < w; i += 1) {
        clouds.push(Object.freeze({ x: cx + i, y: cy, z: cz, color: COLORS.cloud }));
        if (i > 0 && i < w - 1) clouds.push(Object.freeze({ x: cx + i, y: cy + 1, z: cz, color: COLORS.cloud }));
        clouds.push(Object.freeze({ x: cx + i, y: cy, z: cz + 1, color: COLORS.cloudShade }));
      }
    };
    cloud(-9, 7, -6, 4);
    cloud(6, 9, -8, 3);
    cloud(-12, 2, 3, 3);
    cloud(9, -3, 9, 4);
    for (let i = 0; i < 9; i += 1) {
      fineAt(-10 + r() * 20, -1 + r() * 9, -6 + r() * 12, pick(COLORS.spark));
    }

    return Object.freeze({ solid: Object.freeze(solid), fine: Object.freeze(fine), clouds: Object.freeze(clouds) });
  }

  function staticHandle(reason) {
    return Object.freeze({
      available: false, reason,
      setVisible() {}, setReducedMotion() {}, resize() {}, render() {}, dispose() {},
      getState: () => Object.freeze({ available: false, reason, animating: false }),
    });
  }

  function createIslandScene(options = {}) {
    const THREE = options.THREE || (root && root.THREE) || null;
    const canvas = options.canvas || null;
    if (!THREE || !canvas) return staticHandle(THREE ? 'CANVAS_UNAVAILABLE' : 'THREE_UNAVAILABLE');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: Boolean(options.preserveDrawingBuffer) });
    } catch (error) {
      return staticHandle('WEBGL_UNAVAILABLE');
    }
    const doc = options.document || (root && root.document) || null;
    const requestFrame = options.requestFrame || (root && root.requestAnimationFrame) || null;
    const cancelFrame = options.cancelFrame || (root && root.cancelAnimationFrame) || null;
    let width = Math.max(1, Math.floor(Number(options.width) || 640));
    let height = Math.max(1, Math.floor(Number(options.height) || 420));
    let visible = options.visible !== false;
    let reducedMotion = Boolean(options.reducedMotion);
    let disposed = false;
    let animating = false;
    let frameId = null;

    renderer.setPixelRatio(Math.min((root && root.devicePixelRatio) || 1, 2));
    renderer.setSize(width, height, false);
    if (renderer.shadowMap) renderer.shadowMap.enabled = false;

    const extent = Number(options.extent) > 0 ? Number(options.extent) : 11;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    camera.position.set(20, 17, 20);
    camera.lookAt(0, 1.2, 0);
    function frameCamera() {
      const aspect = width / height;
      camera.left = -extent * aspect; camera.right = extent * aspect;
      camera.top = extent; camera.bottom = -extent;
      camera.updateProjectionMatrix();
    }
    frameCamera();

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfffcf0, 0xb8c2cf, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-6, 14, 9);
    scene.add(sun);

    const data = buildIsland(options.seed || 'kitty');
    const island = new THREE.Group();
    const cloudGroup = new THREE.Group();
    scene.add(island);
    scene.add(cloudGroup);
    const disposables = [];
    function instanced(list, size, parent) {
      if (!list.length) return null;
      const geometry = new THREE.BoxGeometry(size, size, size);
      const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      const matrix = new THREE.Matrix4();
      const color = new THREE.Color();
      list.forEach((voxel, index) => {
        matrix.makeTranslation(voxel.x, voxel.y, voxel.z);
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color.set(voxel.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      parent.add(mesh);
      disposables.push(geometry, material, mesh);
      return mesh;
    }
    instanced(data.solid, 1, island);
    instanced(data.fine, 0.5, island);
    instanced(data.clouds, 1, cloudGroup);
    island.position.y = -0.5;

    function render() {
      if (!disposed) renderer.render(scene, camera);
    }
    const shouldLoop = () => visible && !reducedMotion && !(doc && doc.hidden) && Boolean(requestFrame);
    function pose(time) {
      // One slow float (6.4s) and a drift for the clouds; both small enough to
      // never pull the eye from the text.
      island.position.y = -0.5 + Math.sin(time / 1020) * 0.18;
      cloudGroup.position.x = Math.sin(time / 4200) * 0.8;
    }
    function frame(time) {
      if (disposed || !animating) return;
      if (!shouldLoop()) { animating = false; frameId = null; return; }
      pose(time);
      render();
      frameId = requestFrame(frame);
    }
    function syncLoop() {
      if (disposed) return;
      if (shouldLoop() && !animating) {
        animating = true;
        frameId = requestFrame(frame);
      } else if (!shouldLoop() && animating) {
        animating = false;
        if (frameId !== null && cancelFrame) cancelFrame(frameId);
        frameId = null;
      }
      if (!shouldLoop()) { pose(0); render(); }
    }
    const onVisibility = () => syncLoop();
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVisibility);
    pose(0);
    render();
    syncLoop();

    return Object.freeze({
      available: true,
      setVisible(value) { visible = Boolean(value); syncLoop(); },
      setReducedMotion(value) { reducedMotion = Boolean(value); syncLoop(); },
      resize(w, h) {
        width = Math.max(1, Math.floor(Number(w) || width));
        height = Math.max(1, Math.floor(Number(h) || height));
        renderer.setSize(width, height, false);
        frameCamera();
        render();
      },
      render,
      dispose() {
        if (disposed) return;
        disposed = true;
        animating = false;
        if (frameId !== null && cancelFrame) cancelFrame(frameId);
        if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVisibility);
        for (const item of disposables) item.dispose?.();
        renderer.dispose?.();
        renderer.forceContextLoss?.();
      },
      getState: () => Object.freeze({ available: true, animating, visible, reducedMotion, disposed, voxels: data.solid.length + data.fine.length + data.clouds.length }),
    });
  }

  return Object.freeze({ COLORS, buildIsland, createIslandScene });
});
