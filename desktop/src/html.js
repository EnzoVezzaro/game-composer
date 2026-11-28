(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCHtml = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function template(strings, ...values) { return strings.reduce((out, part, i) => out + part + (i < values.length ? escapeHtml(values[i]) : ''), ''); }
  return { escapeHtml, template };
});
