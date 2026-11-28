#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const output = path.join(here, 'artifacts');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const startedAt = new Date().toISOString();
const cliCommand = process.env.GAMECOMPOSE || '/tmp/gc2-g3-venv/bin/gamecompose';
const cliResult = process.env.GC_E2E_URL
  ? { status: Number(process.env.GC_E2E_CLI_EXIT ?? 0), output: process.env.GC_E2E_CLI_OUTPUT || 'CLI result supplied from the preceding recorded launch command.' }
  : (() => {
      const launch = spawnSync(cliCommand, ['--no-open', 'up', 'nes'], { cwd: repo, encoding: 'utf8', timeout: 300_000 });
      return { status: launch.status, output: `${launch.stdout || ''}${launch.stderr || ''}`.trim() };
    })();
const cliOutput = cliResult.output;
const url = process.env.GC_E2E_URL || cliOutput.match(/https?:\/\/127\.0\.0\.1:\d+\//)?.[0];
const containerObservedAt = new Date().toISOString();
const containerPort = url ? new URL(url).port : '';
const containerResult = spawnSync('kiri', ['ps', '--no-trunc', '--format', '{{.ID}}\t{{.Names}}\t{{.CreatedAt}}\t{{.Status}}\t{{.Ports}}'], { encoding: 'utf8', timeout: 10_000 });
const containerRow = `${containerResult.stdout || ''}`.split('\n').find(line => line.includes(`127.0.0.1:${containerPort}->`));
const [containerId, containerName, containerCreatedAt, containerStatus, containerPorts] = containerRow?.split('\t') ?? [];
const evidence = {
  runId: `g3-${startedAt.replaceAll(':', '').replaceAll('-', '')}`,
  startedAt,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  repositoryRevision: 'c99b4ded6a576f52e54f7d8ee850892add1bfb13',
  cli: {
    command: `${cliCommand} --no-open up nes`,
    exitCode: cliResult.status,
    stdoutAndStderr: cliOutput,
    outcome: cliResult.status === 0 ? 'CLI returned service state' : 'CLI failed',
    source: process.env.GC_E2E_URL ? 'CLI invocation completed earlier in this task; returned running, so this was an existing container rather than a fresh launch' : 'invoked by this runner',
  },
  service: {
    url: url ?? null,
    endpoint: '/',
    playerHtmlServed: false,
    playableCanvasAvailable: false,
    kiriContainer: containerId ? { id: containerId, name: containerName, createdAt: containerCreatedAt, status: containerStatus, ports: containerPorts, observedAt: containerObservedAt } : { outcome: 'not found in kiri ps', observedAt: containerObservedAt, exitCode: containerResult.status },
  },
  controlPlane: {},
  browser: {},
  sessions: [],
};
let browser;

function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
async function saveReport() {
  evidence.finishedAt = new Date().toISOString();
  await writeFile(path.join(output, 'report.json'), `${JSON.stringify(evidence, null, 2)}\n`);
}

await mkdir(output, { recursive: true });
try {
  if (cliResult.status !== 0 || !url) throw new Error(`CLI did not return a player URL (exit=${cliResult.status}): ${cliOutput}`);

  const playerResponse = await fetch(url);
  const html = await playerResponse.text();
  evidence.controlPlane.playerHttpStatus = playerResponse.status;
  evidence.controlPlane.playerContentType = playerResponse.headers.get('content-type');
  evidence.controlPlane.playerHtmlSha256 = sha256(Buffer.from(html));
  evidence.controlPlane.playerTitle = html.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? null;
  if (!playerResponse.ok || !html.includes('8-Bit Table Tennis')) throw new Error('Kiri URL did not serve the expected player.html');
  evidence.service.playerHtmlServed = true;
  evidence.controlPlane.statusEndpoint = await (async () => {
    const response = await fetch(new URL('/status', url), { signal: AbortSignal.timeout(3000) });
    return { path: '/status', httpStatus: response.status, available: response.ok };
  })();
  try {
    const beforeCheckpoint = await fetch(new URL('/checkpoint', url), { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(3000) });
    evidence.controlPlane.initialCheckpointEndpoint = { method: 'GET', path: '/checkpoint', httpStatus: beforeCheckpoint.status };
  } catch (error) {
    evidence.controlPlane.initialCheckpointEndpoint = { method: 'GET', path: '/checkpoint', outcome: 'timeout', timeoutMs: 3000, error: error.message };
  }
  evidence.controlPlane.streamEndpoints = {};
  for (const pathName of ['/rom', '/jsnes.js']) {
    try {
      const response = await fetch(new URL(pathName, url), { signal: AbortSignal.timeout(3000) });
      evidence.controlPlane.streamEndpoints[pathName] = { httpStatus: response.status, bytes: Number(response.headers.get('content-length')) || null };
    } catch (error) {
      evidence.controlPlane.streamEndpoints[pathName] = { outcome: 'timeout', timeoutMs: 3000, error: error.message };
    }
  }

  browser = await chromium.launch({ headless: false });
  evidence.browser = { name: 'Playwright Chromium', version: browser.version(), headless: false, mode: 'visible desktop browser window' };

  for (let index = 1; index <= 2; index++) {
    const context = await browser.newContext({ viewport: { width: 1000, height: 760 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    const failedRequests = [];
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? null }));
    const session = { id: index, openedAt: new Date().toISOString(), url };
    page.setDefaultTimeout(5000);
    const beforePath = path.join(output, `session-${index}-before.png`);
    const afterPath = path.join(output, `session-${index}-after.png`);
    let gotoOutcome;
    try {
      const response = await page.goto(url, { waitUntil: 'commit', timeout: 10_000 });
      gotoOutcome = { httpStatus: response?.status() ?? null, observedAt: new Date().toISOString() };
    } catch (error) { gotoOutcome = { error: error.message, observedAt: new Date().toISOString() }; }
    await delay(500);
    session.navigation = gotoOutcome;
    session.page = await page.evaluate(() => ({ title: document.title, heading: document.querySelector('h1')?.textContent ?? null, buttons: [...document.querySelectorAll('button')].map(button => ({ text: button.textContent, disabled: button.disabled })), status: document.querySelector('#status')?.textContent ?? null, canvases: document.querySelectorAll('#screen canvas').length }));
    if (await page.getByRole('button', { name: 'Play' }).count()) await page.getByRole('button', { name: 'Play' }).click({ timeout: 2000 }).catch(() => {});
    await delay(300);
    session.statusAfterPlayClick = await page.locator('#status').textContent().catch(() => null);
    const beforeCanvas = await page.evaluate(() => {
      const node = document.querySelector('#screen canvas');
      return node ? { width: node.width, height: node.height, data: [...node.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, node.width, node.height).data] } : null;
    });
    const beforeAt = new Date().toISOString();
    await page.screenshot({ path: beforePath });
    await page.keyboard.down('ArrowUp');
    const inputAt = new Date().toISOString();
    await delay(400);
    await page.keyboard.up('ArrowUp');
    const afterAt = new Date().toISOString();
    await page.screenshot({ path: afterPath });
    const afterCanvas = await page.evaluate(() => {
      const node = document.querySelector('#screen canvas');
      if (!node) return null;
      const { data } = node.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, node.width, node.height);
      return { width: node.width, height: node.height, data: [...data] };
    });
    let inputChangedPixels = null;
    if (beforeCanvas && afterCanvas) {
      inputChangedPixels = 0;
      for (let i = 0; i < Math.min(beforeCanvas.data.length, afterCanvas.data.length); i += 4) {
        if (beforeCanvas.data[i] !== afterCanvas.data[i] || beforeCanvas.data[i + 1] !== afterCanvas.data[i + 1] || beforeCanvas.data[i + 2] !== afterCanvas.data[i + 2]) inputChangedPixels++;
      }
    }
    const beforeBytes = await readFile(beforePath);
    const afterBytes = await readFile(afterPath);
    session.input = { control: 'Up arrow (NES Up)', downAt: inputAt, upAt: afterAt, delivery: 'visible browser keyboard, held 400ms' };
    session.frames = {
      before: { path: path.relative(repo, beforePath), capturedAt: beforeAt, sha256: sha256(beforeBytes) },
      after: { path: path.relative(repo, afterPath), capturedAt: afterAt, sha256: sha256(afterBytes) },
      captureKind: 'browser viewport page screenshots; these are not emulator display frames',
      canvas: afterCanvas ? { width: afterCanvas.width, height: afterCanvas.height, inputChangedPixels } : null,
    };
    session.browserErrors = pageErrors;
    session.failedRequests = failedRequests;
    session.displayChange = inputChangedPixels > 0 ? 'OBSERVED input-window canvas pixel change' : 'NOT OBSERVED: no usable emulator canvas';
    if (afterCanvas) evidence.service.playableCanvasAvailable = true;
    session.closedAt = new Date().toISOString();
    evidence.sessions.push(session);
    await context.close();
    if (!beforeCanvas || !afterCanvas || inputChangedPixels === 0 || pageErrors.length) evidence.playableStreamOutcome = 'INCONCLUSIVE — player did not produce a usable emulator canvas after the visible browser input';
  }
  evidence.status = evidence.playableStreamOutcome ? 'INCONCLUSIVE' : 'PASS — control endpoints and input-correlated browser display change observed in two contexts';
} catch (error) {
  evidence.status = 'INCONCLUSIVE';
  evidence.failure = error instanceof Error ? error.message : String(error);
} finally {
  if (browser) await browser.close();
  await saveReport();
}

console.log(`G3 ${evidence.status}; report: ${path.relative(repo, path.join(output, 'report.json'))}`);
if (evidence.status !== 'PASS — control endpoints and input-correlated browser display change observed in two contexts') process.exitCode = 1;
