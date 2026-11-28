// Focused capture: library views with a forced compositor repaint before each frame.
module.exports = {
  async run({ shot, js, wait, win }) {
    const repaint = async () => {
      await win.setContentSize(1281, 801);
      await wait(300);
      await win.setContentSize(1280, 800);
      await wait(700);
    };
    await wait(3000);
    for (const [route, name] of [['consoles','08-consoles'], ['games','09-games'], ['controllers','10-controllers']]) {
      await js(`document.querySelector('[data-route="${route}"]').click(); true`);
      await wait(3000);
      await repaint();
      await shot(name, 1280, 800);
    }
  }
};
