(function (root, factory) { const value = factory(root.GCi18nEn || (typeof require === 'function' ? require('./i18n/en.js') : {}), root.GCi18nEs || (typeof require === 'function' ? require('./i18n/es.js') : {})); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCi18n = value; })(typeof window !== 'undefined' ? window : globalThis, function (en, es) {
  let locale = 'en'; const tables = { en, es };
  return { setLocale(value) { if (!tables[value]) throw new RangeError('Unsupported locale'); locale = value; }, getLocale() { return locale; }, t(key, params = {}) { let s = tables[locale][key] ?? tables.en[key] ?? key; return s.replace(/\{([^}]+)\}/g, (_, name) => String(params[name] ?? '')); }, dictionaries: tables };
});
