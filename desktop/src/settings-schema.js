// Settings schema (UMD): versioned defaults + validation, shared by the
// main-process store and the Settings view. Product-level, no renderer coupling.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSettingsSchema = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const SETTINGS_VERSION = 1;
  const RESTART_POLICIES = ['never', 'onLaunch', 'always']; // sandbox restart policy
  const defaults = Object.freeze({
    version: SETTINGS_VERSION,
    appearance: Object.freeze({ theme: 'system', accent: 'lime', density: 'comfortable', reducedMotion: false }),
    language: 'en',
    runtime: Object.freeze({ kiriPath: '', kiriVersion: '', socket: '', pythonPath: '', defaultCpus: 2, defaultMemory: '512MiB', portStart: 8080, portEnd: 8180 }),
    registry: Object.freeze({ url: '', pinnedVersion: '', cacheSizeMb: 512, offline: false }),
    library: Object.freeze({ dataFolder: '' }),
    sandboxes: Object.freeze({ restart: 'never', confirmDown: true, keepData: true }),
    controllers: Object.freeze({ defaults: Object.freeze({}) }),
    // item 175 owns the tray; we only expose its existing key. Its default is
    // the tray's own (settings.cjs DEFAULTS): shown until turned off.
    showInMenuBar: true,
  });

  const groups = Object.keys(defaults).filter(k => k !== 'version' && k !== 'showInMenuBar');
  const clone = value => structuredClone(value);

  function validate(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, value: clone(defaults), errors: ['settings must be an object'] };
    const errors = [];
    const value = clone(defaults);

    for (const group of groups) {
      const incoming = input[group];
      if (incoming === undefined) continue;
      if (group === 'language') { value.language = incoming === 'es' ? 'es' : 'en'; continue; }
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) { errors.push(`${group} must be an object`); continue; }
      value[group] = mergeGroup(group, value[group], incoming, errors);
    }

    if (input.appearance !== undefined) {
      if (!['light', 'dark', 'system'].includes(value.appearance.theme)) { errors.push('appearance.theme is invalid'); value.appearance.theme = 'system'; }
      if (!['comfortable', 'compact'].includes(value.appearance.density)) value.appearance.density = 'comfortable';
      value.appearance.reducedMotion = Boolean(value.appearance.reducedMotion);
      // Accent palettes live in tokens.css; unknown values (including the old
      // free-text default 'blue' from before the picker) fall back to lime.
      if (!['lime', 'mint', 'blue', 'amber'].includes(value.appearance.accent)) value.appearance.accent = 'lime';
    }
    if (input.language !== undefined && !['en', 'es'].includes(input.language)) { errors.push('language is invalid'); value.language = 'en'; }
    if (input.sandboxes !== undefined && !RESTART_POLICIES.includes(value.sandboxes.restart)) value.sandboxes.restart = 'never';
    value.showInMenuBar = input.showInMenuBar === undefined ? defaults.showInMenuBar : Boolean(input.showInMenuBar);
    if (input.version !== undefined && input.version !== 0 && input.version !== SETTINGS_VERSION) { /* unknown future version: keep, migration runs in store */ }
    value.version = SETTINGS_VERSION;

    // report hard errors for clearly invalid types
    if (errors.length) return { ok: false, value, errors };
    return { ok: true, value, errors: [] };
  }

  function mergeGroup(group, base, incoming, errors) {
    const out = { ...base };
    for (const [key, val] of Object.entries(incoming)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (group === 'controllers' && key === 'defaults') {
        out.defaults = (val && typeof val === 'object' && !Array.isArray(val))
          ? Object.fromEntries(Object.entries(val).filter(([k, v]) => typeof v === 'string' && k !== '__proto__'))
          : {};
        continue;
      }
      const baseVal = base[key];
      if (typeof baseVal === 'number') {
        const num = typeof val === 'number' ? val : Number(val);
        if (!Number.isFinite(num)) { errors.push(`${group}.${key} must be a number`); continue; }
        out[key] = num;
        continue;
      }
      if (typeof baseVal === 'boolean') { out[key] = Boolean(val); continue; }
      if (typeof baseVal === 'string') { out[key] = String(val); continue; }
      out[key] = val;
    }
    // clamp numeric ranges
    if (group === 'runtime') {
      out.defaultCpus = clamp(out.defaultCpus, 0.1, 256, 2);
      out.portStart = clampInt(out.portStart, 1, 65535, 8080);
      out.portEnd = clampInt(out.portEnd, out.portStart, 65535, 8180);
    }
    if (group === 'registry') out.cacheSizeMb = clamp(out.cacheSizeMb, 0, 1024 * 1024, 512);
    return out;
  }

  function clamp(n, min, max, fallback) { if (!Number.isFinite(n)) return fallback; return Math.min(max, Math.max(min, n)); }
  function clampInt(n, min, max, fallback) { if (!Number.isFinite(n)) return fallback; return Math.round(clamp(n, min, max, fallback)); }

  return { SETTINGS_VERSION, RESTART_POLICIES, defaults, groups, validate };
});
