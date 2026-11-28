// Main-process settings store: one versioned JSON in the user data dir.
// Defaults + validation + migration; reset per group. Item 175 keeps its
// `showInMenuBar` key in the same file and will merge here.
const fs = require('node:fs');
const path = require('node:path');
const { SETTINGS_VERSION, defaults, validate, groups } = require('./settings-schema.js');

function clone(value) { return structuredClone(value); }

function migrate(raw) {
  // v0 -> v1: flat/partial documents; nested groups preserved; unknown keys dropped by validate.
  if (!raw || typeof raw !== 'object') return {};
  let value = { ...raw };
  if (value.version === 0 || value.version === undefined) {
    // v0 used flat keys for a couple of things; map them into groups where obvious.
    const appearance = { ...(value.appearance || {}) };
    if (value.theme !== undefined && appearance.theme === undefined) appearance.theme = value.theme;
    const { theme, version, ...rest } = value;
    value = { ...rest, appearance, version: SETTINGS_VERSION };
  }
  // item 175's key lives at the top level.
  if (value.showInMenuBar === undefined && value.menuBar && typeof value.menuBar === 'object' && value.menuBar.showInMenuBar !== undefined) {
    value.showInMenuBar = value.menuBar.showInMenuBar;
  }
  return value;
}

function createSettingsStore(file) {
  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const checked = validate(migrate(raw));
      return checked.ok ? checked.value : clone(defaults);
    } catch { return clone(defaults); }
  }
  function save(input) {
    const checked = validate(input);
    if (!checked.ok) throw new TypeError(checked.errors.join('; '));
    checked.value.version = SETTINGS_VERSION;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(checked.value, null, 2));
    fs.renameSync(temp, file); // atomic; humans can still edit the JSON
    return checked.value;
  }
  function resetGroup(group) {
    const value = load();
    if (group === 'menuBar' || group === 'showInMenuBar') { value.showInMenuBar = defaults.showInMenuBar; return save(value); }
    if (group === 'about') return save(value); // nothing stored for About
    if (!groups.includes(group)) throw new RangeError('unknown settings group');
    value[group] = clone(defaults[group]);
    return save(value);
  }
  return { load, save, resetGroup, file };
}

module.exports = { createSettingsStore, migrate };
