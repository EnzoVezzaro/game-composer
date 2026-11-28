// Small persisted preferences file (userData/settings.json). Unknown keys are
// dropped and wrong types fall back to defaults, so a hand-edited file can
// never put the app in an invalid state.
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = Object.freeze({ showInMenuBar: true });
const SCHEMA = Object.freeze({ showInMenuBar: 'boolean' });

function sanitize(raw) {
  const result = { ...DEFAULTS };
  if (raw && typeof raw === 'object') {
    for (const [key, type] of Object.entries(SCHEMA)) {
      if (typeof raw[key] === type) result[key] = raw[key];
    }
  }
  return Object.freeze(result);
}

function createSettingsStore({ directory, fileSystem = fs, onError = () => {} }) {
  if (!directory) throw new TypeError('directory is required.');
  const file = path.join(directory, 'settings.json');
  let current = null;

  function load() {
    try {
      current = sanitize(JSON.parse(fileSystem.readFileSync(file, 'utf8')));
    } catch (error) {
      if (error?.code !== 'ENOENT') onError(error);
      current = sanitize(null);
    }
    return current;
  }

  return Object.freeze({
    file,
    get() {
      return current ?? load();
    },
    set(patch) {
      const next = sanitize({ ...(current ?? load()), ...patch });
      fileSystem.mkdirSync(directory, { recursive: true });
      const temp = `${file}.tmp`;
      fileSystem.writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
      fileSystem.renameSync(temp, file);
      current = next;
      return current;
    },
  });
}

module.exports = { createSettingsStore, sanitize, DEFAULTS };
