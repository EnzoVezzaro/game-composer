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
    grass: ['#7ab748', '#80bd4e', '#87bd53'],
    moss: '#5d993f',
    contact: '#577c3d',
    pathShade: '#ac8b64',
    path: ['#cba979', '#d5b888'],
    dirt: ['#95694c', '#8a614a', '#a17151'],
    stone: ['#55566d', '#494b61', '#626379'],
    trunk: '#6e4a2c',
    leaf: ['#347858', '#448c60', '#5aa769'],
    case: '#f2e1c1',
    caseDark: '#9b8b80',
    bezel: '#2a313e',
    screen: '#79c4ea',
    glass: '#204553',
    headband: '#6d5986',
    lime: '#c7f144', // owner reference lime accent
    catFur: '#3d3654',
    catWhite: '#f6f1e7',
    catPink: '#f08db0',
    wood: '#c48a4b',
    woodDark: '#8f5a2c',
    ladder: '#e0a341',
    cloud: '#f5faff',
    cloudShade: '#bbd1e4',
    mineral: '#71b6ae',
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
  // unit cubes, `fine` voxels are scaled blocks, and `clouds` drift independently.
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
    const fineAt = (x, y, z, color, width = 0.5, height = 0.5, depth = 0.5) => {
      fine.push(Object.freeze({ x, y, z, color, width, height, depth }));
    };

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
        const trail = x >= -1 && x <= 1 && z >= -2 && z <= 5;
        const underCanopy = (x < -4 && z >= 2) || (x > 5 && z < -3);
        const contact = (x >= -3 && x <= 2 && z >= -5 && z <= -3)
          || (x >= 0 && x <= 2 && z >= 2 && z <= 3);
        const ground = trail ? pick(COLORS.path) : underCanopy ? COLORS.moss : pick(COLORS.grass);
        put(x, 0, z, contact ? (trail ? COLORS.pathShade : COLORS.contact) : ground);
        surface.set(`${x},${z}`, true);
        for (let y = 1; y <= depth; y += 1) {
          put(x, -y, z, y <= 2 ? pick(COLORS.dirt) : pick(COLORS.stone));
        }
      }
    }
    const onIsland = (x, z) => surface.has(`${x},${z}`);

    // Layered cabinet and recessed phosphor panel. The front faces +z.
    fineAt(-0.5, 1.35, -3.5, COLORS.wood, 5.5, 0.38, 2.8);
    for (const x of [-2.65, 1.65]) {
      fineAt(x, 0.92, -2.45, COLORS.woodDark, 0.46, 0.85, 0.46);
      fineAt(x, 0.92, -4.55, COLORS.woodDark, 0.46, 0.85, 0.46);
    }
    fineAt(-0.9, 1.68, -3.7, COLORS.caseDark, 2.65, 0.3, 1.85);
    fineAt(-0.9, 3.17, -4.02, COLORS.caseDark, 3.8, 3.0, 1.9);
    fineAt(-0.9, 3.24, -3.12, COLORS.case, 4.12, 3.15, 0.85);
    fineAt(-0.9, 3.4, -2.67, COLORS.bezel, 3.57, 2.36, 0.16);
    fineAt(-0.9, 3.4, -2.57, COLORS.glass, 3.31, 2.1, 0.12);
    const face = [
      '.L....L.',
      '.LL..LL.',
      '.LLLLLL.',
      '.L.LL.L.',
      '.LLLLLL.',
      '..LLLL..',
    ];
    face.forEach((row, j) => [...row].forEach((cell, i) => {
      if (cell === 'L') fineAt(-2.02 + i * 0.32, 4.2 - j * 0.32, -2.49, COLORS.lime, 0.32, 0.32, 0.04);
    }));
    fineAt(-1.95, 4.34, -2.5, COLORS.screen, 0.8, 0.075, 0.025);
    fineAt(0.62, 1.94, -2.66, COLORS.lime, 0.18, 0.14, 0.08);
    // Keyboard and tower vents are larger than a pixel at the desktop size.
    fineAt(-0.9, 1.6, -2.05, COLORS.bezel, 2.8, 0.18, 0.72);
    for (let i = 0; i < 7; i += 1) fineAt(-2 + i * 0.36, 1.72, -2.03, COLORS.case, 0.28, 0.11, 0.45);
    fineAt(2.1, 2.54, -3.7, COLORS.caseDark, 1.1, 2.05, 1.65);
    fineAt(2.1, 2.54, -2.85, COLORS.case, 1.1, 2.05, 0.23);
    for (const y of [2, 2.24, 2.48]) fineAt(2.1, y, -2.71, COLORS.bezel, 0.62, 0.1, 0.04);
    fineAt(2.34, 3.11, -2.71, COLORS.lime, 0.14, 0.14, 0.05);

    // The tuxedo cat sits in the foreground. Ears, paws, tail and headphones
    // break its outline; eye and muzzle pixels sit on the +z face.
    const catScale = 1.38;
    function catBlock(x, y, z, color, w, h, d) {
      fineAt(1.45 + (x - 3.56) * catScale, 0.5 + (y - 0.5) * catScale,
        2.7 + (z - 2.35) * catScale, color, w * catScale, h * catScale, d * catScale);
    }
    catBlock(3.6, 1.23, 2.1, COLORS.catFur, 1.48, 1.44, 1.34);
    catBlock(3.6, 1.34, 2.78, COLORS.catWhite, 0.74, 0.86, 0.12);
    catBlock(3.56, 2.42, 2.35, COLORS.catFur, 1.86, 1.34, 1.48);
    for (const x of [2.98, 4.14]) {
      catBlock(x, 3.24, 2.48, COLORS.catFur, 0.52, 0.6, 0.56);
      catBlock(x, 3.25, 2.78, COLORS.catPink, 0.24, 0.33, 0.08);
      catBlock(x, 2.5, 3.11, COLORS.lime, 0.31, 0.38, 0.08);
      catBlock(x, 0.71, 2.82, COLORS.catWhite, 0.47, 0.42, 0.64);
    }
    catBlock(3.56, 2.14, 3.1, COLORS.catWhite, 1.31, 0.37, 0.2);
    catBlock(3.56, 2.31, 3.22, COLORS.catPink, 0.26, 0.14, 0.08);
    catBlock(3.56, 3.08, 2.1, COLORS.headband, 1.94, 0.18, 0.45);
    for (const x of [2.52, 4.59]) catBlock(x, 2.62, 2.26, COLORS.headband, 0.32, 0.65, 0.8);
    catBlock(4.77, 0.85, 1.58, COLORS.catFur, 1.02, 0.39, 0.43);
    catBlock(5.16, 1.2, 1.58, COLORS.catFur, 0.36, 0.64, 0.43);

    // Trees around the rim.
    const trees = [[-7, 4], [-5, 5], [7, -5], [7, -8]];
    for (const [tx, tz] of trees) {
      if (!onIsland(tx, tz)) continue;
      const height = 2 + Math.floor(r() * 2) - (tx > 0 ? 1 : 0);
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
      if (tx > 0) {
        put(tx + 2, height + 1, tz, COLORS.leaf[0]);
        put(tx + 2, height + 2, tz, COLORS.leaf[1]);
      }
    }

    // Crate faces have a frame rather than another terrain-colored cube.
    for (const [x, z] of [[5.8, -0.5], [-3.9, 1.4]]) {
      fineAt(x, 1.02, z, COLORS.woodDark, 1.05, 1.05, 1.05);
      fineAt(x, 1.02, z + 0.55, COLORS.wood, 0.76, 0.75, 0.08);
      fineAt(x, 1.02, z + 0.61, COLORS.woodDark, 0.76, 0.12, 0.08);
      fineAt(x, 1.56, z, COLORS.wood, 0.86, 0.08, 0.86);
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

    // Clouds use stepped silhouettes with a shaded base.
    const cloud = (cx, cy, cz, w) => {
      for (let i = 0; i < w; i += 1) {
        clouds.push(Object.freeze({ x: cx + i, y: cy, z: cz, color: COLORS.cloud }));
        if (i > 0 && i < w - 1) clouds.push(Object.freeze({ x: cx + i, y: cy + 1, z: cz, color: COLORS.cloud }));
        clouds.push(Object.freeze({ x: cx + i, y: cy, z: cz + 1, color: COLORS.cloudShade }));
      }
    };
    cloud(-10, 5, -3, 4);
    cloud(6, 7, -10, 4);
    for (const [x, y, z] of [[0, -3, 5], [1, -3.5, 4.8], [5, -3, 0.8], [6, -2.5, -1]]) {
      fineAt(x, y, z, COLORS.mineral, 0.38, 0.34, 0.4);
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
    let lastRender = -Infinity;

    renderer.setPixelRatio(Math.min((root && root.devicePixelRatio) || 1, 2));
    renderer.setSize(width, height, false);
    if (renderer.shadowMap) renderer.shadowMap.enabled = false;

    const extent = Number(options.extent) > 0 ? Number(options.extent) : 11;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    camera.position.set(15, 16, 23);
    camera.lookAt(0, 1.2, 0);
    function frameCamera() {
      const aspect = width / height;
      const halfHeight = Math.max(extent, 12 / aspect);
      camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
      camera.top = halfHeight; camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
    }
    frameCamera();

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4df, 0x8e9bb3, 1.74));
    const sun = new THREE.DirectionalLight(0xffebcf, 1.9);
    sun.position.set(-8, 12, 6);
    scene.add(sun);

    const data = buildIsland(options.seed || 'kitty');
    const island = new THREE.Group();
    const cloudGroup = new THREE.Group();
    scene.add(island);
    scene.add(cloudGroup);
    const disposables = [];
    function instanced(list, size, parent, clouds = false) {
      if (!list.length) return null;
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      const material = clouds
        ? new THREE.MeshBasicMaterial({ vertexColors: true })
        : new THREE.MeshLambertMaterial({ color: 0xffffff });
      if (clouds) {
        // Keep the sky props cool under the warm key light without flattening the faces.
        const normals = geometry.getAttribute('normal');
        const faceColor = new THREE.Color();
        const colors = [];
        for (let i = 0; i < normals.count; i += 1) {
          faceColor.set(normals.getY(i) > 0 ? '#ffffff' : normals.getX(i) !== 0 ? '#c2d0df' : '#d9e2ed');
          colors.push(faceColor.r, faceColor.g, faceColor.b);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      }
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      const matrix = new THREE.Matrix4();
      const color = new THREE.Color();
      list.forEach((voxel, index) => {
        matrix.makeScale(voxel.width ?? size, voxel.height ?? size, voxel.depth ?? size);
        matrix.setPosition(voxel.x, voxel.y, voxel.z);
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
    instanced(data.clouds, 1, cloudGroup, true);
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
      if (time - lastRender >= 32) {
        lastRender = time;
        pose(time);
        render();
      }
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
