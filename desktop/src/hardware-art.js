// Hardware art catalog (item 191): one pixel drawing per console platform and
// per controller type, used as the cover band on Library console/controller
// cards. Pure functions, no network, no files. The drawings are original
// pixel sketches of each hardware family (not copied product imagery).
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCHardwareArt = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const W = 64;
  const H = 32;
  const BG = { sky: '#eef6d6', floor: '#dfeab8', line: '#c9dc8f' };

  function canvas() {
    const rects = [];
    const r = (x, y, w, h, fill) => { rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`); };
    r(0, 0, W, H, BG.sky);
    r(0, 25, W, 7, BG.floor);
    r(0, 25, W, 1, BG.line);
    return { r, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>` };
  }
  const shadow = (r, x, w) => r(x + 1, 26, w - 2, 1, '#bccd86');

  // Portable systems (Game Boy family, Neo Geo Pocket, WonderSwan): one
  // upright handheld with a screen, d-pad and two face buttons.
  function handheld(r) {
    shadow(r, 23, 18);
    r(23, 4, 18, 22, '#c9c6d2'); // shell
    r(23, 4, 18, 1, '#dedbe6');
    r(25, 6, 14, 10, '#4b4562'); // bezel
    r(27, 7, 10, 8, '#9bbc4f'); // screen
    r(26, 19, 1, 4, '#2c2b30'); r(25, 20, 3, 2, '#2c2b30'); // d-pad
    r(35, 21, 2, 2, '#b0306a'); r(38, 19, 2, 2, '#b0306a'); // B A
    r(30, 24, 2, 1, '#8c88a0'); r(33, 24, 2, 1, '#8c88a0'); // select / start
  }
  const HANDHELD = new Set(['gb', 'gbc', 'gba', 'ngp', 'ws', 'gg', 'lynx']);

  const CONSOLES = {
    nes(r) {
      shadow(r, 16, 32);
      r(16, 10, 32, 6, '#d4d2cc'); // lid
      r(19, 11, 20, 3, '#a9a7a0'); // cartridge door
      r(16, 16, 32, 2, '#2c2b30'); // black band
      r(16, 18, 32, 8, '#b9b6ae'); // front
      r(16, 18, 32, 1, '#cfccc4');
      r(19, 20, 3, 2, '#e0302b'); // power LED
      r(24, 20, 5, 2, '#7f7c76'); // power / reset
      r(36, 21, 3, 3, '#6d6a64'); // port 1
      r(41, 21, 3, 3, '#6d6a64'); // port 2
    },
    snes(r) {
      shadow(r, 15, 34);
      r(17, 11, 30, 2, '#d9d7e0');
      r(15, 13, 34, 13, '#cfccd8'); // body
      r(22, 11, 20, 4, '#9b97ab'); // cartridge slot
      r(24, 12, 16, 1, '#4b4562');
      r(18, 16, 4, 3, '#6a5acd'); // power slider
      r(42, 16, 4, 3, '#6a5acd'); // reset slider
      r(28, 18, 8, 2, '#b4b0c4'); // eject
      r(18, 22, 4, 2, '#8c88a0'); // port 1
      r(24, 22, 4, 2, '#8c88a0'); // port 2
      r(43, 22, 1, 1, '#e0302b');
    },
    n64(r) {
      shadow(r, 14, 36);
      r(18, 10, 28, 3, '#4a4a52'); // top ridge
      r(14, 13, 36, 13, '#3a3a42'); // body
      r(26, 10, 12, 5, '#26262c'); // cartridge slot
      r(27, 11, 10, 1, '#55555f');
      r(17, 15, 4, 2, '#7a7a86'); // power
      r(43, 15, 4, 2, '#7a7a86'); // reset
      r(29, 17, 1, 1, '#e0302b'); r(31, 17, 1, 1, '#3ea34a'); r(33, 17, 1, 1, '#3d6fd1'); r(35, 17, 1, 1, '#f2c14e');
      for (let i = 0; i < 4; i += 1) r(19 + i * 7, 22, 4, 2, '#22222a'); // four ports
    },
    generic(r) {
      shadow(r, 18, 28);
      r(18, 12, 28, 14, '#4b4562');
      r(18, 12, 28, 2, '#625b7d');
      r(22, 16, 8, 5, '#79c4ea');
      r(34, 17, 2, 2, '#b8f03a');
      r(38, 17, 2, 2, '#e0583f');
    },
  };

  const CONSOLE_DRAWINGS = { ...CONSOLES, handheld };

  const CONTROLLERS = {
    // Modern dual-stick pad (Xbox / PlayStation style, any generic gamepad).
    gamepad(r) {
      shadow(r, 14, 36);
      r(18, 11, 28, 9, '#3a3a42'); // body
      r(14, 13, 8, 11, '#3a3a42'); r(42, 13, 8, 11, '#3a3a42'); // grips
      r(19, 14, 1, 4, '#d9d7e0'); r(18, 15, 3, 2, '#d9d7e0'); // d-pad
      r(25, 17, 3, 3, '#6d6a78'); r(36, 17, 3, 3, '#6d6a78'); // sticks
      r(30, 13, 1, 1, '#b8f03a'); r(33, 13, 1, 1, '#b8f03a'); // view / menu
      r(43, 13, 2, 2, '#f2c14e'); r(41, 15, 2, 2, '#3d6fd1'); r(45, 15, 2, 2, '#e0302b'); r(43, 17, 2, 2, '#3ea34a');
    },
    // On-screen pad on a phone (paired by QR).
    phone(r) {
      shadow(r, 20, 24);
      r(20, 9, 24, 17, '#26262c'); // phone body, landscape
      r(22, 11, 20, 13, '#eef6d6'); // screen
      r(24, 15, 1, 5, '#4b4562'); r(22, 16, 5, 3, '#4b4562'); // d-pad
      r(37, 15, 3, 3, '#b8f03a'); r(33, 18, 3, 3, '#b8f03a'); // A B
      r(30, 22, 4, 1, '#8c88a0');
    },
    'handheld-pad': handheld,
    'nes-pad'(r) {
      shadow(r, 14, 36);
      r(14, 11, 36, 15, '#cfccc4'); // shell
      r(16, 13, 32, 11, '#2c2b30'); // face
      r(20, 16, 2, 6, '#111114'); r(18, 18, 6, 2, '#111114'); // d-pad
      r(28, 19, 3, 1, '#8c8a86'); r(32, 19, 3, 1, '#8c8a86'); // select / start
      r(38, 18, 3, 3, '#d32f2f'); r(43, 18, 3, 3, '#d32f2f'); // B A
    },
    'snes-pad'(r) {
      shadow(r, 12, 40);
      r(16, 12, 32, 13, '#d4d2dc'); // body
      r(12, 14, 6, 9, '#d4d2dc'); r(46, 14, 6, 9, '#d4d2dc'); // rounded ends
      r(14, 13, 4, 1, '#d4d2dc'); r(46, 13, 4, 1, '#d4d2dc'); r(14, 23, 4, 1, '#d4d2dc'); r(46, 23, 4, 1, '#d4d2dc');
      r(17, 16, 2, 6, '#3a3a42'); r(15, 18, 6, 2, '#3a3a42'); // d-pad
      r(28, 18, 3, 1, '#8c88a0'); r(33, 18, 3, 1, '#8c88a0');
      r(44, 14, 3, 2, '#3d6fd1'); // X
      r(41, 17, 3, 2, '#3ea34a'); // Y
      r(47, 17, 3, 2, '#e0302b'); // A
      r(44, 20, 3, 2, '#f2c14e'); // B
    },
    'n64-pad'(r) {
      shadow(r, 12, 40);
      r(12, 11, 40, 7, '#8f8f99'); // top bar
      r(12, 18, 7, 8, '#8f8f99'); // left prong
      r(29, 18, 6, 8, '#8f8f99'); // middle prong
      r(45, 18, 7, 8, '#8f8f99'); // right prong
      r(15, 13, 1, 4, '#3a3a42'); r(14, 14, 3, 2, '#3a3a42'); // d-pad
      r(31, 14, 2, 2, '#55555f'); r(30, 16, 4, 1, '#55555f'); // stick
      r(26, 13, 2, 1, '#e0302b'); // start
      r(42, 15, 2, 2, '#3d6fd1'); r(40, 13, 2, 2, '#3ea34a'); // A B
      r(47, 12, 1, 1, '#f2c14e'); r(46, 13, 1, 1, '#f2c14e'); r(48, 13, 1, 1, '#f2c14e'); r(47, 14, 1, 1, '#f2c14e'); // C buttons
    },
    keyboard(r) {
      shadow(r, 10, 44);
      r(10, 14, 44, 12, '#3a3a42');
      r(10, 14, 44, 1, '#55555f');
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 10; col += 1) r(12 + col * 4 + (row % 2), 16 + row * 3, 3, 2, '#d9d7e0');
      }
      r(30, 16, 3, 2, '#b8f03a'); r(34, 19, 3, 2, '#b8f03a'); // highlighted keys
    },
  };

  function consoleKey(item) {
    const platform = String(item?.platform || '').toLowerCase();
    if (HANDHELD.has(platform)) return 'handheld';
    return Object.prototype.hasOwnProperty.call(CONSOLES, platform) && platform !== 'generic' ? platform : 'generic';
  }

  function controllerKey(item) {
    const text = `${item?.baseId || ''} ${item?.id || ''} ${item?.name || ''}`.toLowerCase();
    if (/keyboard/.test(text) && !/pad/.test(String(item?.baseId || item?.id || '').toLowerCase())) return 'keyboard';
    for (const key of ['n64-pad', 'snes-pad', 'nes-pad']) if (text.includes(key)) return key;
    if (/phone|virtual/.test(text) || item?.virtual) return 'phone';
    if (/xbox|playstation|gamepad|dualshock/.test(text)) return 'gamepad';
    const platform = String(item?.platform || Object.keys(item?.defaultMapping || {})[0] || '').toLowerCase();
    if (CONTROLLERS[`${platform}-pad`]) return `${platform}-pad`;
    if (HANDHELD.has(platform) || /(^|\s)(gb|gbc|gba|ngp|ws|lynx)-pad/.test(text)) return 'handheld-pad';
    if (!platform || platform === 'nes') return 'nes-pad';
    return 'gamepad';
  }

  function consoleSvg(item) { const c = canvas(); CONSOLE_DRAWINGS[consoleKey(item)](c.r); return c.svg(); }
  function controllerSvg(item) { const c = canvas(); CONTROLLERS[controllerKey(item)](c.r); return c.svg(); }

  return Object.freeze({
    CONSOLE_KEYS: Object.freeze(Object.keys(CONSOLE_DRAWINGS)),
    CONTROLLER_KEYS: Object.freeze(Object.keys(CONTROLLERS)),
    consoleKey, controllerKey, consoleSvg, controllerSvg,
  });
});
