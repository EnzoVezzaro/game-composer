// IPC handlers for the desktop shell. Electron boot lives in app.cjs so this
// module can be required by Node tests without starting a window.
const path = require('node:path');
const { createPythonApiTransport } = require('./python-api-bridge.cjs');
const { locatePython } = require('./python-locator.cjs');
const { listTemplates, resolveTemplate } = require('./templates.cjs');

const LIFECYCLE_OPERATIONS = Object.freeze(['up', 'status', 'logs', 'stop', 'down']);
const DEFAULT_TIMEOUT_MS = 30_000;
const UP_TIMEOUT_MS = 120_000;
const PROBE_TIMEOUT_MS = 2_000;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

// Electron IPC keeps only `message`, so the bridge code travels as a "[CODE] " prefix.
function actionableError(error, operation = 'desktop operation') {
  const message = error?.message ?? String(error);
  const code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]+$/.test(error.code) ? error.code : null;
  const prefix = code ? `[${code}] ` : '';
  if (!code && /no such file|ENOENT/i.test(message)) {
    return new Error(`[PYTHON_API_CONFIG_NOT_FOUND] Project or Python runtime was not found. ${message}`);
  }
  if (!code && /yaml|manifest|validation|invalid/i.test(message)) {
    return new Error(`The project manifest is invalid. Correct the reported manifest issue and open the project again. Details: ${message}`);
  }
  return new Error(`${prefix}${operation} failed: ${message}`);
}

function typedResult(operation, output) {
  const text = String(output ?? '').trim();
  return Object.freeze({ operation, ok: true, output: text, lines: text ? text.split(/\r?\n/) : [] });
}

function isLoopbackUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function createDesktopHandlers({
  ipcMain,
  dialog,
  shell = null,
  repositoryRoot,
  transportFactory = createPythonApiTransport,
  pythonLocator = locatePython,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  upTimeoutMs = UP_TIMEOUT_MS,
  sdkUrl = null,
}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  let project = null;
  let sdkPromise;
  let pythonPromise;
  const active = new Map();

  function loadSdk() {
    const url = sdkUrl || require('node:url').pathToFileURL(path.resolve(repositoryRoot, 'sdk/dist/index.js')).href;
    sdkPromise ??= import(url);
    return sdkPromise;
  }

  function checkRuntime(force = false) {
    if (force || !pythonPromise) {
      pythonPromise = Promise.resolve(pythonLocator({ repositoryRoot })).catch((error) => {
        pythonPromise = null;
        throw error;
      });
    }
    return pythonPromise;
  }

  async function transportFor(limitMs) {
    const python = await checkRuntime();
    if (!python.ok) {
      const error = new Error(python.message);
      error.code = 'PYTHON_API_MODULE_UNAVAILABLE';
      throw error;
    }
    return transportFactory({ repositoryRoot, timeoutMs: limitMs, requestTimeoutMs: limitMs, pythonExecutable: python.executable });
  }

  async function loadProject(configPath, origin) {
    const transport = await transportFor(timeoutMs);
    const source = await transport.invoke({ operation: 'config', configPath, projectDirectory: path.dirname(configPath), timeoutMs });
    const { parseConfig } = await loadSdk();
    const config = parseConfig(source, { sourceName: path.basename(configPath) });
    project = { configPath, services: new Set(Object.keys(config?.services ?? {})) };
    return { configPath, projectDirectory: path.dirname(configPath), config, origin };
  }

  ipcMain.handle('runtime:check', async (_event, request) => {
    try {
      return await checkRuntime(Boolean(request?.force));
    } catch (error) {
      throw actionableError(error, 'Checking Python');
    }
  });

  ipcMain.handle('templates:list', async () => {
    try {
      return listTemplates(repositoryRoot).map(({ id, number, title, description, platforms }) => ({ id, number, title, description, platforms }));
    } catch (error) {
      throw actionableError(error, 'Listing templates');
    }
  });

  ipcMain.handle('project:openTemplate', async (_event, id) => {
    try {
      const template = resolveTemplate(repositoryRoot, id);
      return await loadProject(template.configPath, { kind: 'template', id: template.id, title: template.title });
    } catch (error) {
      throw actionableError(error, 'Opening template');
    }
  });

  ipcMain.handle('project:open', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Game Composer project', extensions: ['yml', 'yaml'] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      return await loadProject(result.filePaths[0], { kind: 'file' });
    } catch (error) {
      throw actionableError(error, 'Opening project');
    }
  });

  ipcMain.handle('sandbox:probe', async (_event, url) => {
    if (!isLoopbackUrl(url) || typeof fetchImpl !== 'function') return { health: 'not checked' };
    try {
      const response = await fetchImpl(url, { method: 'GET', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
      return { health: response.ok ? 'responding' : `HTTP ${response.status}` };
    } catch {
      return { health: 'no response' };
    }
  });

  ipcMain.handle('sandbox:openUrl', async (_event, url) => {
    if (!isLoopbackUrl(url) || !shell) return false;
    await shell.openExternal(url);
    return true;
  });

  const requestKey = (event, operation, services) => `${event?.sender?.id ?? 'window'}:${operation}:${services.join(',')}`;

  // Cancels an in-flight request with the same operation and services from the same window.
  ipcMain.handle('lifecycle:cancel', async (event, request) => {
    const operation = request?.operation;
    const services = Array.isArray(request?.services) ? request.services.filter((name) => typeof name === 'string') : [];
    if (!LIFECYCLE_OPERATIONS.includes(operation)) return false;
    const controller = active.get(requestKey(event, operation, services));
    if (!controller) return false;
    controller.abort(new Error(`${operation} cancelled by the user. Press Refresh status to see the current state.`));
    return true;
  });

  ipcMain.handle('lifecycle:run', async (event, request) => {
    const operation = typeof request === 'string' ? request : request?.operation;
    const services = Array.isArray(request?.services) ? request.services : [];
    const phases = typeof request === 'object' && Boolean(request?.phases);
    const report = (phase, detail) => {
      if (phases) event?.sender?.send?.('lifecycle:phase', { phase, detail, at: new Date().toISOString() });
    };
    if (!LIFECYCLE_OPERATIONS.includes(operation)) {
      throw new Error(`Unsupported lifecycle operation: ${operation}. Choose up, status, logs, stop, or down.`);
    }
    if (!project) throw new Error('Open a valid gamecomposer.yml file first.');
    const unknown = services.filter((name) => !project.services.has(name));
    if (unknown.length) throw new Error(`Unknown sandbox: ${unknown.join(', ')}. Choose one from the open manifest.`);

    const limitMs = operation === 'up' ? upTimeoutMs : timeoutMs;
    const controller = new AbortController();
    const key = requestKey(event, operation, services);
    active.get(key)?.abort();
    active.set(key, controller);
    const timer = setTimeout(() => controller.abort(new Error(`${operation} timed out after ${limitMs} ms`)), limitMs);
    const aborted = new Promise((_resolve, reject) => {
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason ?? new Error(`${operation} cancelled.`)), { once: true });
    });
    event?.sender?.once?.('destroyed', () => controller.abort(new Error('The desktop window closed.')));

    try {
      report(operation, 'starting');
      const { createGameComposerClient } = await loadSdk();
      const client = createGameComposerClient(await transportFor(limitMs));
      const options = {
        configPath: project.configPath,
        projectDirectory: path.dirname(project.configPath),
        timeoutMs: limitMs,
        signal: controller.signal,
        ...(services.length ? { services } : {}),
      };
      report(operation, 'running');
      const output = await Promise.race([client[operation](options), aborted]);
      report(operation, 'done');
      return typedResult(operation, output);
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Operation cancelled.');
      throw actionableError(error?.cause ?? error, operation);
    } finally {
      clearTimeout(timer);
      if (active.get(key) === controller) active.delete(key);
    }
  });

  return {
    abortAll() {
      for (const controller of active.values()) controller.abort(new Error('The desktop window closed.'));
      active.clear();
    },
  };
}

module.exports = {
  createDesktopHandlers,
  typedResult,
  actionableError,
  isLoopbackUrl,
  LIFECYCLE_OPERATIONS,
};
