// Main-process glue for the remote phone pad: tracks native player windows,
// turns phone presses into the player's own adapter.press() calls, and owns
// the pad:* IPC channels. Kept out of main.cjs so it can be tested with fakes.
'use strict';

const { createRemotePad } = require('./remote-pad.cjs');
const { resolveControllerModule } = require('./bundle-paths.cjs');
const { injectionScript } = require(resolveControllerModule('pad-input.cjs'));

// Runs in the player page after load: the overlay's existing Phone controller
// button (hidden by default on most engines) now opens Kitty's dialog. The
// capture listener stops older handlers such as the LAN-only vc-player.js.
// Pages without the button (jsnes and EmulatorJS builds) get one next to the
// overlay's other controls, the same way vc-player.js adds it on the stream page.
const BIND_OVERLAY_BUTTON = `(function(){if(!window.kittyPlayerHost)return 0;var n=0;`
  + `if(!document.getElementById('phone-controller')){var a=document.getElementById('help')||document.getElementById('start');`
  + `if(a&&a.parentNode){var c=document.createElement('button');c.id='phone-controller';c.type='button';`
  + `c.textContent=(window.KittyPlayerShell&&window.KittyPlayerShell.t)?window.KittyPlayerShell.t('phone'):'Phone controller';`
  + `a.parentNode.insertBefore(c,a.nextSibling);}}`
  + `document.querySelectorAll('#phone-controller').forEach(function(b){b.hidden=false;b.title='Play from your phone';`
  + `if(b.dataset.kittyPad)return;b.dataset.kittyPad='1';n++;b.addEventListener('click',function(e){`
  + `e.preventDefault();e.stopImmediatePropagation();window.kittyPlayerHost.openPhoneController();},true);});return n;})()`;

function sameGame(a, b) {
  try { return new URL(a).origin === new URL(b).origin; } catch { return false; }
}

function registerPhonePad({
  ipcMain,
  openPlayerWindow,
  isLoopbackUrl,
  normalizePlatform = (value) => value,
  requestPhonePad = () => {},
  remotePad = null,
  userDataPath = null,
  log = () => {},
}) {
  const pad = remotePad || createRemotePad({ userDataPath: userDataPath || undefined, log });
  const players = new Map(); // BrowserWindow -> { url, platform }
  const injections = [];

  function findPlayer(url) {
    for (const [win, info] of players) if (!win.isDestroyed?.() && sameGame(info.url, url)) return win;
    return null;
  }

  async function openTrackedPlayer(url, options = {}) {
    if (typeof openPlayerWindow !== 'function') return null;
    const win = await openPlayerWindow(url, options);
    if (!win || typeof win.once !== 'function') return win;
    players.set(win, { url: String(url), platform: options.platform || null });
    const bind = () => win.webContents?.executeJavaScript?.(BIND_OVERLAY_BUTTON).catch(() => 0);
    bind();
    win.webContents?.on?.('did-finish-load', bind);
    win.once('closed', () => {
      players.delete(win);
      // Game exit: the window this phone was driving is gone.
      if (pad.active && sameGame(pad.playerUrl, url) && !findPlayer(url)) pad.stop('game-exit');
    });
    return win;
  }

  function sinkFor(url) {
    return (button, down, event) => {
      const win = findPlayer(url);
      if (!win) return;
      const script = injectionScript(button, down);
      const sentAt = Date.now();
      win.webContents.executeJavaScript(script, true).then((result) => {
        injections.push({ b: button, down, result, rxAt: event?.at ?? null, injectedAt: Date.now(), sentAt });
        if (injections.length > 200) injections.shift();
      }, (error) => log(`inject failed: ${error.message}`));
    };
  }

  ipcMain.handle('pad:capabilities', () => pad.capabilities());

  ipcMain.handle('pad:start', async (event, request) => {
    const url = request?.url;
    if (!isLoopbackUrl(url)) throw new Error('Only a running Kitty game can be shared with a phone.');
    const platform = normalizePlatform(request?.platform);
    // The phone drives the native player window; open it if it is not open.
    if (!findPlayer(url)) await openTrackedPlayer(String(url), { platform });
    const sender = event?.sender;
    const onStatus = (status) => { if (sender && !sender.isDestroyed?.()) sender.send('pad:status', status); };
    return pad.start({ playerUrl: String(url), platform, mode: request?.mode || undefined, sink: sinkFor(String(url)), onStatus });
  });
  ipcMain.handle('pad:stop', () => pad.stop('closed'));
  ipcMain.handle('pad:disconnect', () => pad.disconnect());

  // The overlay button inside a player window: show Kitty's dialog for that
  // game. It does not start anything; the user confirms in the Kitty window.
  ipcMain.on?.('player:phone', (event) => {
    for (const [win, info] of players) {
      if (win.webContents === event.sender) { requestPhonePad({ url: info.url, platform: info.platform }); return; }
    }
  });

  return {
    openTrackedPlayer,
    stop: (reason = 'app-quit') => pad.stop(reason),
    pad,
    get injections() { return injections.slice(); },
    get players() { return [...players.values()]; },
  };
}

module.exports = { registerPhonePad, sameGame, BIND_OVERLAY_BUTTON };
