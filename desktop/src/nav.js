(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCNav = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const labels = { registry:'nav.registry', consoles:'nav.consoles', games:'nav.games', controllers:'nav.controllers', sandboxes:'nav.sandboxes', settings:'nav.settings' };
  function createNavigation(initial = 'registry') { let route = initial; const stack = []; return { get route() { return route; }, go(next) { if (route !== next) stack.push(route); route = next; return route; }, back() { route = stack.pop() || 'registry'; return route; }, breadcrumb() { const parts = route.split('/'); return parts.map((part, i) => ({ route: parts.slice(0, i + 1).join('/'), label: labels[part] || part })); }, canBack() { return stack.length > 0; } }; }
  return { createNavigation };
});
