const { contextBridge, ipcRenderer } = require('electron');

// Which project and instance a request is for; only plain strings/booleans cross IPC.
function target(request) {
  const out = {};
  if (typeof request.configPath === 'string') out.configPath = request.configPath;
  if (typeof request.instance === 'string') out.instance = request.instance;
  if (request.newInstance === true) out.newInstance = true;
  return out;
}

function runLifecycle(options) {
  const request = typeof options === 'string' ? { operation: options } : (options || {});
  const { operation, onPhase } = request;
  const services = Array.isArray(request.services) ? request.services.filter((name) => typeof name === 'string') : [];
  const payload = { operation, services, phases: typeof onPhase === 'function', ...target(request) };
  if (typeof onPhase !== 'function') return ipcRenderer.invoke('lifecycle:run', payload);
  const listener = (_event, event) => {
    if (event && typeof event.phase === 'string') onPhase(event.phase, event.detail);
  };
  ipcRenderer.on('lifecycle:phase', listener);
  const clear = () => ipcRenderer.removeListener('lifecycle:phase', listener);
  return ipcRenderer.invoke('lifecycle:run', payload).finally(clear);
}

contextBridge.exposeInMainWorld('gameComposerDesktop', Object.freeze({
  checkRuntime: (force = false) => ipcRenderer.invoke('runtime:check', { force: Boolean(force) }),
  listTemplates: () => ipcRenderer.invoke('templates:list'),
  openTemplate: (id) => ipcRenderer.invoke('project:openTemplate', String(id)),
  openProject: () => ipcRenderer.invoke('project:open'),
  runLifecycle,
  cancelLifecycle: (options) => ipcRenderer.invoke('lifecycle:cancel', {
    operation: options?.operation,
    services: Array.isArray(options?.services) ? options.services.filter((name) => typeof name === 'string') : [],
    ...target(options || {}),
  }),
  listSandboxes: () => ipcRenderer.invoke('sandboxes:list'),
  restoreProject: (configPath) => ipcRenderer.invoke('project:restore', String(configPath)),
  closeProject: (configPath) => ipcRenderer.invoke('project:close', String(configPath)),
  probeSandbox: (url) => ipcRenderer.invoke('sandbox:probe', String(url)),
  openSandboxUrl: (url, options) => ipcRenderer.invoke('sandbox:openUrl', { url: String(url), platform: options?.platform ?? null }),
  getSandboxPreview: (configPath, service) => ipcRenderer.invoke('sandbox:preview', { configPath: String(configPath), service: String(service) }),
  captureSandboxPreview: (configPath, service, url) => ipcRenderer.invoke('sandbox:capturePreview', { configPath: String(configPath), service: String(service), url: String(url) }),
  startPhoneController: (url) => ipcRenderer.invoke('controller:start', { url: String(url) }),
  // Remote phone pad (tunnel by default, LAN fallback). Starts only on a call
  // from a user click; status updates arrive on pad:status.
  phonePadCapabilities: () => ipcRenderer.invoke('pad:capabilities'),
  startPhonePad: (url, options) => ipcRenderer.invoke('pad:start', {
    url: String(url), platform: typeof options?.platform === 'string' ? options.platform : null,
    mode: options?.mode === 'lan' || options?.mode === 'tunnel' ? options.mode : null,
  }),
  stopPhonePad: () => ipcRenderer.invoke('pad:stop'),
  disconnectPhonePad: () => ipcRenderer.invoke('pad:disconnect'),
  onPhonePadStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('pad:status', listener);
    return () => ipcRenderer.removeListener('pad:status', listener);
  },
  onPhonePadRequest: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, request) => callback(request);
    ipcRenderer.on('pad:open', listener);
    return () => ipcRenderer.removeListener('pad:open', listener);
  },
  onTrayNavigate: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, request) => callback(request);
    ipcRenderer.on('tray:navigate', listener);
    return () => ipcRenderer.removeListener('tray:navigate', listener);
  },
  registryRequest: (operation, payload = {}) => ipcRenderer.invoke('registry:request', { operation: String(operation), payload }),
  getManifestSchema: () => ipcRenderer.invoke('manifest:schema'),
  pickRom: () => ipcRenderer.invoke('file:pickRom'),
  pickManifest: () => ipcRenderer.invoke('file:pickManifest'),
  pickCover: () => ipcRenderer.invoke('file:pickCover'),
  pickPath: (options) => ipcRenderer.invoke('file:pickPath', { folder: options?.folder === true }),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (value) => ipcRenderer.invoke('settings:save', value),
  resetSettingsGroup: (group) => ipcRenderer.invoke('settings:resetGroup', String(group)),
  getEffectiveSettings: (options) => ipcRenderer.invoke('settings:effective', { force: options?.force === true }),
  openDataFolder: () => ipcRenderer.invoke('settings:openDataFolder'),
}));
