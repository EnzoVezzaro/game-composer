// Save / restore round trip for the nes-sandbox gate. Save is pressed in the
// page of container A; the host checkpoint file must change; Load is pressed in
// a fresh page of container B (new id) without pressing NES Start, and the first
// container-stamped frame after "loaded" must match the pre-save frame.
const fs = require('node:fs');
const path = require('node:path');
const { rgbaDiff, encodePng } = require('./png.cjs');

const W = 256;
const H = 240;

function hostSaveStat(file) {
  try {
    const st = fs.statSync(file);
    return { exists: true, size: st.size, mtimeMs: st.mtimeMs, mtime: st.mtime.toISOString() };
  } catch (error) {
    return { exists: false, error: error.code || String(error) };
  }
}

const decode = (frame) => (frame ? new Uint8Array(Buffer.from(frame.b64, 'base64')) : null);

function writeFrame(dir, name, frame, record) {
  if (!frame) return null;
  const file = path.join(dir, `${name}.png`);
  fs.writeFileSync(file, encodePng(W, H, decode(frame)));
  const entry = { name, file, containerFrame: frame.frame, receivedAt: new Date(frame.at).toISOString() };
  record.streamFrames.push(entry);
  return entry;
}

async function waitText(page, pattern, sinceAt, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = await page.evaluate(([src, since]) => {
      const re = new RegExp(src);
      return window.__gcProbe.text.find((t) => t.at >= since && re.test(t.data)) || null;
    }, [pattern.source, sinceAt]);
    if (hit) return hit;
    await page.waitForTimeout(100);
  }
  return null;
}

// Container A: press Save in the page, then prove the host file changed.
async function pressSave(page, saveFile, dir, record) {
  const before = hostSaveStat(saveFile);
  const preSave = await page.evaluate(() => window.__gcProbe.latest());
  const clickAt = Date.now();
  await page.locator('#save').click();
  const saved = await waitText(page, /"t":"saved"/, clickAt, 10_000);
  const error = saved ? null : await waitText(page, /"t":"error"/, clickAt, 100);
  await page.waitForTimeout(300);
  const after = hostSaveStat(saveFile);
  writeFrame(dir, '40-pre-save', preSave, record);
  const changed = after.exists && (!before.exists || after.mtimeMs !== before.mtimeMs || after.size !== before.size);
  return {
    hostFile: saveFile, before, after, clickedAt: new Date(clickAt).toISOString(), savedMessage: saved, errorMessage: error,
    preSaveFrame: preSave ? preSave.frame : null, preSave, changed,
  };
}

// Container B: Play (socket connect only), Load, compare with the pre-save frame.
async function loadAndVerify(page, save, dir, threshold, record) {
  const preLoad = await page.evaluate(() => window.__gcProbe.latest());
  const clickAt = Date.now();
  await page.locator('#load').click();
  const loaded = await waitText(page, /"t":"loaded"/, clickAt, 10_000);
  const error = loaded ? null : await waitText(page, /"t":"error"/, clickAt, 100);
  await page.waitForTimeout(400);
  const restored = loaded ? await page.evaluate((at) => window.__gcProbe.firstAfter(at), loaded.at) : null;
  const canvasNow = await page.evaluate(() => ({ match: window.__gcProbe.canvasMatch(), b64: window.__gcProbe.toB64(window.__gcProbe.canvasBytes()) }));
  const startSent = await page.evaluate(() => window.__gcProbe.sent.filter((s) => /START/.test(s.data)));
  writeFrame(dir, '50-pre-load', preLoad, record);
  writeFrame(dir, '51-restored-first-frame', restored, record);
  fs.writeFileSync(path.join(dir, '52-restored-canvas.png'), encodePng(W, H, new Uint8Array(Buffer.from(canvasNow.b64, 'base64'))));
  const preSaveBytes = decode(save.preSave);
  const restoredDiff = restored && preSaveBytes ? rgbaDiff(preSaveBytes, decode(restored)) : null;
  const canvasDiff = preSaveBytes ? rgbaDiff(preSaveBytes, new Uint8Array(Buffer.from(canvasNow.b64, 'base64'))) : null;
  const controlDiff = preLoad && preSaveBytes ? rgbaDiff(preSaveBytes, decode(preLoad)) : null;
  const ok = Boolean(restoredDiff && restoredDiff.changedShare < threshold && canvasDiff && canvasDiff.changedShare < threshold
    && startSent.length === 0);
  return {
    clickedAt: new Date(clickAt).toISOString(), loadedMessage: loaded, errorMessage: error,
    preLoadFrame: preLoad ? preLoad.frame : null, restoredFrame: restored ? restored.frame : null,
    restoredVsPreSave: restoredDiff, canvasVsPreSave: canvasDiff, canvasMatch: canvasNow.match,
    controlPreLoadVsPreSave: controlDiff, startSentInThisPage: startSent, ok,
  };
}

module.exports = { hostSaveStat, pressSave, loadAndVerify, writeFrame, decode };
