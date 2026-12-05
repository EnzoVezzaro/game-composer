// The optional input tester uses standard gamepad positions, independent of the
// physical device and of which virtual button is assigned to each position.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GCInputController = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const BODY = [
    [0, 0, 0, 8.5, 0.72, 3.5, '#30384a'],
    [0, 0.4, -0.12, 8.1, 0.18, 3.12, '#56647b'],
    [-3.06, -0.02, 1.78, 2.28, 0.67, 1.12, '#30384a'],
    [3.06, -0.02, 1.78, 2.28, 0.67, 1.12, '#30384a'],
    [-2.35, 0.5, 0.08, 1.72, 0.1, 0.52, '#272d3e'],
    [-2.35, 0.5, 0.08, 0.52, 0.1, 1.72, '#272d3e'],
    [0, 0.5, -0.64, 1.16, 0.065, 0.18, '#9caec7'],
  ];
  const CAPS = [
    ['up', -2.35, -0.53], ['down', -2.35, 0.69],
    ['left', -2.96, 0.08], ['right', -1.74, 0.08],
    ['north', 2.31, -0.63, 0.43, 0.43, '#a9abcb'], ['south', 2.31, 0.78, 0.43, 0.43, '#a2bed3'],
    ['west', 1.58, 0.07, 0.43, 0.43, '#b8adc9'], ['east', 3.04, 0.07, 0.43, 0.43, '#c7afba'],
    ['back', -0.53, 0.16, 0.65, 0.28], ['start', 0.53, 0.16, 0.65, 0.28],
    ['lb', -2.64, -1.79, 1.44, 0.38], ['rb', 2.64, -1.79, 1.44, 0.38],
    ['lt', -2.64, -2.18, 1.15, 0.32], ['rt', 2.64, -2.18, 1.15, 0.32],
    ['ls', -1.13, 0.96], ['rs', 1.13, 0.96], ['guide', 0, -0.26, 0.32, 0.32],
  ];

  function createControllerScene(canvas, THREE, ratio = 1) {
    if (!canvas || !THREE) return null;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return null;
    }
    renderer.setPixelRatio(Math.min(2, ratio));
    renderer.setSize(canvas.width, canvas.height, false);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-6.8, 6.8, 3.4, -3.4, 0.1, 50);
    camera.position.set(2, 10, 7);
    camera.lookAt(0, 0.18, 0.1);
    scene.add(new THREE.HemisphereLight(0xf2f6ff, 0xb0b3c2, 2));
    const light = new THREE.DirectionalLight(0xffecd2, 1.65);
    light.position.set(-2, 6, 5);
    scene.add(light);

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshLambertMaterial();
    const mesh = new THREE.InstancedMesh(geometry, material, BODY.length + CAPS.length);
    scene.add(mesh);
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    function put(index, [x, y, z, w, h, d, tint]) {
      matrix.makeScale(w, h, d);
      matrix.setPosition(x, y, z);
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.set(tint));
    }
    BODY.forEach((item, index) => put(index, item));
    let previous;
    let disposed = false;

    return {
      setPressed(targets) {
        if (disposed) return;
        const supported = CAPS.reduce((mask, [name], i) => mask | (targets.has(name) ? (1 << i) : 0), 0);
        if (previous === supported) return;
        previous = supported;
        CAPS.forEach(([name, x, z, width = 0.43, depth = 0.43, idle = '#c6ceda'], index) => {
          const pressed = targets.has(name);
          put(BODY.length + index, [x, pressed ? 0.55 : 0.64, z, width, 0.23, depth, pressed ? '#cefb55' : idle]);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        renderer.render(scene, camera);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        mesh.dispose();
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      },
    };
  }

  return Object.freeze({ createControllerScene });
});
