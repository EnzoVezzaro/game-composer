// V4 capture steps for desktop/scripts/capture.cjs — read-only navigation of the
// fully rebuilt gaming-direction app (bezel, console rail, storefront registry).
// the real app. Every frame is asserted against the visible view's heading and
// the active rail item before it is written, so a stale route or a half-finished
// render cannot become evidence. Animations are suppressed in this harness
// only; app CSS is unchanged.
module.exports = {
  async run({ shot, js, wait }) {
    await js(`(() => {
      const style = document.createElement('style');
      style.id = 'capture-v4-static';
      style.textContent = '.view,.wizard-shell{animation:none!important}*{transition:none!important}';
      document.head.appendChild(style);
      return true;
    })()`);

    // The shell keeps its last DOM when hidden; read only what is on screen.
    const state = () => js(`(() => {
      const views = [...document.querySelectorAll('.view, .wizard-shell')]
        .filter(v => !v.hidden && getComputedStyle(v).display !== 'none');
      return {
        heading: views[0]?.querySelector('h1')?.innerText || '',
        text: views.map(v => v.innerText || '').join('\\n'),
        active: document.querySelector('.rail-button[aria-current="page"]')?.innerText.trim() || '',
      };
    })()`);
    const waitFor = async (label, predicate) => {
      let last;
      for (let i = 0; i < 60; i += 1) {
        last = await predicate();
        if (last === true || last === 1) return;
        await wait(150);
      }
      throw new Error(`timed out waiting for ${label}; last value ${JSON.stringify(last).slice(0, 300)}; state ${JSON.stringify(await state()).slice(0, 500)}`);
    };
    const confirm = async (label, heading, active, ...phrases) => waitFor(label, async () => {
      const view = await state();
      return view.heading.toLowerCase().includes(heading.toLowerCase())
        && view.active.toLowerCase().includes(active.toLowerCase())
        && phrases.every((phrase) => view.text.toLowerCase().includes(phrase.toLowerCase()));
    });
    const frame = async (name, heading, active, ...phrases) => {
      await confirm(name, heading, active, ...phrases);
      await wait(500);
      await shot(name, 1440, 900);
    };
    const route = async (selector, name, heading, active, ...phrases) => {
      await js(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
      await frame(name, heading, active, ...phrases);
    };

    await wait(3000);
    await route('#nav-project', 'v4-01-project', 'OPEN A PROJECT', 'Project', 'Templates');

    await js(`document.querySelector('[data-route="registry"]').click(); true`);
    await frame('v4-02-registry', 'REGISTRY', 'Registry', 'NES URL homebrew');
    await waitFor('registry cards', async () => js(`document.querySelectorAll('.registry-grid article').length > 0`));

    await js(`[...document.querySelectorAll('.registry-grid article button')].find(b => b.textContent === 'Preview').click(); true`);
    await frame('v4-03-preview', 'NES URL homebrew', 'Registry', 'services:');
    await waitFor('manifest field', async () => js(`!!document.querySelector('.manifest-preview')`));

    await route('[data-route="registry"]', 'v4-04-registry-again', 'REGISTRY', 'Registry', 'NES URL homebrew');
    await js(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Create from local ROM')).click(); true`);
    await frame('v4-05-wizard-source', 'CREATE A SANDBOX', 'Registry', 'Drop a ROM file here');

    await route('#nav-sandboxes', 'v4-06-sandboxes', 'SANDBOXES', 'Sandboxes', 'gc174-acceptance');
    await route('[data-route="settings"]', 'v4-07-settings', 'SETTINGS', 'Settings', 'Appearance');
    await route('[data-route="consoles"]', 'v4-08-consoles', 'MY CONSOLES', 'Consoles');
    await route('[data-route="games"]', 'v4-09-games', 'MY GAMES', 'Games');
    await route('[data-route="controllers"]', 'v4-10-controllers', 'MY CONTROLLERS', 'Controllers');

    // Both explicit grades own a whole palette; capture the same real view.
    await js(`document.documentElement.dataset.theme = 'dark'; document.querySelector('[data-route="registry"]').click(); true`);
    await frame('v4-11-registry-dark', 'REGISTRY', 'Registry', 'NES URL homebrew');
    await js(`document.documentElement.dataset.theme = 'light'; true`);
    await frame('v4-12-registry-light', 'REGISTRY', 'Registry', 'NES URL homebrew');
    await js(`delete document.documentElement.dataset.theme; true`);
  },
};
