const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ELECTRON = require(path.resolve('desktop/node_modules/electron'));
const port = 9876;
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-elmx-'));
const child = spawn(ELECTRON, ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${ud}`], {
  cwd: path.resolve('desktop'), env: { ...process.env, GAMECOMPOSER_DESKTOP_NO_BOOT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (d) => process.stdout.write(`[out] ${d}`));
child.stderr.on('data', (d) => process.stdout.write(`[err] ${d}`));
(async () => {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { console.log('CDP', await r.text()); break; } } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  try {
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    console.log('PAGES', JSON.stringify(pages.map((p) => ({ url: p.url, title: p.title })), null, 2));
  } catch (e) { console.log('no pages', String(e)); }
  child.kill('SIGTERM');
  fs.rmSync(ud, { recursive: true, force: true });
})();
