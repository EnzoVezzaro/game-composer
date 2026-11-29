// Landing fix pass: Worlds with the `test` sandbox selected and its row menu open.
// gc174-acceptance still runs a player image built before item 194, so its live
// preview shows the old player page; the landing selects the other sandbox instead.
// Read-only: qa-launch.cjs blocks up/stop/down.
const fs = require('node:fs');
const path = require('node:path');
module.exports = {
  async run({ shot, js, wait }) {
    for (let i = 0; i < 80; i += 1) {
      const ok = await js(`(() => { const c = [...document.querySelectorAll('.status-chip')].map(e => e.dataset.state); return c.length === 3 && c[0] !== 'checking' && c[1] !== 'checking'; })()`);
      if (ok) break; await wait(150);
    }
    await wait(1500);
    await js(`(() => { window.GCStudio.navigate('sandboxes'); return true; })()`);
    await wait(1500);
    const keys = await js(`[...document.querySelectorAll('#sandbox-rows [data-focus-key$="|select"]')].map(e => e.dataset.focusKey)`);
    console.log('select keys', JSON.stringify(keys));
    const picked = await js(`(() => { const b = [...document.querySelectorAll('#sandbox-rows [data-focus-key$="|select"]')].find(e => /test/.test(e.dataset.focusKey)); if (!b) return false; b.click(); return b.dataset.focusKey; })()`);
    console.log('picked', picked);
    await wait(1500);
    const opened = await js(`(() => {
      document.querySelector('.workspace').scrollTop = 140;
      const menus = [...document.querySelectorAll('#sandbox-rows .menu')].filter(m => m.textContent.includes('Phone controller'));
      const menu = menus.find(m => /test/.test(m.closest('[data-focus-key]')?.dataset.focusKey || '')) || menus[menus.length - 1];
      if (!menu) return false;
      menu.closest('.kebab').querySelector('button').click();
      return true;
    })()`);
    console.log('menu opened', opened, 'detail', await js(`document.querySelector('.detail-title, #detail-title')?.textContent || ''`));
    fs.mkdirSync(path.join(__dirname, 'app', 'light-1280'), { recursive: true });
    await shot('light-1280/02c-worlds-test-selected', 1278, 832);
    await wait(300);
    await shot('light-1280/02c-worlds-test-selected', 1280, 832);
  },
};
