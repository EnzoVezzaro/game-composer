const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameComposerDesktop', Object.freeze({
  openProject: () => ipcRenderer.invoke('project:open'),
  runLifecycle: (operation) => ipcRenderer.invoke('lifecycle:run', operation),
}));
