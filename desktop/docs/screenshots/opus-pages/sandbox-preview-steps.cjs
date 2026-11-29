const fs = require('node:fs'); const path = require('node:path');
module.exports = { async run({ shot, js, wait }) {
  await wait(4000);
  const rows = await js(`(() => { const s = window.GCStudio.snapshot(); return (s.instances || []).map(i => ({ service: i.service, status: i.status, url: i.url, configPath: i.configPath })); })()`);
  console.log('PV rows', JSON.stringify(rows).slice(0, 600));
  let thumbs = 0;
  for (let i = 0; i < 90; i += 1) {
    thumbs = await js(`document.querySelectorAll('img.is-preview').length`);
    if (thumbs > 0 && i > 60) break;
    await wait(1000);
  }
  const dir = path.join(process.env.GC_QA_USER_DATA, 'sandbox-previews');
  console.log('PV files', JSON.stringify(fs.existsSync(dir) ? fs.readdirSync(dir) : []), 'preview imgs in DOM', thumbs);
  console.log('PV nav', await js(`(() => { try { window.GCStudio.navigate('project'); } catch (e) { return 'nav ' + e.message; } const t = document.getElementById('tour'); if (t) t.hidden = true; const w = document.querySelector('.workspace'); if (w) w.scrollTop = 99999; return 'ok'; })()`));
  await wait(1500);
  await shot('studio-active', 1278, 832); await wait(300); await shot('studio-active', 1280, 832);
  await js(`(() => { try { window.GCStudio.navigate('sandboxes'); return 'ok'; } catch (e) { return e.message; } })()`); await wait(1500);
  await js(`(() => { const b = document.querySelector('.svc .row-select'); if (b) b.click(); document.querySelector('.workspace').scrollTop = 420; return Boolean(b); })()`);
  await wait(1500);
  console.log('PV detail preview', await js(`Boolean(document.querySelector('.detail-preview'))`));
  await shot('worlds-detail', 1278, 832); await wait(300); await shot('worlds-detail', 1280, 832);
}};
