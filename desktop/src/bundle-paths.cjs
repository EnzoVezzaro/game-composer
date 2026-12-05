// Where the app finds the repository files it reads at run time (gamecomposer/,
// templates/, specs/, sdk/dist, desktop/virtual-controller).
// From a checkout that is the repository itself. A packaged Kitty.app carries
// the same files under Contents/Resources/repo (electron-builder extraResources).
const path = require('node:path');
const fs = require('node:fs');

const PACKAGED_ROOT = 'repo';

function resolveRepositoryRoot({ isPackaged = false, resourcesPath = '', sourceDirectory = __dirname } = {}) {
  if (isPackaged) {
    if (!resourcesPath) throw new TypeError('resourcesPath is required for a packaged app.');
    return path.join(resourcesPath, PACKAGED_ROOT);
  }
  return path.resolve(sourceDirectory, '../..');
}

function resolveControllerModule(name, { resourcesPath = process.resourcesPath, platform = process.platform } = {}) {
  if (platform === 'darwin' && resourcesPath) {
    // electron-builder puts this directory in extraResources for the Node
    // controller subprocess and omits those same files from app.asar.
    const bundled = path.join(resourcesPath, PACKAGED_ROOT, 'desktop', 'virtual-controller');
    if (fs.existsSync(bundled)) return path.join(bundled, name);
  }
  return path.join(__dirname, '..', 'virtual-controller', name);
}

module.exports = { resolveRepositoryRoot, resolveControllerModule, PACKAGED_ROOT };
