const test = require('node:test');
const assert = require('node:assert/strict');
const voxel = require('../src/scenes/voxel-scene.js');

function fakeThree() {
  const disposed = [];
  let renderer = null;
  class Vec {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Node3D {
    constructor() {
      this.position = new Vec();
      this.rotation = new Vec();
      this.scale = new Vec(1, 1, 1);
      this.children = [];
      this.visible = true;
      this.projectionUpdates = 0;
    }
    add(node) { this.children.push(node); return this; }
    remove(node) { const i = this.children.indexOf(node); if (i >= 0) this.children.splice(i, 1); }
    lookAt() {}
    updateProjectionMatrix() { this.projectionUpdates += 1; }
  }
  class Geometry {
    constructor(kind) { this.kind = kind; this.disposed = false; }
    dispose() { this.disposed = true; disposed.push(this.kind); }
  }
  class Material {
    constructor(options = {}) { Object.assign(this, options); this.disposed = false; }
    dispose() { this.disposed = true; disposed.push('material'); }
  }
  class Mesh extends Node3D {
    constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    dispose() { this.disposed = true; }
  }
  class InstancedMesh extends Mesh {
    constructor(geometry, material, capacity) {
      super(geometry, material);
      this.capacity = capacity;
      this.count = 0;
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = null;
      this.matrices = [];
      this.colors = [];
    }
    setMatrixAt(index, matrix) { this.matrices[index] = matrix; }
    setColorAt(index, color) {
      if (!this.instanceColor) this.instanceColor = { needsUpdate: false };
      this.colors[index] = color;
    }
  }
  class Color { constructor(value) { this.value = value; } }
  class Matrix4 {
    makeScale(x, y, z) { this.scale = [x, y, z]; return this; }
    setPosition(x, y, z) { this.translation = [x, y, z]; return this; }
  }
  class WebGLRenderer {
    constructor(options) {
      this.options = options;
      this.shadowMap = {};
      this.renders = 0;
      this.disposed = false;
      renderer = this;
    }
    setPixelRatio(value) { this.pixelRatio = value; }
    setSize(width, height) { this.size = [width, height]; }
    render() { this.renders += 1; }
    dispose() { this.disposed = true; }
    forceContextLoss() { this.contextLost = true; }
  }
  class DirectionalLight extends Node3D {
    constructor() { super(); this.shadow = { camera: {}, mapSize: new Vec() }; }
  }
  class BoxGeometry extends Geometry { constructor() { super('box'); } }
  class PlaneGeometry extends Geometry { constructor() { super('plane'); } }
  return {
    disposed,
    get renderer() { return renderer; },
    THREE: {
      Color, Matrix4, Mesh, InstancedMesh, WebGLRenderer, DirectionalLight,
      Scene: Node3D, OrthographicCamera: Node3D, AmbientLight: Node3D,
      BoxGeometry, PlaneGeometry,
      MeshLambertMaterial: Material, MeshBasicMaterial: Material,
      PCFSoftShadowMap: 1,
    },
  };
}

test('normalizeSandboxState keeps only real state fields and counts statuses', () => {
  const normalized = voxel.normalizeSandboxState({
    instances: [
      { project: 'abc', instance: '2', service: 'nes', status: 'running', name: 'My world', cpu: 99, ram: '8GB', uptime: '10h' },
      { key: 'manual', status: 'weird', label: 'not a real field' },
      null,
      { id: 'legacy', status: 'failed' },
    ],
  });
  assert.deepEqual(normalized.instances.map((item) => item.key), ['abc#2#nes', 'manual', 'legacy']);
  assert.deepEqual(normalized.instances.map((item) => item.status), ['running', 'unknown', 'failed']);
  assert.equal(normalized.instances[0].label, 'My world');
  assert.equal(normalized.instances[1].label, '');
  assert.deepEqual(normalized.counts, { starting: 0, running: 1, stopped: 0, unknown: 1, failed: 1 });
  assert.ok(Object.isFrozen(normalized.instances));
  assert.ok(!Object.keys(normalized.instances[0]).some((key) => ['cpu', 'ram', 'uptime', 'progress'].includes(key)));
});

test('voxelLayout is deterministic and centres any count', () => {
  assert.deepEqual(voxel.voxelLayout(0), []);
  const one = voxel.voxelLayout(1);
  assert.deepEqual(one, [{ x: 0, z: 0 }]);
  const five = voxel.voxelLayout(5, { columns: 3, spacing: 2 });
  assert.equal(five.length, 5);
  assert.deepEqual(five[0], { x: -2, z: -1 });
  assert.deepEqual(five[4], { x: 0, z: 1 });
  assert.deepEqual(voxel.voxelLayout(5, { columns: 3, spacing: 2 }), five);
});

test('voxelShape and stateVisual never encode metrics', () => {
  const shape = voxel.voxelShape();
  assert.equal(shape.filter((cube) => cube.part === 'signal').length, 1);
  assert.equal(shape.filter((cube) => cube.part === 'rim').length, 1);
  assert.ok(shape.every(({ w, h, d }) => w > 0 && h > 0 && d > 0));
  assert.deepEqual(voxel.stateVisual('running'), { color: '#C2F04A', animate: true, label: 'running' });
  assert.deepEqual(voxel.stateVisual('starting', true), { color: '#B6F0FF', animate: true, label: 'starting' });
  assert.equal(voxel.stateVisual('failed').color, '#FF6B62');
  assert.equal(voxel.stateVisual('failed').animate, false);
  assert.equal(voxel.stateVisual('nonsense').label, 'unknown');
});

test('missing Three.js or canvas yields a safe static handle', () => {
  for (const options of [{}, { THREE: {} }, { canvas: {} }]) {
    const handle = voxel.createVoxelScene(options);
    assert.equal(handle.available, false);
    handle.setState([{ key: 'a', status: 'running' }]);
    handle.setHovered('a');
    handle.setSelection('a');
    handle.setVisible(true);
    handle.setReducedMotion(true);
    handle.resize(100, 100);
    handle.render();
    handle.dispose();
    handle.dispose();
    assert.equal(handle.getState().disposed, true);
  }
});

test('WebGL initialization failure retains the sandbox state for the fallback', () => {
  const THREE = { WebGLRenderer: class { constructor() { throw new Error('WebGL is disabled'); } } };
  const handle = voxel.createVoxelScene({ THREE, canvas: {}, state: [{ key: 'a', status: 'running' }] });
  assert.equal(handle.getState().reason, 'WEBGL_UNAVAILABLE');
  assert.equal(handle.getState().counts.running, 1);
  assert.equal(handle.getState().animating, false);
});

test('the camera pulls back for added rows and a narrow viewport', () => {
  const { THREE } = fakeThree();
  let camera;
  THREE.WebGLRenderer.prototype.render = (_scene, current) => { camera = current; };
  const handle = voxel.createVoxelScene({ THREE, canvas: {}, width: 640, height: 220, extent: 4.5, spacing: 4.2 });
  const initial = camera.top;
  handle.setState(Array.from({ length: 20 }, (_, i) => ({ key: String(i), status: 'unknown' })));
  const wide = camera.top;
  assert.ok(wide > initial);
  handle.resize(220, 220);
  assert.ok(camera.top > wide);
  handle.setState([]);
  assert.equal(camera.top, initial);
  handle.dispose();
});

test('real handle renders only when visible, stops on reduced motion, and disposes', () => {
  const fake = fakeThree();
  const { THREE, disposed } = fake;
  const events = new Map();
  const documentStub = {
    hidden: false,
    addEventListener: (type, fn) => events.set(type, fn),
    removeEventListener: (type, fn) => { if (events.get(type) === fn) events.delete(type); },
  };
  const frames = [];
  const cancelled = [];
  const handle = voxel.createVoxelScene({
    THREE,
    canvas: {},
    document: documentStub,
    requestFrame: (fn) => { frames.push(fn); return frames.length; },
    cancelFrame: (id) => cancelled.push(id),
    width: 640,
    height: 400,
    state: [{ key: 'a', status: 'running' }, { key: 'b', status: 'stopped' }],
  });

  assert.equal(handle.available, true);
  assert.equal(handle.getState().animating, true);
  assert.equal(frames.length, 1);
  assert.equal(cancelled.length, 0);
  assert.equal(fake.renderer.renders >= 1, true);
  assert.equal(fake.renderer.shadowMap.enabled, true);
  assert.deepEqual(fake.renderer.size, [640, 400]);

  handle.setSelection('a');
  handle.setHovered('b');
  assert.equal(handle.getState().selected, 'a');
  assert.equal(handle.getState().hovered, 'b');
  const afterHover = fake.renderer.renders;
  handle.setHovered('b');
  assert.equal(fake.renderer.renders, afterHover, 'no redundant render for an unchanged hover');

  handle.setVisible(false);
  assert.equal(handle.getState().animating, false);
  assert.equal(cancelled.length, 1);
  handle.setVisible(true);
  assert.equal(handle.getState().animating, true);
  handle.setReducedMotion(true);
  assert.equal(handle.getState().animating, false);
  assert.equal(handle.getState().reducedMotion, true);
  assert.equal(handle.getState().instances.length, 2);

  handle.setState([{ key: 'a', status: 'stopped' }]);
  assert.equal(handle.getState().animating, false, 'stopped state has no idle loop');

  handle.resize(320, 240);
  assert.deepEqual(fake.renderer.size, [320, 240]);
  handle.dispose();
  handle.dispose();
  assert.equal(handle.getState().disposed, true);
  assert.equal(fake.renderer.disposed, true);
  assert.equal(fake.renderer.contextLost, true);
  assert.equal(events.has('visibilitychange'), false);
  assert.ok(disposed.includes('box'));
  assert.ok(disposed.includes('plane'));
});

test('status color is confined to the inset display and rim', () => {
  assert.equal(voxel.padColor('#C2F04A'), '#78952E');
  assert.equal(voxel.padColor('#FFFFFF', 0.5), '#808080');
  assert.equal(voxel.padColor('not-a-colour'), '#7E8A8F');
  const fake = fakeThree();
  let scene = null;
  fake.THREE.WebGLRenderer.prototype.render = function render(target) { scene = target; this.renders = (this.renders || 0) + 1; };
  const handle = voxel.createVoxelScene({
    THREE: fake.THREE, canvas: { getBoundingClientRect: () => ({}) }, requestFrame: null,
    state: [{ key: 'p#1#nes', status: 'running' }],
  });
  const mesh = scene.children.find((child) => Array.isArray(child.colors));
  const shape = voxel.voxelShape();
  const colours = mesh.colors.slice(0, shape.length).map((color) => color.value);
  shape.forEach((cube, index) => {
    if (cube.part === 'signal') assert.equal(colours[index], '#C2F04A');
    else if (cube.part === 'rim') assert.equal(colours[index], '#78952E');
    else assert.ok(['#313c48', '#9ba9b4', '#657587'].includes(colours[index]));
  });
  handle.dispose();
});

test('the selection plate follows the theme ink, never the running lime', () => {
  const fake = fakeThree();
  let scene = null;
  fake.THREE.WebGLRenderer.prototype.render = function render(target) { scene = target; };
  const handle = voxel.createVoxelScene({
    THREE: fake.THREE, canvas: { getBoundingClientRect: () => ({}) }, requestFrame: null,
    state: [{ key: 'a', status: 'running' }], selectionColor: '#1F2430',
  });
  handle.setSelection('a');
  const plate = scene.children.find((child) => child.geometry && child.geometry.kind === 'box' && !Array.isArray(child.colors));
  assert.equal(plate.material.color, '#1F2430');
  assert.notEqual(plate.material.color, voxel.stateVisual('running').color);
  assert.doesNotThrow(() => handle.setSelectionColor('#f4f5ef'));
  assert.equal(typeof voxel.createVoxelScene({ canvas: null }).setSelectionColor, 'function', 'static handle keeps the same surface');
  handle.dispose();
});
