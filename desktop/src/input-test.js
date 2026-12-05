// Settings > Controllers & input > Test input. Renders the selected
// platform's default controller mapping, lists connected gamepads and lights
// up the pressed control (gamepad polling + keyboard). Read-only: nothing is
// saved. The panel stops itself once its markup leaves the document.
(function (root, factory) { const value = factory(root); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCInputTest = value; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  const INPUT = (root && root.GCInputDefaults) || (typeof require === 'function' ? require('./input-defaults.js') : null);
  const FORM_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'SUMMARY']);

  // options: { rows, catalog, library, defaults, t, win, doc }
  function mount(panel, options = {}) {
    if (!panel || !INPUT) return () => {};
    const { rows = [], catalog = [], library = {}, defaults = {}, t = (key) => key } = options;
    const win = options.win || root;
    const doc = options.doc || panel.ownerDocument;
    const registryById = new Map((catalog || []).filter((entry) => entry?.kind === 'controller').map((entry) => [entry.id, entry]));
    const libraryById = new Map((library?.controllers || []).map((entry) => [entry.id, entry]));
    const select = panel.querySelector('[data-input-test-platform]');
    const body = panel.querySelector('[data-input-map] tbody');
    const padsOut = panel.querySelector('[data-input-gamepads]');
    const lastOut = panel.querySelector('[data-input-last]');
    const visual = panel.querySelector('[data-input-model]');
    const fallback = visual?.querySelector('[data-input-model-fallback]');
    let preview;
    let mapping = [];
    const keysToTargets = new Map();
    function updatePreview() {
      preview?.setPressed(new Set([...previous, ...keysToTargets.values()]));
    }
    function disposePreview() {
      preview?.dispose();
      preview = null;
      visual?.querySelector('canvas')?.remove();
    }
    function togglePreview() {
      if (!visual.open) { disposePreview(); return; }
      if (stopped || preview) return;
      const canvas = doc.createElement('canvas');
      canvas.width = 320;
      canvas.height = 160;
      canvas.setAttribute('aria-hidden', 'true');
      preview = win.GCInputController?.createControllerScene(canvas, win.THREE, win.devicePixelRatio);
      fallback.hidden = Boolean(preview);
      if (preview) {
        visual.append(canvas);
        updatePreview();
      }
    }
    let previous = new Set();
    const keysHeld = new Set(); // controls held on the keyboard
    let padHeld = new Set(); // controls held on a gamepad
    let frame = 0;
    let stopped = false;
    // Painted off-document first: wait for it to be shown (up to ~5 s of
    // frames), then stop as soon as it is removed.
    let attached = false;
    let waiting = 0;
    const live = () => {
      if (panel.isConnected) { attached = true; return true; }
      if (attached || (waiting += 1) > 300) stop();
      return false;
    };

    const profileFor = (platform) => {
      const row = rows.find((item) => item.platform === platform);
      if (!row) return null;
      const id = INPUT.resolveDefault(row, defaults).id;
      return libraryById.get(id) || registryById.get(id) || null;
    };
    const cell = (text) => { const td = doc.createElement('td'); td.textContent = text || '—'; return td; };
    function paintMapping() {
      const platform = select?.value || rows[0]?.platform || '';
      mapping = INPUT.mappingRows(profileFor(platform), platform, registryById);
      keysHeld.clear();
      keysToTargets.clear();
      updatePreview();
      if (!body) return;
      body.replaceChildren(...mapping.map((entry) => {
        const tr = doc.createElement('tr');
        tr.dataset.control = entry.control;
        const th = doc.createElement('th'); th.scope = 'row'; th.textContent = entry.control;
        tr.append(th, cell(entry.target), cell(entry.key));
        return tr;
      }));
    }
    const rowEl = (control) => body?.querySelector(`tr[data-control="${String(control).replace(/[^a-zA-Z0-9_-]/g, '')}"]`);
    function flash(control) { const tr = control && rowEl(control); if (tr) tr.classList.toggle('is-pressed', keysHeld.has(control) || padHeld.has(control)); }
    const say = (text) => { if (lastOut) lastOut.textContent = text; };

    function onKey(event, down) {
      if (stopped || !live()) return;
      if (down && FORM_TAGS.has(event.target?.tagName)) return;
      const code = event.code || event.key;
      if (!down) keysToTargets.delete(code);
      const hit = mapping.find((entry) => entry.key && INPUT.keyMatches(entry.key, event));
      if (hit) {
        if (down) {
          keysHeld.add(hit.control);
          if (hit.target === 'dpad' && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
            keysToTargets.set(code, event.key.slice(5).toLowerCase());
          } else if (hit.target) keysToTargets.set(code, hit.target);
          event.preventDefault?.();
        } else keysHeld.delete(hit.control);
        flash(hit.control);
      }
      updatePreview();
      if (!down) return;
      const key = event.key === ' ' ? 'Space' : event.key;
      say(hit ? t('settings.input.pressedKey', { key, control: hit.control }) : t('settings.input.pressedKeyUnmapped', { key }));
    }
    const keydown = (event) => onKey(event, true);
    const keyup = (event) => onKey(event, false);

    function poll() {
      if (stopped) return;
      if (!live()) { if (!stopped) frame = win.requestAnimationFrame ? win.requestAnimationFrame(poll) : 0; return; }
      const pads = Array.from((win.navigator?.getGamepads?.() || [])).filter(Boolean);
      if (padsOut) {
        padsOut.textContent = pads.length
          ? t('settings.input.gamepadList', { count: pads.length, names: pads.map((pad) => pad.id).join(', ') })
          : t('settings.input.noGamepad');
      }
      const now = new Set();
      for (const pad of pads) for (const target of INPUT.pressedTargets(pad)) now.add(target);
      padHeld = new Set(mapping.filter((entry) => entry.target && now.has(entry.target)).map((entry) => entry.control));
      for (const entry of mapping) flash(entry.control);
      for (const target of now) {
        if (previous.has(target) || target === 'dpad') continue;
        const direction = ['up', 'down', 'left', 'right'].includes(target);
        const hit = mapping.find((entry) => entry.target === target || (direction && entry.target === 'dpad'));
        say(hit ? t('settings.input.pressedPad', { target, control: hit.control }) : t('settings.input.pressedPadUnmapped', { target }));
      }
      previous = now;
      updatePreview();
      frame = win.requestAnimationFrame ? win.requestAnimationFrame(poll) : 0;
    }

    function stop() {
      if (stopped) return;
      stopped = true;
      if (frame && win.cancelAnimationFrame) win.cancelAnimationFrame(frame);
      doc.removeEventListener('keydown', keydown);
      doc.removeEventListener('keyup', keyup);
      win.removeEventListener?.('blur', clearKeys);
      visual?.removeEventListener('toggle', togglePreview);
      select?.removeEventListener?.('change', paintMapping);

      disposePreview();
    }

    function clearKeys() {
      for (const control of keysHeld) {
        keysHeld.delete(control);
        flash(control);
      }
      keysToTargets.clear();
      updatePreview();
    }

    win.addEventListener?.('blur', clearKeys);
    visual?.addEventListener('toggle', togglePreview);
    select?.addEventListener('change', paintMapping);
    doc.addEventListener('keydown', keydown);
    doc.addEventListener('keyup', keyup);
    paintMapping();
    poll();
    return stop;
  }

  return Object.freeze({ mount });
});
