// IPC handlers for the desktop shell. Electron boot lives in app.cjs so this
// module can be required by Node tests without starting a window.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createPythonApiTransport } = require('./python-api-bridge.cjs');
const { createPythonRequestTransport } = require('./python-request-bridge.cjs');
const { createSettingsStore } = require('./settings-store.cjs');
const { defaults: DEFAULT_SETTINGS } = require('./settings-schema.js');
const { locatePython } = require('./python-locator.cjs');
const runtimeFacts = require('./runtime-facts.cjs');
const { listTemplates, resolveTemplate, templateProjectPath, materializeTemplate } = require('./templates.cjs');
const { createControllerManager } = require('./virtual-controller.cjs');
const { normalizePlatform } = require('./player-window.cjs');
const { registerPhonePad } = require('./phone-pad-ipc.cjs');

const LIFECYCLE_OPERATIONS = Object.freeze(['up', 'status', 'logs', 'stop', 'down']);
const DEFAULT_TIMEOUT_MS = 30_000;
const UP_TIMEOUT_MS = 120_000;
const PROBE_TIMEOUT_MS = 2_000;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const INSTANCE_ID = /^[a-z0-9]{1,16}$/;

function readPackageVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version || ''; } catch { return ''; }
}

// Same id the Python runtime derives (sha256 of the resolved manifest path).
function projectIdFor(configPath) {
  let resolved = path.resolve(configPath);
  try { resolved = fs.realpathSync(resolved); } catch { /* keep the resolved path */ }
  return crypto.createHash('sha256').update(resolved, 'utf8').digest('hex').slice(0, 12);
}

async function manifestIsMissing(configPath) {
  try {
    await fs.promises.stat(configPath);
    return false;
  } catch (error) {
    // Keep inaccessible paths eligible for an explicit reopen and its error.
    return error.code === 'ENOENT';
  }
}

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

// `up --new` prints "instance: <id>" first.
function newInstanceId(output) {
  const match = /^instance: ([a-z0-9]{1,16})$/m.exec(String(output ?? ''));
  return match ? match[1] : null;
}

function isLoopbackUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

// The renderer names a Python operation ("library.addConsole") and a small JSON
// payload. Python keeps the operation allowlist and validates every field; here
// the shape and size are checked, and the storage locations (data, cache,
// registry URL) can never be chosen by the page: they come from the environment.
const REGISTRY_OPERATION = /^(registry|library|manifest|sandbox)\.[A-Za-z]{1,40}$/;
const MAX_REGISTRY_PAYLOAD_BYTES = 256 * 1024;
const CREATE_OPERATIONS = new Set(['sandbox.create', 'sandbox.createLocal', 'sandbox.createFromUrls', 'sandbox.createFromTemplateSource']);
const RENDERER_FORBIDDEN_KEYS = Object.freeze(['dataDir', 'cacheDir', 'registryUrl']);
function registryPayload(request) {
  if (!request || typeof request.operation !== 'string' || !REGISTRY_OPERATION.test(request.operation)
    || !request.payload || typeof request.payload !== 'object' || Array.isArray(request.payload)) {
    throw new TypeError('A registry operation and payload are required.');
  }
  const text = JSON.stringify(request.payload);
  if (Buffer.byteLength(text) > MAX_REGISTRY_PAYLOAD_BYTES) throw new RangeError('The request payload is too large.');
  const payload = JSON.parse(text);
  for (const key of RENDERER_FORBIDDEN_KEYS) delete payload[key];
  return payload;
}

function createDesktopHandlers({
  ipcMain,
  dialog,
  shell = null,
  openPlayerWindow = null,
  repositoryRoot,
  transportFactory = createPythonApiTransport,
  pythonLocator = locatePython,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  upTimeoutMs = UP_TIMEOUT_MS,
  sdkUrl = null,
  userDataPath = null,
  kiriLocator = runtimeFacts.locateKiri,
  pythonFactsProbe = runtimeFacts.pythonFacts,
  revisionProbe = runtimeFacts.gitRevision,
  appInfo = null,
  onSettingsChange = () => {},
  previewStore = null,
  requestPhonePad = () => {},
  remotePad = null,
}) {
  if (!repositoryRoot) throw new TypeError('repositoryRoot is required.');
  // Every project open in this window, by manifest path. Sandboxes are not
  // stored here: the instance list is read from Kiri on every refresh.
  const projects = new Map();
  let knownManifests = new Set();
  let knownSandboxes = new Set();
  let sdkPromise;
  let pythonPromise;
  let detectedPromise = null;
  const settingsStore = userDataPath ? createSettingsStore(path.join(userDataPath, 'settings.json')) : null;
  const packagedMac = appInfo?.packaged && process.platform === 'darwin';
  const templateWorkspace = packagedMac && userDataPath ? path.join(userDataPath, 'templates') : null;
  const active = new Map();
  const controller = createControllerManager({ repositoryRoot, userDataPath });
  const phonePad = registerPhonePad({
    ipcMain, openPlayerWindow, isLoopbackUrl, normalizePlatform, requestPhonePad, remotePad, userDataPath,
  });

  function loadSdk() {
    const url = sdkUrl || require('node:url').pathToFileURL(path.resolve(repositoryRoot, 'sdk/dist/index.js')).href;
    sdkPromise ??= import(url);
    return sdkPromise;
  }

  function storedSettings() {
    try { return settingsStore ? settingsStore.load() : structuredClone(DEFAULT_SETTINGS); } catch { return structuredClone(DEFAULT_SETTINGS); }
  }

  // Settings overrides that the Python runtime reads from its environment.
  function runtimeEnv(settings = storedSettings()) {
    const runtime = settings.runtime || {};
    const env = {};
    if (runtime.kiriPath) env.GAMECOMPOSER_KIRI = runtime.kiriPath;
    if (runtime.socket) env.DOCKER_HOST = `unix://${runtime.socket}`;
    return env;
  }

  function checkRuntime(force = false) {
    if (force || !pythonPromise) {
      const override = storedSettings().runtime?.pythonPath || '';
      pythonPromise = Promise.resolve(pythonLocator({ repositoryRoot, ...(appInfo?.packaged ? { packaged: true } : {}), ...(override ? { override } : {}) })).catch((error) => {
        pythonPromise = null;
        throw error;
      });
    }
    return pythonPromise;
  }

  async function detect(settings) {
    const runtime = settings.runtime || {};
    const [python, kiri, revision] = await Promise.all([
      checkRuntime().catch((error) => ({ ok: false, reason: 'error', message: error?.message || String(error) })),
      Promise.resolve(kiriLocator({ override: runtime.kiriPath || '', socketOverride: runtime.socket || '' }))
        .catch((error) => ({ ok: false, reason: 'error', detail: error?.message || String(error) })),
      Promise.resolve(revisionProbe({ repositoryRoot })).catch(() => ''),
    ]);
    const facts = python.ok
      ? await Promise.resolve(pythonFactsProbe({ executable: python.executable, repositoryRoot, env: { ...process.env, ...runtimeEnv(settings) } }))
        .catch((error) => ({ ok: false, reason: 'probe-failed', detail: error?.message || String(error) }))
      : { ok: false, reason: 'no-python' };
    const info = appInfo || {};
    return {
      detectedAt: Date.now(),
      python,
      kiri,
      registry: facts.ok ? { url: facts.registryUrl, defaultUrl: facts.defaultRegistryUrl, cacheDir: facts.cacheDir } : { reason: facts.reason, detail: facts.detail || '' },
      library: facts.ok ? { dataFolder: facts.dataDir } : { reason: facts.reason, detail: facts.detail || '' },
      app: {
        name: info.name || 'Kitty',
        version: info.version || readPackageVersion(),
        electron: info.electron || process.versions.electron || '',
        chrome: info.chrome || process.versions.chrome || '',
        node: process.versions.node,
        platform: `${process.platform} ${process.arch}`,
        revision,
        packaged: Boolean(info.packaged),
      },
    };
  }

  async function transportFor(limitMs) {
    const python = await checkRuntime();
    if (!python.ok) {
      const error = new Error(python.message);
      error.code = 'PYTHON_API_MODULE_UNAVAILABLE';
      throw error;
    }
    return transportFactory({ repositoryRoot, timeoutMs: limitMs, requestTimeoutMs: limitMs, pythonExecutable: python.executable, extraEnv: runtimeEnv() });
  }

  async function loadProject(configPath, origin) {
    const transport = await transportFor(timeoutMs);
    const source = await transport.invoke({ operation: 'config', configPath, projectDirectory: path.dirname(configPath), timeoutMs });
    const { parseConfig } = await loadSdk();
    const config = parseConfig(source, { sourceName: path.basename(configPath) });
    const projectId = projectIdFor(configPath);
    projects.set(configPath, { configPath, projectId, services: new Set(Object.keys(config?.services ?? {})) });
    return { configPath, projectId, projectDirectory: path.dirname(configPath), config, origin };
  }

  function originFor(configPath) {
    const resolved = path.resolve(configPath);
    const template = listTemplates(repositoryRoot).find((entry) => path.resolve(entry.configPath) === resolved
      || (templateWorkspace && path.resolve(templateProjectPath(templateWorkspace, entry)) === resolved));
    return template ? { kind: 'template', id: template.id, title: template.title } : { kind: 'file' };
  }

  function isBundledProject(configPath) {
    if (!packagedMac) return false;
    let resolved = path.resolve(configPath);
    let root = path.resolve(repositoryRoot);
    try { resolved = fs.realpathSync(resolved); } catch { /* Let Python report missing manifests. */ }
    try { root = fs.realpathSync(root); } catch { /* Fall back to the configured root. */ }
    return resolved.startsWith(root + path.sep);
  }

  function projectFor(request) {
    const configPath = typeof request?.configPath === 'string' ? request.configPath : null;
    if (configPath) {
      const found = projects.get(configPath);
      if (!found) throw new Error('That project is not open in this window. Open it from the Project view first.');
      return found;
    }
    if (projects.size === 1) return [...projects.values()][0];
    if (projects.size === 0) throw new Error('Open a valid gamecomposer.yml file first.');
    throw new Error('Several projects are open; choose which project this action is for.');
  }

  ipcMain.handle('runtime:check', async (_event, request) => {
    try {
      return await checkRuntime(Boolean(request?.force));
    } catch (error) {
      throw actionableError(error, 'Checking Python');
    }
  });

  ipcMain.handle('registry:request', async (_event, request) => {
    const payload = registryPayload(request);
    const python = await checkRuntime();
    if (!python.ok) throw new Error(python.message);
    const settings = storedSettings();
    if (payload.registryUrl === undefined && /^https:\/\//.test(settings.registry?.url || '')) payload.registryUrl = settings.registry.url;
    if (payload.dataDir === undefined && settings.library?.dataFolder) payload.dataDir = settings.library.dataFolder;
    const result = await createPythonRequestTransport({ repositoryRoot, pythonExecutable: python.executable, extraEnv: runtimeEnv(settings) }).invoke(request.operation, payload);
    if (!result.ok || !CREATE_OPERATIONS.has(request.operation)) return result;
    // The new project can be opened before any Kiri container exists.
    const project = result.data;
    const origin = { kind: 'created', id: project.id };
    return { ...result, data: { ...project, ...await loadProject(project.manifestPath, origin) } };
  });
  ipcMain.handle('manifest:schema', async () => JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'specs/game-compose.schema.json'), 'utf8')));
  ipcMain.handle('file:pickRom', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Game ROM', extensions: ['nes','fds','sfc','smc','gb','gbc','gba','md','gen','sms','gg','n64','z64','v64','nds','iso','cue','chd','pce','a26','ngp','ngc','ws','wsc','vb','zip','7z'] }, { name: 'All files', extensions: ['*'] }] });
    return result.canceled ? null : result.filePaths[0] || null;
  });
  ipcMain.handle('file:pickManifest', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Kitty manifest', extensions: ['yml','yaml'] }] });
    return result.canceled ? null : result.filePaths[0] || null;
  });
  // Library / Create sources: one file or one folder on this computer. Only the
  // chosen path is returned; Python hashes it and nothing is uploaded.
  ipcMain.handle('file:pickPath', async (_event, request) => {
    const folder = request?.folder === true;
    const result = await dialog.showOpenDialog({ properties: [folder ? 'openDirectory' : 'openFile'] });
    return result.canceled ? null : result.filePaths[0] || null;
  });
  ipcMain.handle('file:pickCover', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Cover image', extensions: ['png','jpg','jpeg','webp','gif'] }] });
    return result.canceled ? null : result.filePaths[0] || null;
  });
  ipcMain.handle('settings:get', async () => settingsStore ? settingsStore.load() : { ...DEFAULT_SETTINGS });
  ipcMain.handle('settings:save', async (_event, value) => {
    if (!settingsStore) throw new Error('Settings storage is unavailable.');
    const saved = settingsStore.save(value);
    detectedPromise = null; // overrides change what is effective
    onSettingsChange(saved);
    return saved;
  });
  ipcMain.handle('settings:resetGroup', async (_event, group) => {
    if (!settingsStore) throw new Error('Settings storage is unavailable.');
    const saved = settingsStore.resetGroup(String(group));
    detectedPromise = null;
    onSettingsChange(saved);
    return saved;
  });
  // Stored overrides plus what the app detects and would use without them.
  // `force` re-runs every probe (Re-detect); the Python check it refreshes is
  // the same one the top-bar runtime chip reads.
  ipcMain.handle('settings:effective', async (_event, request) => {
    const force = Boolean(request?.force);
    const settings = storedSettings();
    if (force || !detectedPromise) {
      if (force) checkRuntime(true).catch(() => {});
      detectedPromise = detect(settings).catch((error) => { detectedPromise = null; throw error; });
    }
    return { settings, detected: await detectedPromise };
  });
  ipcMain.handle('settings:openDataFolder', async () => {
    const detected = await (detectedPromise || (detectedPromise = detect(storedSettings())));
    const folder = storedSettings().library?.dataFolder || detected.library?.dataFolder || '';
    if (!folder || !shell?.openPath) return { ok: false, path: folder };
    fs.mkdirSync(folder, { recursive: true });
    const failure = await shell.openPath(folder);
    return { ok: !failure, path: folder, message: failure || '' };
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
      // Up creates project-local caches and storage. Keep the bundled template read-only.
      const configPath = templateWorkspace ? materializeTemplate(templateWorkspace, template) : template.configPath;
      return await loadProject(configPath, { kind: 'template', id: template.id, title: template.title });
    } catch (error) {
      throw actionableError(error, 'Opening template');
    }
  });

  ipcMain.handle('project:open', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Kitty project', extensions: ['yml', 'yaml'] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      return await loadProject(result.filePaths[0], { kind: 'file' });
    } catch (error) {
      throw actionableError(error, 'Opening project');
    }
  });

  // Every Game Composer instance Kiri knows about (`gamecompose ls`), so the
  // list survives an app restart. Manifest paths seen here may be restored.
  async function listSandboxes() {
    const transport = await transportFor(timeoutMs);
    const raw = await transport.invoke({ operation: 'ls', configPath: '', projectDirectory: repositoryRoot, timeoutMs });
    const records = JSON.parse(String(raw || '[]'));
    if (!Array.isArray(records)) throw new Error('the instance list was not a JSON array');
    const manifests = new Set(records.map((record) => record?.manifest).filter((value) => typeof value === 'string' && value));
    const missingByPath = new Map(await Promise.all([...manifests].map(async (manifest) =>
      [manifest, await manifestIsMissing(manifest)])));
    knownManifests = manifests;
    knownSandboxes = new Set(records.filter((record) => record && typeof record.manifest === 'string' && typeof record.service === 'string')
      .map((record) => [record.manifest, record.instance ?? '1', record.service].join('\u0000')));
    return records.map((record) => missingByPath.get(record?.manifest) ? { ...record, manifestMissing: true } : record);
  }

  ipcMain.handle('sandboxes:list', async () => {
    try {
      return await listSandboxes();
    } catch (error) {
      throw actionableError(error?.cause ?? error, 'Listing sandboxes');
    }
  });

  // Reopens a project whose manifest path came from the Kiri listing.
  ipcMain.handle('project:restore', async (_event, configPath) => {
    try {
      if (typeof configPath !== 'string' || !knownManifests.has(configPath)) {
        throw new Error('Only projects that own a listed sandbox can be reopened this way.');
      }
      if (await manifestIsMissing(configPath)) {
        throw Object.assign(new Error(`The manifest no longer exists: ${configPath}`), { code: 'PROJECT_MANIFEST_MISSING' });
      }
      return await loadProject(configPath, originFor(configPath));
    } catch (error) {
      throw actionableError(error, 'Reopening project');
    }
  });

  // Closing a project only hides it here; its sandboxes keep running in Kiri.
  ipcMain.handle('project:close', async (_event, configPath) => projects.delete(String(configPath)));

  ipcMain.handle('sandbox:probe', async (_event, url) => {
    if (!isLoopbackUrl(url) || typeof fetchImpl !== 'function') return { health: 'not checked' };
    try {
      const response = await fetchImpl(url, { method: 'GET', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
      return { health: response.ok ? 'responding' : `HTTP ${response.status}` };
    } catch {
      return { health: 'no response' };
    }
  });

  // Sandbox preview: the first-boot screenshot of a running player (loopback
  // only, captured once in a hidden muted window; see sandbox-preview.cjs).
  ipcMain.handle('sandbox:preview', async (_event, request) => (previewStore ? previewStore.get(request || {}) : null));
  ipcMain.handle('sandbox:capturePreview', async (_event, request) => {
    if (!previewStore || !request || !isLoopbackUrl(request.url)) return null;
    return previewStore.capture({ configPath: String(request.configPath || ''), service: String(request.service || ''), url: String(request.url) });
  });

  // "Open player" is a native Kitty window, never a system browser: same
  // loopback-only guard as the health probe, then a fresh single-purpose window.
  ipcMain.handle('sandbox:openUrl', async (_event, request) => {
    // The renderer resolves `services.<name>.console.platform` from the
    // manifest row; the native window sizes itself from that console. A bare
    // URL (older callers, tray) still works and falls back to NES.
    const value = request && typeof request === 'object' ? request.url : request;
    if (!isLoopbackUrl(value) || typeof openPlayerWindow !== 'function') return false;
    const platform = request && typeof request === 'object' ? request.platform : null;
    await phonePad.openTrackedPlayer(String(value), { platform: normalizePlatform(platform) });
    return true;
  });

  // Phone controller: start a LAN bridge for this sandbox's loopback player
  // URL, then the renderer opens the returned QR page in the system browser.
  ipcMain.handle('controller:start', async (_event, request) => {
    try {
      return await controller.start(request?.url);
    } catch (error) {
      throw actionableError(error, 'Starting the phone controller');
    }
  });
  ipcMain.handle('controller:stop', async () => controller.stop());

  // Tray actions identify one Kiri-listed manifest, instance and service.
  // Load the manifest before dispatch so the shared SDK lifecycle keeps its
  // normal validation, dependency handling and stop grace period.
  async function trayLifecycle(request) {
    const operation = request?.operation;
    if (!['stop', 'down', 'logs'].includes(operation)) throw new Error('Unsupported tray lifecycle action.');
    const configPath = request?.configPath;
    const instance = request?.instance;
    const service = request?.service;
    if (typeof configPath !== 'string') throw new Error('Invalid sandbox manifest.');
    if (typeof instance !== 'string' || !INSTANCE_ID.test(instance)) throw new Error('Invalid sandbox instance.');
    if (typeof service !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/i.test(service)) throw new Error('Invalid sandbox service.');
    await listSandboxes();
    if (!knownManifests.has(configPath) || !knownSandboxes.has([configPath, instance, service].join('\u0000'))) {
      throw new Error('The sandbox is no longer in Kiri. Refresh the tray and try again.');
    }
    await loadProject(configPath, originFor(configPath));
    const { createGameComposerClient } = await loadSdk();
    const client = createGameComposerClient(await transportFor(timeoutMs));
    const project = projects.get(configPath);
    if (!project.services.has(service)) throw new Error('The sandbox service is not in its project manifest.');
    return client[operation]({ configPath, projectDirectory: path.dirname(configPath), instance, services: [service], timeoutMs });
  }

  // One key per window + project + instance + operation + services, so
  // requests for different sandboxes never cancel or replace each other.
  const requestKey = (event, configPath, instance, operation, services) => [
    event?.sender?.id ?? 'window', configPath, instance, operation, services.join(','),
  ].join('\u0000');

  function instanceFrom(request) {
    if (request?.newInstance) return 'new';
    const value = request?.instance;
    if (value === undefined || value === null || value === '') return '1';
    if (typeof value !== 'string' || !INSTANCE_ID.test(value)) {
      throw new Error('Instance ids are 1-16 lowercase letters or digits.');
    }
    return value;
  }

  // Cancels the in-flight request for the same sandbox(es) and operation from the same window.
  ipcMain.handle('lifecycle:cancel', async (event, request) => {
    const operation = request?.operation;
    const services = Array.isArray(request?.services) ? request.services.filter((name) => typeof name === 'string') : [];
    if (!LIFECYCLE_OPERATIONS.includes(operation)) return false;
    let key;
    try {
      key = requestKey(event, projectFor(request).configPath, instanceFrom(request), operation, services);
    } catch {
      return false;
    }
    const controller = active.get(key);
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
    const project = projectFor(request);
    if (operation === 'up' && isBundledProject(project.configPath)) {
      throw new Error('This project is inside Kitty.app. Open it from Studio to use a writable copy, or move the project folder outside Kitty.app.');
    }
    const instance = instanceFrom(request);
    if (instance === 'new' && operation !== 'up') throw new Error('A new instance can only be started with up.');
    const unknown = services.filter((name) => !project.services.has(name));
    if (unknown.length) throw new Error(`Unknown sandbox: ${unknown.join(', ')}. Choose one from the open manifest.`);

    const limitMs = operation === 'up' ? upTimeoutMs : timeoutMs;
    const controller = new AbortController();
    const key = requestKey(event, project.configPath, instance, operation, services);
    active.get(key)?.abort();
    active.set(key, controller);
    const timer = setTimeout(() => controller.abort(new Error(`${operation} timed out after ${limitMs} ms`)), limitMs);
    const aborted = new Promise((_resolve, reject) => {
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason ?? new Error(`${operation} cancelled.`)), { once: true });
    });
    // Removed again in finally: one listener per request would otherwise pile up on the window.
    const onDestroyed = () => controller.abort(new Error('The desktop window closed.'));
    event?.sender?.once?.('destroyed', onDestroyed);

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
        ...(instance === 'new' ? { newInstance: true } : instance !== '1' ? { instance } : {}),
      };
      report(operation, 'running');
      const output = await Promise.race([client[operation](options), aborted]);
      report(operation, 'done');
      return { ...typedResult(operation, output), configPath: project.configPath, instance: newInstanceId(output) ?? instance };
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Operation cancelled.');
      throw actionableError(error?.cause ?? error, operation);
    } finally {
      clearTimeout(timer);
      event?.sender?.removeListener?.('destroyed', onDestroyed);
      if (active.get(key) === controller) active.delete(key);
    }
  });

  return {
    trayLifecycle,
    controllerStop: () => { phonePad.stop('app-quit'); return controller.stop(); },
    phonePad,
    abortAll() {
      // The Kitty window owns the dialog that shows the public link.
      phonePad.stop('window-closed');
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
  projectIdFor,
  registryPayload,
  LIFECYCLE_OPERATIONS,
};
