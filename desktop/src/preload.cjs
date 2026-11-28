const { contextBridge, ipcRenderer } = require('electron');

function runLifecycle(options) {
  const request = typeof options === 'string' ? { operation: options } : (options || {});
  const { operation, onPhase } = request;
  const services = Array.isArray(request.services) ? request.services.filter((name) => typeof name === 'string') : [];
  const payload = { operation, services, phases: typeof onPhase === 'function' };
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
  }),
  probeSandbox: (url) => ipcRenderer.invoke('sandbox:probe', String(url)),
  openSandboxUrl: (url) => ipcRenderer.invoke('sandbox:openUrl', String(url)),
}));
