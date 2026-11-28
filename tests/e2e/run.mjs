#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const output = path.join(here, 'artifacts');
const port = Number(process.env.GC_E2E_PORT || 18080);
const baseUrl = `http://127.0.0.1:${port}`;
const rom = path.join(repo, 'examples/nes/green.nes');
const emulator = path.join(repo, 'examples/nes/image/jsnes.min.js');
const require = createRequire(import.meta.url);

function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function fail(message) { throw new Error(message); }

// Use a real Playwright installation; NODE_PATH can point at a global install.
let chromium;
try { ({ chromium } = require('playwright')); }
catch { fail('Playwright is required (install it or set NODE_PATH to its module directory).'); }

const romBytes = await readFile(rom);
if (romBytes.length < 16 || romBytes.subarray(0, 4).toString('hex') !== '4e45531a') fail('Input probe is not a valid iNES cartridge.');
await mkdir(output, { recursive: true });
const saveDir = path.join(output, 'saves');
await mkdir(saveDir, { recursive: true });

const serverScript = path.join(repo, 'examples/nes/image/serve.py');
const serverRunner = `import os,sys; p=os.environ['GC_E2E_SERVE_SCRIPT']; s=open(p).read().replace('8080',str(os.environ['GC_E2E_PORT'])).replace('0.0.0.0','127.0.0.1').replace('/gamecomposer/saves',os.environ['GC_E2E_SAVE_DIR']); exec(compile(s,p,'exec'),{'__file__':p})`;
const server = spawn('python3', ['-c', serverRunner, rom], {
  cwd: repo,
  env: { ...process.env, GAMECOMPOSER_EMULATOR_SOURCE: emulator, GC_E2E_SERVE_SCRIPT: serverScript, GC_E2E_PORT: String(port), GC_E2E_SAVE_DIR: saveDir },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
server.stdout.on('data', chunk => { serverLog += chunk.toString(); });
server.stderr.on('data', chunk => { serverLog += chunk.toString(); });
let browser;
const startedAt = new Date().toISOString();
const evidence = { startedAt, target: 'NES / JSNES browser emulator', artifact: rom, artifactBytes: romBytes.length, artifactSha256: sha256(romBytes), sessions: [] };

try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) fail(`Emulator server exited early: ${serverLog}`);
    let response;
    try { response = await fetch(`${baseUrl}/rom`); } catch {}
    if (response?.ok) {
      const served = Buffer.from(await response.arrayBuffer());
      if (Buffer.compare(served, romBytes) === 0) { ready = true; break; }
      evidence.servedArtifactBytes = served.length;
      evidence.servedArtifactSha256 = sha256(served);
      fail(`Live emulator served different cartridge bytes (expected ${romBytes.length}/${sha256(romBytes)}, got ${served.length}/${sha256(served)}).`);
    }
    await delay(100);
  }
  if (!ready) fail('Live emulator endpoint did not serve the exact selected cartridge.');

  browser = await chromium.launch({ headless: true });
  evidence.browserVersion = browser.version();
  for (let index = 1; index <= Number(process.env.E2E_SESSIONS || 1); index++) {
    const context = await browser.newContext({ viewport: { width: 800, height: 700 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const session = { id: index, openedAt: new Date().toISOString() };
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    const statusEndpoint = await page.request.get(`${baseUrl}/status`);
    session.statusEndpoint = { path: '/status', httpStatus: statusEndpoint.status(), available: statusEndpoint.ok() };
    await statusEndpoint.dispose();
    await page.getByRole('button', { name: 'Play' }).click();
    await page.waitForFunction(() => document.querySelector('#screen canvas')?.width > 0, null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Playing'), null, { timeout: 10000 });
    session.lifecycle = [{ state: 'playing', observedAt: new Date().toISOString(), statusText: await page.locator('#status').textContent() }];

    // Exercise the player's real save/load control endpoints, not a mocked API.
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Saved');
    const saved = await page.request.get(`${baseUrl}/checkpoint`, { headers: { 'Cache-Control': 'no-cache' } });
    if (!saved.ok()) fail(`Checkpoint GET failed with HTTP ${saved.status()}.`);
    const checkpoint = await saved.json();
    if (!checkpoint || typeof checkpoint !== 'object') fail('Checkpoint GET did not return a serialized emulator state.');
    session.lifecycle.push({ state: 'saved', observedAt: new Date().toISOString(), endpoint: 'POST /checkpoint then GET /checkpoint', httpStatus: saved.status(), checkpointKeys: Object.keys(checkpoint).length });
    await page.getByRole('button', { name: 'Load save' }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Restored');
    session.lifecycle.push({ state: 'restored', observedAt: new Date().toISOString(), statusText: await page.locator('#status').textContent() });

    const canvas = page.locator('#screen canvas');
    const frame = () => canvas.evaluate(node => {
      const ctx = node.getContext('2d', { willReadFrequently: true });
      const { data } = ctx.getImageData(0, 0, node.width, node.height);
      // Reduce to a sparse RGB sample. This detects changes without counting browser chrome.
      const pixels = [];
      for (let y = 0; y < node.height; y += 8) for (let x = 0; x < node.width; x += 8) {
        const offset = (y * node.width + x) * 4;
        pixels.push(data[offset], data[offset + 1], data[offset + 2]);
      }
      return pixels;
    });
    const diff = (a, b) => a.reduce((total, value, i) => total + (value !== b[i]), 0);

    const before = await frame();
    await page.screenshot({ path: path.join(output, `session-${index}-before.png`) });
    await delay(700); // Intentional idle period: moving imagery here is autonomous animation.
    const idle = await frame();
    const autonomousChanges = diff(before, idle);

    await page.keyboard.down('x');
    const inputAt = new Date().toISOString();
    await delay(700); // A held A-button freezes the probe's changing palette.
    const after = await frame();
    await page.keyboard.up('x');
    await page.screenshot({ path: path.join(output, `session-${index}-after.png`) });
    const residualChanges = diff(idle, after);
    const responseRatio = autonomousChanges ? residualChanges / autonomousChanges : 1;
    session.input = { control: 'NES A (X key)', inputAt, delivery: 'Playwright keyboard keydown held 700ms then keyup' };
    session.autonomousPixelChanges = autonomousChanges;
    session.postInputPixelChanges = residualChanges;
    session.responseRatio = Number(responseRatio.toFixed(4));
    session.beforeSha256 = sha256(await readFile(path.join(output, `session-${index}-before.png`)));
    session.afterSha256 = sha256(await readFile(path.join(output, `session-${index}-after.png`)));
    session.outcome = autonomousChanges > 0 && residualChanges < autonomousChanges * 0.35 ? 'PASS: input halted autonomous palette animation' : 'FAIL: no input-correlated freeze';
    session.closedAt = new Date().toISOString();
    evidence.sessions.push(session);
    await context.close();
    if (pageErrors.length) fail(`Browser errors in session ${index}: ${pageErrors.join('; ')}`);
    if (!session.outcome.startsWith('PASS')) fail(`Session ${index}: ${session.outcome}; idle changes=${autonomousChanges}, post-input changes=${residualChanges}`);
  }
  evidence.status = 'PASS — browser controls and input-correlated emulator state change observed';
} catch (error) {
  evidence.status = 'FAIL';
  evidence.failure = error instanceof Error ? error.message : String(error);
  evidence.serverLog = serverLog;
  throw error;
} finally {
  evidence.finishedAt = new Date().toISOString();
  await writeFile(path.join(output, 'report.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await Promise.race([new Promise(resolve => server.once('exit', resolve)), delay(2000)]);
  if (server.exitCode === null) server.kill('SIGKILL');
}

console.log(`Live E2E ${evidence.status}. Evidence: ${path.relative(repo, path.join(output, 'report.json'))}`);
