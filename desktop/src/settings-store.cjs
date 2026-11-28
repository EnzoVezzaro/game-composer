const fs = require('node:fs');
const path = require('node:path');
const { defaults, validate, groups } = require('./settings-schema.js');

function createSettingsStore(file) {
  function load() {
    try { const raw = JSON.parse(fs.readFileSync(file, 'utf8')); const checked = validate(raw); if (!checked.ok) return structuredClone(defaults); if (raw.version === 0) checked.value.version = 1; return checked.value; }
    catch { return structuredClone(defaults); }
  }
  function save(input) { const checked = validate(input); if (!checked.ok) throw new TypeError(checked.errors.join('; ')); checked.value.version = 1; fs.mkdirSync(path.dirname(file), {recursive:true}); const temp = `${file}.tmp`; fs.writeFileSync(temp, JSON.stringify(checked.value, null, 2)); fs.renameSync(temp, file); return checked.value; }
  return { load, save, resetGroup(group) { if (!groups.includes(group)) throw new RangeError('unknown settings group'); const value = load(); value[group] = structuredClone(defaults[group]); return save(value); } };
}
module.exports = { createSettingsStore };
