// Narrow-window check for desktop/scripts/capture.cjs (final pass, 2026-11-28).
// 900px (rail + stacked hero) and 680px (bottom bar) for Studio, Worlds,
// Discover, Library games and Settings. Each frame logs the page and workspace
// horizontal overflow (must be 0). Lifecycle up/stop/down stay blocked by qa-launch.cjs.
//
//   npx electron scripts/capture.cjs docs/screenshots/redesign/v6-narrow docs/screenshots/redesign/capture-v6-narrow-steps.cjs
module.exports = {
  async run({ shot, js, wait }) {
    await js(`(() => { const s = document.createElement('style'); s.textContent = '*{transition:none!important;animation:none!important}'; document.head.appendChild(s); return true; })()`);
    for (let i = 0; i < 80; i += 1) {
      const ready = await js(`[...document.querySelectorAll('.status-chip')].map(e => e.dataset.state).filter(s => s && s !== 'checking').length >= 2`);
      if (ready) break;
      await wait(150);
    }
    await wait(1500);
    const go = (route) => js(`(() => { window.GCStudio.navigate(${JSON.stringify(route)}); document.querySelector('.workspace').scrollTop = 0; return true; })()`);
    for (const [width, height] of [[900, 760], [680, 820]]) {
      for (const route of ['project', 'sandboxes', 'registry', 'games', 'settings/appearance']) {
        await go(route);
        await wait(700);
        const name = `${width}-${route.replace('/', '-')}`;
        await shot(name, width - 2, height);
        await wait(300);
        await shot(name, width, height);
        const overflow = await js(`(() => { const ws = document.querySelector('.workspace'); return { page: document.documentElement.scrollWidth - innerWidth, workspace: ws.scrollWidth - ws.clientWidth }; })()`);
        if (overflow.page > 0 || overflow.workspace > 0) throw new Error(`${name} overflows horizontally: ${JSON.stringify(overflow)}`);
        console.log('no-overflow', name);
      }
    }
  },
};
