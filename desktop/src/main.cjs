const path = require('node:path');
const { createPythonApiTransport } = require('./python-api-bridge.cjs');

const LIFECYCLE_OPERATIONS = Object.freeze(['up', 'status', 'logs', 'stop', 'down']);
const DEFAULT_TIMEOUT_MS = 30_000;

function actionableError(error, operation = 'desktop operation') {
  const message = error?.message ?? String(error);
  if (/no such file|not found|ENOENT/i.test(message)) {
    return new Error(`Project or Python runtime was not found. Check the selected manifest and Python installation. Details: ${message}`);
  }
  if (/yaml|manifest|config|validation|invalid/i.test(message)) {
    return new Error(`The project manifest is invalid. Correct the reported manifest issue and open the project again. Details: ${message}`);
  }
  return new Error(`${operation} failed. Check that the project and Python API are available, then try again. Details: ${message}`);
}

function typedResult(operation, output) {
  const text = String(output ?? '').trim();
  return Object.freeze({ operation, ok: true, output: text, lines: text ? text.split(/\r?\n/) : [] });
}

function pathToFileURL(filePath) {
  return require('node:url').pathToFileURL(filePath);
}

function createDesktopHandlers({ ipcMain, dialog, repositoryRoot, transportFactory = createPythonApiTransport, timeoutMs = DEFAULT_TIMEOUT_MS, sdkUrl = null }) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  let selectedConfigPath;
  let sdkPromise;
  const active = new Map();

  function loadSdk() {
    const url = sdkUrl || pathToFileURL(path.resolve(repositoryRoot, 'sdk/dist/index.js')).href;
    sdkPromise ??= import(url);
    return sdkPromise;
  }

  ipcMain.handle('project:open', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Game Composer project', extensions: ['yml', 'yaml'] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const configPath = result.filePaths[0];
      const transport = transportFactory({ repositoryRoot, timeoutMs });
      const source = await transport.invoke({
        operation: 'config',
        configPath,
        projectDirectory: path.dirname(configPath),
        timeoutMs,
      });
      const { parseConfig } = await loadSdk();
      const config = parseConfig(source, { sourceName: path.basename(configPath) });
      selectedConfigPath = configPath;
      return { configPath, projectDirectory: path.dirname(configPath), config };
    } catch (error) {
      throw actionableError(error, 'Opening project');
    }
  });

  ipcMain.handle('lifecycle:run', async (event, request) => {
    const operation = typeof request === 'string' ? request : request?.operation;
    const phases = typeof request === 'object' && Boolean(request?.phases);
    const report = (phase, detail) => {
      if (phases) event?.sender?.send?.('lifecycle:phase', { phase, detail, at: new Date().toISOString() });
    };
    if (!LIFECYCLE_OPERATIONS.includes(operation)) {
      throw new Error(`Unsupported lifecycle operation: ${operation}. Choose up, status, logs, stop, or down.`);
    }
    if (!selectedConfigPath) throw new Error('Open a valid gamecomposer.yml file first.');

    const controller = new AbortController();
    const key = event?.sender;
    if (key) {
      active.get(key)?.abort();
      active.set(key, controller);
    }
    const timer = setTimeout(
      () => controller.abort(new Error(`${operation} timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
    const aborted = new Promise((_resolve, reject) => {
      controller.signal.addEventListener(
        'abort',
        () => reject(controller.signal.reason ?? new Error(`${operation} cancelled.`)),
        { once: true },
      );
    });
    key?.once?.('destroyed', () => controller.abort(new Error('The desktop window closed.')));

    try {
      report(operation, 'starting');
      const { createGameComposerClient } = await loadSdk();
      const transport = transportFactory({ repositoryRoot, timeoutMs });
      const client = createGameComposerClient(transport);
      const options = {
        configPath: selectedConfigPath,
        projectDirectory: path.dirname(selectedConfigPath),
        timeoutMs,
        signal: controller.signal,
      };
      report(operation, 'running');
      const output = await Promise.race([client[operation](options), aborted]);
      report(operation, 'done');
      if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Operation cancelled.');
      return typedResult(operation, output);
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Operation cancelled.');
      throw actionableError(error, operation);
    } finally {
      clearTimeout(timer);
      if (key && active.get(key) === controller) active.delete(key);
    }
  });

  return {
    abortAll() {
      for (const controller of active.values()) controller.abort(new Error('The desktop window closed.'));
      active.clear();
    },
  };
}

if (require.main === module) {
  const { app, BrowserWindow, dialog, ipcMain } = require('electron');
  const repositoryRoot = path.resolve(__dirname, '../..');
  let handlers;

  function createWindow() {
    const window = new BrowserWindow({
      width: 1180,
      height: 780,
      minWidth: 640,
      minHeight: 560,
      title: 'Game Composer',
      backgroundColor: '#101411',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.cjs'),
      },
    });
    handlers = createDesktopHandlers({ ipcMain, dialog, repositoryRoot });
    window.once('closed', () => handlers?.abortAll());
    window.loadFile(path.join(__dirname, 'index.html'));
  }

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    handlers?.abortAll();
    if (process.platform !== 'darwin') app.quit();
  });
}

module.exports = {
  createDesktopHandlers,
  typedResult,
  actionableError,
  LIFECYCLE_OPERATIONS,
};
