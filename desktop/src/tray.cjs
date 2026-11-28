// Menu bar (Electron Tray) controller. Electron classes and timers are
// injected so the refresh loop, badge and cleanup are testable in Node.
const path = require('node:path');
const { buildMenuTemplate, trayState } = require('./tray-menu.cjs');

const ICON_DIR = path.join(__dirname, '..', 'assets', 'brand', 'tray');
const IDLE_INTERVAL_MS = 5_000;
const OPEN_INTERVAL_MS = 2_000;
const OPEN_WAIT_MS = 800;

function createTrayController({
  Tray,
  Menu,
  nativeImage,
  insight,
  actions,
  platform = process.platform,
  iconDir = ICON_DIR,
  idleIntervalMs = IDLE_INTERVAL_MS,
  openIntervalMs = OPEN_INTERVAL_MS,
  timers = { setInterval, clearInterval, setTimeout, clearTimeout },
  now = () => Date.now(),
  onError = () => {},
}) {
  for (const [name, value] of Object.entries({ Tray, Menu, nativeImage, insight, actions })) {
    if (!value) throw new TypeError(`${name} is required.`);
  }
  let tray = null;
  let timer = null;
  let timerMs = 0;
  let menu = null;
  let menuOpen = false;
  let snapshot = null;
  let inFlight = null;
  let actionError = null;
  let generation = 0;
  const icons = {};

  function icon(warning) {
    const key = warning ? 'warning' : 'normal';
    if (!icons[key]) {
      const image = nativeImage.createFromPath(path.join(iconDir, warning ? 'trayWarningTemplate.png' : 'trayTemplate.png'));
      image.setTemplateImage?.(true);
      icons[key] = image;
    }
    return icons[key];
  }

  const guarded = (fn) => async (...args) => {
    try {
      actionError = null;
      return await fn(...args);
    } catch (error) {
      actionError = { source: 'Menu action', message: error?.message ?? String(error), at: now() };
      onError(error);
      render();
      return undefined;
    }
  };

  const afterChange = (fn) => guarded(async (sandbox) => {
    try {
      return await fn(sandbox);
    } finally {
      await refresh();
    }
  });

  const bound = {
    openApp: guarded(() => actions.openApp()),
    newSandbox: guarded(() => actions.newSandbox()),
    openPlayer: guarded((sandbox) => (sandbox.url ? actions.openPlayer(sandbox.url, sandbox) : undefined)),
    showInApp: guarded((sandbox) => actions.showInApp(sandbox)),
    showLogs: guarded((sandbox) => actions.showLogs(sandbox)),
    stop: afterChange((sandbox) => actions.stop(sandbox)),
    down: afterChange((sandbox) => actions.down(sandbox)),
    refresh: () => refresh(),
    quit: actions.quit ? () => actions.quit() : null,
  };

  function render() {
    if (!tray) return;
    const state = trayState(snapshot);
    tray.setImage(icon(state.warning));
    tray.setToolTip(state.tooltip);
    if (platform === 'darwin') tray.setTitle(state.title, { fontType: 'monospacedDigit' });
    menu = Menu.buildFromTemplate(buildMenuTemplate(snapshot, bound, { refreshing: Boolean(inFlight), actionError }));
    menu.on?.('menu-will-show', () => { menuOpen = true; schedule(); });
    menu.on?.('menu-will-close', () => { menuOpen = false; schedule(); });
    // Linux needs a context menu set on the tray; macOS and Windows pop the
    // menu up on click so it can be refreshed right before it shows.
    if (platform === 'linux') tray.setContextMenu(menu);
  }

  function refresh() {
    if (!tray) return Promise.resolve(snapshot);
    if (inFlight) return inFlight;
    const mine = generation;
    inFlight = insight.snapshot()
      .then((next) => {
        if (mine === generation) snapshot = next;
      })
      .catch((error) => {
        onError(error);
      })
      .finally(() => {
        if (mine !== generation) return;
        inFlight = null;
        render();
      })
      .then(() => snapshot);
    return inFlight;
  }

  function schedule() {
    if (!tray) return;
    const wanted = menuOpen ? openIntervalMs : idleIntervalMs;
    if (timer && timerMs === wanted) return;
    if (timer) timers.clearInterval(timer);
    timerMs = wanted;
    timer = timers.setInterval(() => { refresh(); }, wanted);
    timer.unref?.();
  }

  async function openMenu() {
    if (!tray) return;
    if (!snapshot || now() - snapshot.at > openIntervalMs) {
      let wait;
      await Promise.race([refresh(), new Promise((resolve) => { wait = timers.setTimeout(resolve, OPEN_WAIT_MS); })]);
      timers.clearTimeout(wait);
    }
    if (tray && menu) tray.popUpContextMenu(menu);
  }

  function start() {
    if (tray) return api;
    generation += 1;
    tray = new Tray(icon(false));
    tray.setToolTip(trayState(null).tooltip);
    if (platform !== 'linux') {
      tray.on('click', () => { openMenu(); });
      tray.on('right-click', () => { openMenu(); });
    }
    tray.on('mouse-enter', () => { refresh(); });
    render();
    schedule();
    refresh();
    return api;
  }

  function stop() {
    generation += 1;
    if (timer) timers.clearInterval(timer);
    timer = null;
    timerMs = 0;
    inFlight = null;
    menuOpen = false;
    menu = null;
    if (tray) {
      tray.destroy();
      tray = null;
    }
  }

  const api = Object.freeze({
    start,
    stop,
    refresh,
    openMenu,
    setEnabled(enabled) {
      if (enabled) start(); else stop();
    },
    isRunning: () => Boolean(tray),
    getSnapshot: () => snapshot,
  });
  return api;
}

module.exports = { createTrayController, ICON_DIR, IDLE_INTERVAL_MS, OPEN_INTERVAL_MS };
