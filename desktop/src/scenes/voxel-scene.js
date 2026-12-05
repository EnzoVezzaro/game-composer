// Reusable voxel stage for real sandbox state. UMD and injectable: Three.js is
// passed in (or read from window.THREE) so the sandboxed renderer never needs
// Node access. Pure state helpers run in Node tests; WebGL work stays here.
(function defineVoxelScene(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCVoxelScene = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  const STATES = Object.freeze(['starting', 'running', 'stopped', 'unknown', 'failed']);

  // Four status colours from DESIGN.md. Neutral greys are not status claims.
  const STATE_COLOR = Object.freeze({
    starting: Object.freeze({ base: '#6FD8EF', emphasis: '#B6F0FF' }),
    running: Object.freeze({ base: '#C2F04A', emphasis: '#E4FF9B' }),
    stopped: Object.freeze({ base: '#536478', emphasis: '#72869C' }),
    unknown: Object.freeze({ base: '#B2BDCD', emphasis: '#DAE1E9' }),
    failed: Object.freeze({ base: '#FF6B62', emphasis: '#FFB3AD' }),
  });

  function text(value) {
    return typeof value === 'string' && value ? value : '';
  }

  function emptyCounts() {
    return Object.freeze(Object.fromEntries(STATES.map((status) => [status, 0])));
  }

  // Accepts either a bare array of instance records or { instances: [...] }.
  // Only real fields become labels; no CPU/RAM/uptime/progress is synthesized.
  function normalizeSandboxState(input) {
    const records = Array.isArray(input) ? input
      : (input && Array.isArray(input.instances) ? input.instances : []);
    const seen = new Set();
    const counts = Object.fromEntries(STATES.map((status) => [status, 0]));
    const instances = [];
    records.forEach((record, index) => {
      if (!record || typeof record !== 'object') return;
      const project = text(record.project);
      const instance = text(record.instance);
      const service = text(record.service);
      const parts = [project, instance, service].filter(Boolean);
      const key = text(record.key)
        || parts.join('#')
        || text(record.id)
        || `slot-${index}`;
      if (seen.has(key)) return;
      seen.add(key);
      const status = STATES.includes(record.status) ? record.status : 'unknown';
      counts[status] += 1;
      instances.push(Object.freeze({
        key,
        status,
        label: text(record.name) || service || text(record.id) || '',
      }));
    });
    return Object.freeze({ instances: Object.freeze(instances), counts: Object.freeze(counts) });
  }

  // Deterministic grid: a fixed pad per instance, centred on the stage.
  function voxelLayout(count, options = {}) {
    const total = Math.max(0, Math.floor(Number(count) || 0));
    if (total === 0) return Object.freeze([]);
    const columns = Math.max(1, Math.min(8, Math.floor(Number(options.columns) || 4)));
    const spacing = Number(options.spacing) > 0 ? Number(options.spacing) : 2.4;
    const cols = Math.min(columns, total);
    const rows = Math.ceil(total / cols);
    return Object.freeze(Array.from({ length: total }, (_, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      return Object.freeze({
        x: Number(((col - (cols - 1) / 2) * spacing).toFixed(4)),
        z: Number(((row - (rows - 1) / 2) * spacing).toFixed(4)),
      });
    }));
  }

  // A stepped plinth and cartridge housing. Every state uses the same
  // geometry, including a state-colored top label and inset display.
  const SHAPE = Object.freeze([
    { x: 0, y: -0.35, z: 0, w: 3.15, h: 0.30, d: 3.15, part: 'base' },
    { x: 0, y: -0.10, z: 0, w: 2.98, h: 0.31, d: 2.98, part: 'rim' },
    { x: 0, y: 0.12, z: 0, w: 2.62, h: 0.22, d: 2.62, part: 'deck' },
    { x: 0, y: 0.35, z: 0.03, w: 2.02, h: 0.28, d: 1.76, part: 'base' },
    { x: 0, y: 0.82, z: -0.12, w: 1.84, h: 0.72, d: 1.58, part: 'shell' },
    { x: 0, y: 1.26, z: -0.22, w: 1.72, h: 0.18, d: 1.42, part: 'signal' },
    { x: 0, y: 0.85, z: 0.7, w: 1.44, h: 0.5, d: 0.12, part: 'base' },
    { x: 0, y: 0.85, z: 0.78, w: 1.08, h: 0.25, d: 0.1, part: 'signal' },
    { x: -0.37, y: 1.36, z: -0.3, w: 0.18, h: 0.04, d: 0.74, part: 'base' },
    { x: 0, y: 1.36, z: -0.3, w: 0.18, h: 0.04, d: 0.74, part: 'base' },
    { x: 0.37, y: 1.36, z: -0.3, w: 0.18, h: 0.04, d: 0.74, part: 'base' },
  ].map(Object.freeze));

  function voxelShape() {
    return SHAPE;
  }

  function stateVisual(status, emphasized = false) {
    const key = STATES.includes(status) ? status : 'unknown';
    const pair = STATE_COLOR[key];
    return Object.freeze({
      color: emphasized ? pair.emphasis : pair.base,
      label: key,
    });
  }

  // The pad is the core's own state colour, darkened, so the core cube reads
  // against both its pad and the theme ground. Same hue = same state; no metric.
  function padColor(hex, factor = 0.62) {
    const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!match) return '#7E8A8F';
    const f = Math.max(0, Math.min(1, Number(factor) || 0));
    const value = parseInt(match[1], 16);
    const channel = (shift) => Math.round(((value >> shift) & 255) * f).toString(16).padStart(2, '0');
    return `#${channel(16)}${channel(8)}${channel(0)}`.toUpperCase();
  }

  function staticHandle(reason, options = {}) {
    let state = Object.freeze({
      available: false,
      reason,
      instances: Object.freeze([]),
      counts: emptyCounts(),
      hovered: null,
      selected: null,
      visible: Boolean(options.visible),
      reducedMotion: Boolean(options.reducedMotion),
      animating: false,
      disposed: false,
    });
    const patch = (update) => { state = Object.freeze({ ...state, ...update }); };
    return Object.freeze({
      available: false,
      setState(next) {
        const normalized = normalizeSandboxState(next);
        patch({ instances: normalized.instances, counts: normalized.counts });
      },
      setHovered(key) { patch({ hovered: text(key) || null }); },
      setSelection(key) { patch({ selected: text(key) || null }); },
      setVisible(value) { patch({ visible: Boolean(value) }); },
      setGround() {},
      setSelectionColor() {},
      setReducedMotion(value) { patch({ reducedMotion: Boolean(value) }); },
      resize() {},
      render() {},
      dispose() { patch({ disposed: true }); },
      getState() { return state; },
    });
  }

  function createVoxelScene(options = {}) {
    const THREE = options.THREE || (root && root.THREE) || null;
    const canvas = options.canvas || null;
    if (!THREE || !canvas) {
      return staticHandle(THREE ? 'CANVAS_UNAVAILABLE' : 'THREE_UNAVAILABLE', options);
    }

    let normalized = normalizeSandboxState(options.state);
    let hovered = null;
    let selected = null;
    let visible = options.visible !== false;
    let reducedMotion = Boolean(options.reducedMotion);
    let disposed = false;
    let layout = [];
    let capacity = 0;
    let width = Math.max(1, Math.floor(Number(options.width) || 640));
    let height = Math.max(1, Math.floor(Number(options.height) || 400));
    let mesh = null;
    let selectionBox = null;
    const SELECT_Y = -0.47;
    let planeGeometry = null;
    let planeMaterial = null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      const fallback = staticHandle('WEBGL_UNAVAILABLE', options);
      fallback.setState(options.state);
      return fallback;
    }
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = false;
      if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.setPixelRatio(Math.min((root && root.devicePixelRatio) || 1, 2));
    renderer.setSize(width, height, false);

    const extent = Number(options.extent) > 0 ? Number(options.extent) : 2.55;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    const eyeX = 10;
    const eyeY = 16;
    const eyeZ = 22;
    const aimY = 0.38;
    camera.position.set(eyeX, eyeY + aimY, eyeZ);
    camera.lookAt(0, aimY, 0);
    const groundLength = Math.hypot(eyeX, eyeZ);
    const eyeLength = Math.hypot(groundLength, eyeY);
    const acrossX = eyeZ / groundLength;
    const acrossZ = -eyeX / groundLength;
    const upX = -eyeX * eyeY / (groundLength * eyeLength);
    const upY = groundLength / eyeLength;
    const upZ = -eyeZ * eyeY / (groundLength * eyeLength);
    const plateSize = 3.8;
    const plateHeight = 0.3;
    const silhouette = [...voxelShape(), { x: 0, y: SELECT_Y, z: 0, w: plateSize, h: plateHeight, d: plateSize }];
    let left = Infinity;
    let right = -Infinity;
    let bottom = Infinity;
    let top = -Infinity;
    for (const block of silhouette) {
      const x = acrossX * block.x + acrossZ * block.z;
      const y = upX * block.x + upY * (block.y - aimY) + upZ * block.z;
      const rx = (acrossX * block.w - acrossZ * block.d) / 2;
      const ry = (-upX * block.w + upY * block.h - upZ * block.d) / 2;
      left = Math.min(left, x - rx);
      right = Math.max(right, x + rx);
      bottom = Math.min(bottom, y - ry);
      top = Math.max(top, y + ry);
    }

    const scene = new THREE.Scene();
    // Physically based light units (three r155+): ambient + sun sum to ~PI so
    // the theme ground and state colours render at their real value instead
    // of the muddy ~70% the legacy 0.7 / 0.85 intensities produced.
    scene.add(new THREE.AmbientLight(0xe4efff, 1.54));
    const sun = new THREE.DirectionalLight(0xffefd9, 2.15);
    sun.position.set(-7, 13, 6);
    sun.castShadow = true;
    if (sun.shadow) {
      sun.shadow.camera.left = -24;
      sun.shadow.camera.right = 24;
      sun.shadow.camera.top = 24;
      sun.shadow.camera.bottom = -24;
      sun.shadow.camera.updateProjectionMatrix?.();
      sun.shadow.mapSize?.set?.(512, 512);
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);

    planeGeometry = new THREE.PlaneGeometry(80, 80);
    planeMaterial = new THREE.MeshLambertMaterial({ color: options.groundColor || '#12191D' });
    const ground = new THREE.Mesh(planeGeometry, planeMaterial);
    ground.rotation.set(-Math.PI / 2, 0, 0);
    ground.position.set(0, -0.55, 0);
    ground.receiveShadow = true;
    scene.add(ground);

    const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const cubeMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const matrix = new THREE.Matrix4();

    function ensureCapacity(needed) {
      if (mesh && capacity >= needed) return;
      if (mesh) {
        scene.remove(mesh);
        mesh.dispose?.();
      }
      capacity = Math.max(needed, 10);
      mesh = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, capacity);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    function frameLayout() {
      const aspect = width / height;
      // Fit the projected envelope of all cartridges, including the selection
      // plate, so selecting a project does not move the camera.
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const { x, z } of layout) {
        const across = acrossX * x + acrossZ * z;
        const up = upX * x + upZ * z;
        minX = Math.min(minX, across + left);
        maxX = Math.max(maxX, across + right);
        minY = Math.min(minY, up + bottom);
        maxY = Math.max(maxY, up + top);
      }
      const centerX = layout.length ? (maxX + minX) / 2 : 0;
      const centerY = layout.length ? (maxY + minY) / 2 : 0;
      const framedHeight = Math.max(extent, (maxY - minY) * 0.57, (maxX - minX) * 0.6 / aspect);
      camera.left = centerX - framedHeight * aspect;
      camera.right = centerX + framedHeight * aspect;
      camera.top = centerY + framedHeight;
      camera.bottom = centerY - framedHeight;
      camera.updateProjectionMatrix?.();
    }

    function rebuild() {
      layout = voxelLayout(normalized.instances.length, { columns: options.columns, spacing: options.spacing });
      frameLayout();
      const shape = voxelShape();
      const needed = Math.max(1, layout.length * shape.length);
      ensureCapacity(needed);
      let index = 0;
      let selectedPosition = null;
      normalized.instances.forEach((item, instanceIndex) => {
        const place = layout[instanceIndex];
        if (!place) return;
        if (item.key === selected) selectedPosition = place;
        const emphasized = item.key === hovered || item.key === selected;
        const hex = stateVisual(item.status, emphasized).color;
        const colors = {
          base: new THREE.Color('#313c48'),
          deck: new THREE.Color('#9ba9b4'),
          shell: new THREE.Color('#657587'),
          rim: new THREE.Color(padColor(hex)),
          signal: new THREE.Color(hex),
        };
        for (const cube of shape) {
          matrix.makeScale(cube.w, cube.h, cube.d);
          matrix.setPosition(place.x + cube.x, cube.y, place.z + cube.z);
          mesh.setMatrixAt(index, matrix);
          mesh.setColorAt(index, colors[cube.part]);
          index += 1;
        }
      });
      mesh.count = index;
      if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere?.();
      if (renderer.shadowMap) renderer.shadowMap.needsUpdate = true;

      if (!selectionBox) {
        // Selection is a filled base plate under the instance's pad (same
        // solid-voxel language as the Studio island), not a wireframe. It uses
        // the theme ink, not lime, so it never merges with a running pad.
        selectionBox = new THREE.Mesh(
          new THREE.BoxGeometry(plateSize, plateHeight, plateSize),
          new THREE.MeshLambertMaterial({ color: options.selectionColor || '#1F2430' }),
        );
        scene.add(selectionBox);
      }
      selectionBox.visible = Boolean(selectedPosition);
      if (selectedPosition) selectionBox.position.set(selectedPosition.x, SELECT_Y, selectedPosition.z);
    }

    function render() {
      if (!disposed && visible) renderer.render(scene, camera);
    }

    rebuild();
    render();

    return Object.freeze({
      available: true,
      setState(next) {
        normalized = normalizeSandboxState(next);
        rebuild();
        render();
      },
      setHovered(key) {
        const next = text(key) || null;
        if (next === hovered) return;
        hovered = next;
        rebuild();
        render();
      },
      setSelection(key) {
        const next = text(key) || null;
        if (next === selected) return;
        selected = next;
        rebuild();
        render();
      },
      setVisible(value) {
        if (visible === Boolean(value)) return;
        visible = Boolean(value);
        render();
      },
      // The ground follows the app theme (light grade by default).
      setGround(color) {
        if (!color || !planeMaterial) return;
        planeMaterial.color.set(String(color).trim());
        render();
      },
      setSelectionColor(color) {
        if (!color || typeof selectionBox?.material?.color?.set !== 'function') return;
        selectionBox.material.color.set(String(color).trim());
        render();
      },
      setReducedMotion(value) {
        reducedMotion = Boolean(value);
      },
      resize(newWidth, newHeight) {
        width = Math.max(1, Math.floor(Number(newWidth) || width));
        height = Math.max(1, Math.floor(Number(newHeight) || height));
        frameLayout();
        renderer.setSize(width, height, false);
        render();
      },
      render,
      dispose() {
        if (disposed) return;
        disposed = true;
        if (mesh) scene.remove(mesh);
        if (selectionBox) scene.remove(selectionBox);
        mesh?.dispose?.();
        selectionBox?.geometry?.dispose?.();
        selectionBox?.material?.dispose?.();
        cubeGeometry.dispose?.();
        cubeMaterial.dispose?.();
        planeGeometry.dispose?.();
        planeMaterial.dispose?.();
        renderer.dispose?.();
        renderer.forceContextLoss?.();
      },
      getState() {
        return Object.freeze({
          available: true,
          instances: normalized.instances,
          counts: normalized.counts,
          hovered,
          selected,
          visible,
          reducedMotion,
          animating: false,
          disposed,
          capacity,
        });
      },
    });
  }

  return Object.freeze({
    STATES, STATE_COLOR, emptyCounts, normalizeSandboxState,
    voxelLayout, voxelShape, stateVisual, padColor, createVoxelScene,
  });
});
