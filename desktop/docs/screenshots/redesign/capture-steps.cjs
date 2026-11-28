// Steps for desktop/scripts/capture.cjs — read-only navigation of the real app.
// Captures all seven views plus both explicit themes. No lifecycle operation.
module.exports = {
  async run({ shot, js, wait }) {
    const settle = () => wait(3500);
    const route = async (selector, name) => {
      await js(`document.querySelector('${selector}').click(); true`);
      await settle();
      await shot(name, 1280, 800);
    };
    await wait(2500);
    // Project is a static view in index.html; show it before the module shell takes over.
    await route('#nav-project', '07-project');
    await route('[data-route="registry"]', '01-registry');
    await route('#nav-sandboxes', '02-sandboxes');
    await route('[data-route="registry"]', '01-registry-again');
    await js(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Create from local ROM'))?.click(); true`);
    await settle();
    await shot('03-wizard-source', 1280, 800);
    await route('[data-route="settings"]', '04-settings');
    await route('[data-route="consoles"]', '08-consoles');
    await route('[data-route="games"]', '09-games');
    await route('[data-route="controllers"]', '10-controllers');
    // Explicit theme checks: both grades own the whole palette.
    await js(`document.documentElement.dataset.theme = 'dark'; document.querySelector('[data-route="registry"]').click(); true`);
    await settle();
    await shot('05-registry-dark', 1280, 800);
    await js(`document.documentElement.dataset.theme = 'light'; true`);
    await settle();
    await shot('06-registry-light', 1280, 800);
    await js(`delete document.documentElement.dataset.theme; true`);
  }
};
