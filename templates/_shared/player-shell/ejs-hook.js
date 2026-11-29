
    window.__GC_INPUT__ = function (buttonName, isPressed) {
      const indexes = {
        BUTTON_2: 0, BUTTON_4: 1, SELECT: 2, START: 3,
        DPAD_UP: 4, DPAD_DOWN: 5, DPAD_LEFT: 6, DPAD_RIGHT: 7,
        BUTTON_1: 8, BUTTON_3: 9, LEFT_TOP_SHOULDER: 10, RIGHT_TOP_SHOULDER: 11
      };
      const index = Object.prototype.hasOwnProperty.call(indexes, buttonName) ? indexes[buttonName] : undefined;
      const gm = window.EJS_emulator && window.EJS_emulator.gameManager;
      const ok = index !== undefined && gm && typeof gm.simulateInput === 'function';
      if (ok) gm.simulateInput(0, index, isPressed ? 1 : 0);
      window.__GC_INPUT_LOG__ = window.__GC_INPUT_LOG__ || [];
      window.__GC_INPUT_LOG__.push({ button: buttonName, index, pressed: !!isPressed, ok,
                                    t: Date.now(), iso: new Date().toISOString() });
      return ok;
    };
