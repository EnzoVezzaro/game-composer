// Studio status chips and relative time, derived only from real state the
// renderer and shell already hold: the Python runtime check, the registry
// catalog response, the open projects and the Kiri listing. Pure (UMD) so the
// mapping is tested in Node; `t` localizes and English is the fallback.
(function defineStudioStatus(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCStudioStatus = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const FALLBACK = Object.freeze({
    'chip.runtimeChecking': 'Checking runtime',
    'chip.runtimeReady': 'Runtime ready',
    'chip.runtimeSetup': 'Runtime needs setup',
    'chip.registryChecking': 'Checking registry',
    'chip.registryOnline': 'Registry online',
    'chip.registryOffline': 'Registry offline (cached)',
    'chip.registryError': 'Registry unavailable',
    'chip.registryUnknown': 'Registry not read',
    'chip.projectsOne': '1 project',
    'chip.projectsMany': '{count} projects',
    'chip.projectsNone': 'No projects open',
    'hud.kiriUnknown': 'Kiri: unknown',
    'hud.kiriReady': 'Kiri: ready · {count} in listing',
    'hud.kiriEmpty': 'Kiri: ready · nothing running',
    'hud.kiriError': 'Kiri: unavailable',
    'time.justNow': 'just now',
  });

  function translate(t, key, vars = {}) {
    const fromTable = typeof t === 'function' ? t(key, vars) : null;
    const text = fromTable && fromTable !== key ? fromTable : (FALLBACK[key] || key);
    return String(text).replace(/\{([^}]+)\}/g, (_, name) => String(vars[name] ?? ''));
  }

  // runtime: null | { checking } | { ok, version, source, reason }
  function runtimeChip(runtime, t) {
    if (!runtime || runtime.checking) return Object.freeze({ key: 'runtime', state: 'checking', icon: 'clock', text: translate(t, 'chip.runtimeChecking') });
    if (runtime.ok) return Object.freeze({ key: 'runtime', state: 'ok', icon: 'check', text: translate(t, 'chip.runtimeReady') });
    return Object.freeze({ key: 'runtime', state: 'error', icon: 'alert', text: translate(t, 'chip.runtimeSetup') });
  }

  // registry: { status: 'unknown'|'checking'|'online'|'offline'|'error', count }
  // `online`/`offline` are the Python registry's own catalog states.
  function registryChip(registry, t) {
    const status = registry && registry.status;
    const map = {
      checking: ['checking', 'clock', 'chip.registryChecking'],
      online: ['ok', 'cube', 'chip.registryOnline'],
      offline: ['warn', 'cube', 'chip.registryOffline'],
      error: ['error', 'alert', 'chip.registryError'],
    };
    const [state, icon, key] = map[status] || ['unknown', 'cube', 'chip.registryUnknown'];
    return Object.freeze({ key: 'registry', state, icon, text: translate(t, key) });
  }

  function projectsChip(count, t) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    const key = n === 0 ? 'chip.projectsNone' : n === 1 ? 'chip.projectsOne' : 'chip.projectsMany';
    return Object.freeze({ key: 'projects', state: n ? 'ok' : 'unknown', icon: 'globe', text: translate(t, key, { count: n }) });
  }

  function homeChips({ runtime = null, registry = null, projects = 0 } = {}, t) {
    return Object.freeze([runtimeChip(runtime, t), registryChip(registry, t), projectsChip(projects, t)]);
  }

  // kiri: { status: 'unknown'|'ok'|'error', count }
  function kiriHud(kiri, t) {
    if (!kiri || kiri.status === 'unknown' || !kiri.status) return Object.freeze({ state: 'unknown', text: translate(t, 'hud.kiriUnknown') });
    if (kiri.status === 'error') return Object.freeze({ state: 'error', text: translate(t, 'hud.kiriError') });
    const count = Math.max(0, Number(kiri.count) || 0);
    return Object.freeze({ state: 'ok', text: translate(t, count ? 'hud.kiriReady' : 'hud.kiriEmpty', { count }) });
  }

  // "3 minutes ago" from real timestamps; never a guessed date.
  function relativeTime(then, now = Date.now(), locale = 'en', t) {
    const at = Number(then);
    if (!Number.isFinite(at)) return '';
    const seconds = Math.round((at - Number(now)) / 1000);
    if (Math.abs(seconds) < 45) return translate(t, 'time.justNow');
    const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    const [unit, size] = units.find(([, s]) => Math.abs(seconds) >= s) || ['minute', 60];
    const value = Math.round(seconds / size);
    if (typeof Intl !== 'undefined' && Intl.RelativeTimeFormat) {
      return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(value, unit);
    }
    const n = Math.abs(value);
    return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  }

  return Object.freeze({ FALLBACK, translate, runtimeChip, registryChip, projectsChip, homeChips, kiriHud, relativeTime });
});
