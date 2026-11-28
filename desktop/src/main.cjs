const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const { createContractAdapter } = require('./contract-adapter.cjs');

const adapter = createContractAdapter({ projectRoot: path.resolve(__dirname, '../..') });

ipcMain.handle('gamecomposer:choose-config', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Open Game Composer project',
    properties: ['openFile'],
    filters: [{ name: 'Game Composer manifest', extensions: ['yml', 'yaml'] }],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('gamecomposer:describe', (_event, configPath) => adapter.describeContract(configPath));
ipcMain.handle('gamecomposer:lifecycle', (_event, request) => adapter.runLifecycle(request));

function createWindow() {
  const window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 760,
    minHeight: 560,
    title: 'Game Composer',
    backgroundColor: '#101411',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  window.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
