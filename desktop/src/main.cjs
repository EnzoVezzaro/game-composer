const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const { createPythonApiTransport } = require('./python-api-bridge.cjs');

let sdkPromise;
let selectedConfigPath;
const repositoryRoot = path.resolve(__dirname, '../..');

function loadSdk() {
  sdkPromise ??= import(pathToFileURL(path.resolve(__dirname, '../../sdk/dist/index.js')).href);
  return sdkPromise;
}

function pathToFileURL(filePath) {
  return require('node:url').pathToFileURL(filePath);
}

async function inspectProject(configPath) {
  const { parseConfig } = await loadSdk();
  const transport = createPythonApiTransport({ repositoryRoot });
  const source = await transport.invoke({ operation: 'config', configPath, projectDirectory: path.dirname(configPath) });
  return parseConfig(source, { sourceName: path.basename(configPath) });
}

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

ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'Game Composer project', extensions: ['yml', 'yaml'] }],
  });
  if (result.canceled || !result.filePaths[0]) return null;

  const configPath = result.filePaths[0];
  const config = await inspectProject(configPath);
  selectedConfigPath = configPath;
  return { configPath, projectDirectory: path.dirname(configPath), config };
});

ipcMain.handle('lifecycle:run', async (_event, operation) => {
  if (!selectedConfigPath) throw new Error('Open a gamecomposer.yml file first.');
  if (!['up', 'down', 'status'].includes(operation)) throw new Error(`Unsupported lifecycle operation: ${operation}`);
  const { createGameComposerClient } = await loadSdk();
  const client = createGameComposerClient(createPythonApiTransport({ repositoryRoot }));
  const options = { configPath: selectedConfigPath, projectDirectory: path.dirname(selectedConfigPath) };
  return client[operation](options);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
