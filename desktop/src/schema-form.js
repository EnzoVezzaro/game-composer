(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSchemaForm = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  function walkSchema(schema) {
    const result = [];
    function visit(node, path, required, advanced, seen = new Set()) {
      if (!node || typeof node !== 'object') return;
      if (node.$ref) { const key = node.$ref.split('/').pop(); if (seen.has(key)) return; node = schema.$defs[key]; seen = new Set(seen).add(key); }
      for (const [key, raw] of Object.entries(node.properties || {})) {
        const child = raw.$ref ? schema.$defs[raw.$ref.split('/').pop()] : raw;
        const next = path ? `${path}.${key}` : key; const isRequired = (node.required || []).includes(key);
        const isAdvanced = advanced || /^(resources|storage|network|outputs|lifecycle|depends_on|environment)$/.test(key);
        result.push({ path: next, type: child.type || (child.oneOf ? 'choice' : 'object'), enum: child.enum, required: isRequired, advanced: isAdvanced, label: key, default: child.default, min: child.minimum, max: child.maximum, pattern: child.pattern });
        visit(child, next, isRequired, isAdvanced, seen);
        if (child.items) visit(child.items, `${next}[]`, false, true, seen);
      }
    }
    visit(schema, '', false, false); return result;
  }
  function getAt(object, path) { return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object); }
  function setAt(object, path, value) { const keys = path.split('.'); function set(node, index) { const key = keys[index]; const clone = Array.isArray(node) ? node.slice() : { ...(node || {}) }; clone[key] = index === keys.length - 1 ? value : set(clone[key], index + 1); return clone; } return set(object, 0); }
  function parseInput(value, type) { if (type === 'integer' || type === 'number') return value === '' ? undefined : Number(value); if (type === 'boolean') return value === true || value === 'true'; return value; }
  function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function render(fields, document, t = key => key) { return fields.map(field => { const value = getAt(document, field.path); const required = field.required ? ` <span>${esc(t('field.required'))}</span>` : ''; const control = field.enum ? `<select name="${esc(field.path)}">${field.enum.map(item => `<option value="${esc(item)}"${item === value ? ' selected' : ''}>${esc(item)}</option>`).join('')}</select>` : `<input name="${esc(field.path)}" type="${field.type === 'integer' || field.type === 'number' ? 'number' : 'text'}" value="${esc(value ?? field.default ?? '')}"${field.required ? ' required' : ''}>`; return `<label data-advanced="${field.advanced}">${esc(field.label)}${required}${control}</label>`; }).join(''); }
  return { walkSchema, getAt, setAt, parseInput, render };
});
