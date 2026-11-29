// Where the app finds the repository files it reads at run time (gamecomposer/,
// templates/, specs/, sdk/dist, desktop/virtual-controller).
// From a checkout that is the repository itself. A packaged Kitty.app carries
// the same files under Contents/Resources/repo (electron-builder extraResources).
const path = require('node:path');

const PACKAGED_ROOT = 'repo';

function resolveRepositoryRoot({ isPackaged = false, resourcesPath = '', sourceDirectory = __dirname } = {}) {
  if (isPackaged) {
    if (!resourcesPath) throw new TypeError('resourcesPath is required for a packaged app.');
    return path.join(resourcesPath, PACKAGED_ROOT);
  }
  return path.resolve(sourceDirectory, '../..');
}

module.exports = { resolveRepositoryRoot, PACKAGED_ROOT };
