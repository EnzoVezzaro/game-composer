// Pure helpers for the Create wizard in shell.js (UMD so Node tests can load it).
(function defineCreateFlow(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCCreateFlow = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // Create writes the sandbox's slug as the manifest name; the draft shown in
  // Configure and Review must say the same, without touching the template copy.
  function withSandboxName(document, slug) {
    if (!document || typeof document !== 'object') return document ?? null;
    if (typeof slug !== 'string' || !slug) return document;
    return { ...document, name: slug };
  }

  // A source card is pressed when it is the chosen source; the template card
  // only once a template has actually been picked.
  function sourcePressed(source, type) {
    if (!source || source.type !== type) return false;
    return type === 'template' ? Boolean(source.id) : true;
  }

  // Display name for a console/controller id from the catalog or the library.
  function entryName(id, catalog = [], library = {}) {
    if (!id) return '';
    const pools = [catalog, library?.consoles, library?.controllers, library?.games];
    for (const pool of pools) {
      const found = (Array.isArray(pool) ? pool : []).find((entry) => entry && entry.id === id);
      if (found) return String(found.name || found.title || id);
    }
    return String(id);
  }

  return Object.freeze({ withSandboxName, sourcePressed, entryName });
});
