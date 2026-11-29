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
  const ACTIVE_STATES = Object.freeze(['starting', 'running']);

  // Four status colours from DESIGN.md. Neutral greys are not status claims.
  const STATE_COLOR = Object.freeze({
    starting: Object.freeze({ base: '#6FD8EF', emphasis: '#B6F0FF' }),
    running: Object.freeze({ base: '#C2F04A', emphasis: '#E4FF9B' }),
    stopped: Object.freeze({ base: '#5C6B72', emphasis: '#9BA8B2' }),
    unknown: Object.freeze({ base: '#7E8A8F', emphasis: '#C2CCCE' }),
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

  // One pad + one core cube per instance. Shape is identical for every status;
  // only colour and the optional idle loop differ, so geometry never implies a metric.
  const PAD_OFFSETS = Object.freeze((() => {
    const out = [];
    for (let x = -1; x <= 1; x += 1) {
      for (let z = -1; z <= 1; z += 1) out.push(Object.freeze({ x, y: 0, z, part: 'pad' }));
    }
    out.push(Object.freeze({ x: 0, y: 1, z: 0, part: 'core' }));
    return out;
  })());

  function voxelShape() {
    return PAD_OFFSETS;
  }

  function stateVisual(status, emphasized = false) {
    const key = STATES.includes(status) ? status : 'unknown';
    const pair = STATE_COLOR[key];
    return Object.freeze({
      color: emphasized ? pair.emphasis : pair.base,
      animate: ACTIVE_STATES.includes(key),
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

    const doc = options.document || (root && root.document) || null;
    const IntersectionObserverImpl = options.IntersectionObserver
      || (root && root.IntersectionObserver) || null;
    const requestFrame = options.requestFrame || (root && root.requestAnimationFrame) || null;
    const cancelFrame = options.cancelFrame || (root && root.cancelAnimationFrame) || null;
    const now = options.now || (() => (typeof performance !== 'undefined' && performance.now
      ? performance.now() : Date.now()));

    let normalized = normalizeSandboxState(options.state);
    let hovered = null;
    let selected = null;
    let visible = options.visible !== false;
    let reducedMotion = Boolean(options.reducedMotion);
    let inView = true;
    let disposed = false;
    let animating = false;
    let frameId = null;
    let capacity = 0;
    let width = Math.max(1, Math.floor(Number(options.width) || 640));
    let height = Math.max(1, Math.floor(Number(options.height) || 400));
    let mesh = null;
    let selectionBox = null;
    const SELECT_Y = -0.5;
    let planeGeometry = null;
    let planeMaterial = null;
    let observer = null;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = true;
      if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.setPixelRatio(Math.min((root && root.devicePixelRatio) || 1, 2));
    renderer.setSize(width, height, false);

    const extent = Number(options.extent) > 0 ? Number(options.extent) : 11;
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(-extent * aspect, extent * aspect, extent, -extent, 0.1, 120);
    camera.position.set(14, 16, 20);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix?.();

    const scene = new THREE.Scene();
    // Physically based light units (three r155+): ambient + sun sum to ~PI so
    // the theme ground and state colours render at their real value instead
    // of the muddy ~70% the legacy 0.7 / 0.85 intensities produced.
    scene.add(new THREE.AmbientLight(0xffffff, 1.45));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    if (sun.shadow) {
      sun.shadow.camera.left = -24;
      sun.shadow.camera.right = 24;
      sun.shadow.camera.top = 24;
      sun.shadow.camera.bottom = -24;
      sun.shadow.camera.updateProjectionMatrix?.();
      sun.shadow.mapSize?.set?.(512, 512);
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

    function rebuild() {
      const layout = voxelLayout(normalized.instances.length, { columns: options.columns, spacing: options.spacing });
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
        const color = new THREE.Color(hex);
        const pad = new THREE.Color(padColor(hex));
        for (const cube of shape) {
          matrix.makeTranslation(place.x + cube.x, cube.y, place.z + cube.z);
          mesh.setMatrixAt(index, matrix);
          mesh.setColorAt(index, cube.part === 'pad' ? pad : color);
          index += 1;
        }
      });
      mesh.count = index;
      if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      if (!selectionBox) {
        // Selection is a filled base plate under the instance's pad (same
        // solid-voxel language as the Studio island), not a wireframe. It uses
        // the theme ink, not lime, so it never merges with a running pad.
        selectionBox = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.3, 3.8),
          new THREE.MeshLambertMaterial({ color: options.selectionColor || '#1F2430' }),
        );
        scene.add(selectionBox);
      }
      selectionBox.visible = Boolean(selectedPosition);
      if (selectedPosition) selectionBox.position.set(selectedPosition.x, SELECT_Y, selectedPosition.z);
    }

    function render() {
      if (disposed || !renderer) return;
      renderer.render(scene, camera);
    }

    const docHidden = () => Boolean(doc && doc.hidden);
    const shouldLoop = () => visible && inView && !reducedMotion && !docHidden()
      && normalized.instances.some((item) => ACTIVE_STATES.includes(item.status));

    function frame(timestamp) {
      if (disposed || !animating) return;
      if (!shouldLoop()) {
        animating = false;
        frameId = null;
        mesh.rotation.y = 0;
        if (selectionBox) selectionBox.position.y = SELECT_Y;
        render();
        return;
      }
      const t = Number.isFinite(timestamp) ? timestamp : now();
      mesh.rotation.y = Math.sin(t / 3200) * 0.035; // one subtle idle turn, no constant spin
      if (selectionBox && selectionBox.visible) selectionBox.position.y = SELECT_Y + Math.sin(t / 3200) * 0.04;
      render();
      frameId = requestFrame ? requestFrame(frame) : null;
    }

    function syncLoop() {
      if (disposed) return;
      if (shouldLoop() && !animating && requestFrame) {
        animating = true;
        frameId = requestFrame(frame);
      } else if (!shouldLoop() && animating) {
        animating = false;
        if (frameId !== null && cancelFrame) cancelFrame(frameId);
        frameId = null;
        if (mesh) mesh.rotation.y = 0;
        if (selectionBox) selectionBox.position.y = SELECT_Y;
        render();
      }
    }

    function onVisibility() { syncLoop(); }

    rebuild();
    syncLoop();
    render();

    if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
    if (IntersectionObserverImpl && canvas && typeof canvas.getBoundingClientRect === 'function') {
      observer = new IntersectionObserverImpl((entries) => {
        inView = entries.length ? Boolean(entries[0].isIntersecting) : true;
        syncLoop();
      });
      observer.observe(canvas);
    }

    return Object.freeze({
      available: true,
      setState(next) {
        normalized = normalizeSandboxState(next);
        rebuild();
        syncLoop();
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
        visible = Boolean(value);
        syncLoop();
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
        syncLoop();
      },
      resize(newWidth, newHeight) {
        width = Math.max(1, Math.floor(Number(newWidth) || width));
        height = Math.max(1, Math.floor(Number(newHeight) || height));
        const nextAspect = width / height;
        camera.left = -extent * nextAspect;
        camera.right = extent * nextAspect;
        camera.top = extent;
        camera.bottom = -extent;
        camera.updateProjectionMatrix?.();
        renderer.setSize(width, height, false);
        render();
      },
      render,
      dispose() {
        if (disposed) return;
        disposed = true;
        animating = false;
        if (frameId !== null && cancelFrame) cancelFrame(frameId);
        frameId = null;
        if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('visibilitychange', onVisibility);
        observer?.disconnect?.();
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
          animating,
          inView,
          disposed,
          capacity,
        });
      },
    });
  }

  return Object.freeze({
    STATES, ACTIVE_STATES, STATE_COLOR, emptyCounts, normalizeSandboxState,
    voxelLayout, voxelShape, stateVisual, padColor, createVoxelScene,
  });
});
