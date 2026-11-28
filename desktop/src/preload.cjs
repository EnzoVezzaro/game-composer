const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameComposerDesktop', Object.freeze({
  contractStatus: 'UNVERIFIED',
  openProject: () => ipcRenderer.invoke('project:open'),
  runLifecycle: (options) => {
    const request = typeof options === 'string' ? { operation: options } : (options || {});
    const { operation, onPhase } = request;
    if (typeof onPhase === 'function') {
      const listener = (_event, event) => {
        if (event && typeof event.phase === 'string') onPhase(event.phase, event.detail);
      };
      ipcRenderer.on('lifecycle:phase', listener);
      const clear = () => ipcRenderer.removeListener('lifecycle:phase', listener);
      return ipcRenderer.invoke('lifecycle:run', { operation, phases: true })
        .then((result) => { clear(); return result; })
        .catch((error) => { clear(); throw error; });
    }
    return ipcRenderer.invoke('lifecycle:run', { operation, phases: Boolean(request.phases) });
  },
}));
