const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameComposerDesktop', {
  contractStatus: 'CONNECTED',
  chooseConfig: () => ipcRenderer.invoke('gamecomposer:choose-config'),
  describeContract: (configPath) => ipcRenderer.invoke('gamecomposer:describe', configPath),
  runLifecycle: (request) => ipcRenderer.invoke('gamecomposer:lifecycle', request),
});
