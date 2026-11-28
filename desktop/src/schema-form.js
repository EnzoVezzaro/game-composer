// Schema-driven form builder for the gamecomposer.yml v0.2 manifest.
// Pure and framework-free (UMD): walk a JSON Schema into field descriptors,
// render escaped HTML, and apply immutable updates. New schema properties
// appear without hand-coding.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSchemaForm = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Properties under these keys are power-user knobs, folded under "Advanced".
  const ADVANCED_KEYS = /^(resources|storage|network|outputs|lifecycle|depends_on|environment|distribution|model|maxBytes|maxProperties)$/;

  function resolveRef(schema, node, seen) {
    if (!node || typeof node !== 'object' || !node.$ref) return node;
    const key = node.$ref.split('/').pop();
    if (seen.has(key)) return null;
    const target = schema.$defs && schema.$defs[key];
    if (!target) return node;
    // sibling keys next to $ref override the referenced definition
    const { $ref, ...siblings } = node;
    return Object.assign({}, target, siblings);
  }

  function walkSchema(schema) {
    const result = [];
    const seenPaths = new Set();
    function emit(field) {
      if (seenPaths.has(field.path)) { // merge duplicate paths (e.g. oneOf branches)
        const existing = result.find(f => f.path === field.path);
        if (existing) {
          if (field.enum) existing.enum = Array.from(new Set([...(existing.enum || []), ...field.enum]));
          // required is not OR-merged across oneOf branches (sha256 is optional on path sources)
        }
        return;
      }
      seenPaths.add(field.path); result.push(field);
    }
    function visit(rawNode, path, required, advanced, seen) {
      const node = resolveRef(schema, rawNode, seen);
      if (!node || typeof node !== 'object') return;
      const refKey = rawNode && rawNode.$ref ? rawNode.$ref.split('/').pop() : null;
      const nextSeen = refKey ? new Set(seen).add(refKey) : seen;
      // oneOf / anyOf branches contribute their properties to the same path.
      for (const branch of (node.oneOf || node.anyOf || [])) visit(branch, path, required, advanced, nextSeen);
      for (const [key, child] of Object.entries(node.properties || {})) {
        const next = path ? `${path}.${key}` : key;
        const childRequired = Array.isArray(node.required) && node.required.includes(key);
        const isAdvanced = advanced || ADVANCED_KEYS.test(key);
        const resolved = resolveRef(schema, child, nextSeen) || {};
        emit({
          path: next,
          type: resolved.type || (resolved.oneOf || resolved.anyOf ? 'choice' : (resolved.properties || resolved.additionalProperties ? 'object' : 'string')),
          enum: resolved.enum || (resolved.const !== undefined ? [resolved.const] : undefined),
          required: childRequired,
          advanced: isAdvanced,
          label: key,
          default: resolved.default !== undefined ? resolved.default : node.default,
          min: resolved.minimum !== undefined ? resolved.minimum : resolved.exclusiveMinimum,
          max: resolved.maximum,
          pattern: resolved.pattern,
        });
        visit(child, next, childRequired, isAdvanced, nextSeen);
      }
      // additionalProperties: dynamic keys. `services.*` picks up $defs.service.
      const extra = node.additionalProperties;
      if (extra && typeof extra === 'object') {
        const wildcard = path ? `${path}.*` : '*';
        const resolved = resolveRef(schema, extra, nextSeen) || {};
        if (resolved.properties || resolved.oneOf || resolved.anyOf) {
          emit({ path: wildcard, type: resolved.type || 'object', enum: resolved.enum, required: false, advanced, label: '*', default: resolved.default, min: resolved.minimum, max: resolved.maximum, pattern: resolved.pattern });
          visit(extra, wildcard, false, advanced, nextSeen);
        } else if (resolved.type) {
          emit({ path: wildcard, type: resolved.type, enum: resolved.enum, required: false, advanced, label: '*', default: resolved.default, min: resolved.minimum, max: resolved.maximum, pattern: resolved.pattern });
        }
      }
      // arrays get a `name[]` item field; array items recurse under it.
      if (node.type === 'array' && path) emit({ path: `${path}[]`, type: (node.items && node.items.type) || 'string', enum: node.items && node.items.enum, required: false, advanced: true, label: `${path}[]`, default: undefined, min: undefined, max: node.maxItems, pattern: node.items && node.items.pattern });
      if (node.items) visit(node.items, `${path}[]`, false, true, nextSeen);
    }
    visit(schema, '', false, false, new Set());
    return result;
  }

  function getAt(object, path) {
    if (!path) return object;
    return String(path).split('.').reduce((value, key) => value == null ? undefined : value[key], object);
  }
  function setAt(object, path, value) {
    const keys = String(path).split('.');
    function set(node, index) {
      const key = keys[index];
      const clone = Array.isArray(node) ? node.slice() : { ...(node || {}) };
      clone[key] = index === keys.length - 1 ? value : set(clone[key], index + 1);
      return clone;
    }
    return set(object, 0);
  }
  function parseInput(value, type) {
    if (type === 'integer' || type === 'number') return value === '' || value == null ? undefined : Number(value);
    if (type === 'boolean') return value === true || value === 'true';
    if (type === 'object' || type === 'array' || type === 'choice') { if (typeof value !== 'string') return value; try { return JSON.parse(value); } catch { return value; } }
    return value;
  }

  function render(fields, document, t = key => key) {
    const label = key => esc(t(key));
    const visible = fields.filter(f => !/\[\]$/.test(f.path) && !/\.\*$/.test(f.path) && f.type !== 'object');
    const control = field => {
      const value = getAt(document, field.path);
      if (field.type === 'boolean') return `<input name="${esc(field.path)}" type="checkbox"${value === true || value === 'true' ? ' checked' : ''}>`;
      if (field.enum) return `<select name="${esc(field.path)}">${field.enum.map(item => `<option value="${esc(item)}"${item === value ? ' selected' : ''}>${esc(item)}</option>`).join('')}</select>`;
      const kind = field.type === 'integer' || field.type === 'number' ? 'number' : 'text';
      const bounds = `${field.min !== undefined ? ` min="${esc(field.min)}"` : ''}${field.max !== undefined ? ` max="${esc(field.max)}"` : ''}${field.pattern ? ` pattern="${esc(field.pattern)}"` : ''}`;
      return `<input name="${esc(field.path)}" type="${kind}" value="${esc(value ?? field.default ?? '')}"${field.required ? ' required' : ''}${bounds}>`;
    };
    const renderField = field => `<label data-advanced="${field.advanced}" data-path="${esc(field.path)}">${esc(field.label)}${field.required ? ` <span>${label('field.required')}</span>` : ''}${control(field)}</label>`;
    const simple = visible.filter(f => !f.advanced).map(renderField).join('');
    const advanced = visible.filter(f => f.advanced).map(renderField).join('');
    return simple + (advanced ? `<details class="advanced"><summary>${label('field.advanced')}</summary>${advanced}</details>` : '');
  }

  return { walkSchema, getAt, setAt, parseInput, render };
});
