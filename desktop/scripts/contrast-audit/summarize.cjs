// Summarise a run.cjs report: per theme/accent counts of axe color-contrast
// violations and failing computed pairs, plus the distinct failures.
//   node scripts/contrast-audit/summarize.cjs <report.json> [--details]
const fs = require('node:fs');

const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const details = process.argv.includes('--details');
const KINDS = ['selection', 'placeholder', 'pseudoText', 'boundary', 'statusDots', 'text'];

const rows = [];
const distinct = new Map();
const note = (combo, view, kind, item) => {
  const key = `${kind} | ${item.target || ''} | ${item.fg || ''} on ${item.bg || ''} | ${item.ratio ?? ''}`;
  const entry = distinct.get(key) || { kind, item, where: new Set() };
  entry.where.add(`${combo}:${view}`);
  distinct.set(key, entry);
};
for (const [combo, views] of Object.entries(report.themes)) {
  let axe = 0; let pairs = 0; let states = 0; let incomplete = 0;
  for (const [view, entry] of Object.entries(views)) {
    if (entry.skipped) continue;
    axe += entry.axe.violations.length;
    incomplete += entry.axe.incomplete.length;
    entry.axe.violations.forEach((v) => note(combo, view, `axe:${v.rule}`, { target: v.target, fg: v.data?.fgColor, bg: v.data?.bgColor, ratio: v.data?.contrastRatio }));
    for (const kind of KINDS) {
      for (const item of entry[kind] || []) {
        // Disabled controls are exempt (WCAG 1.4.3 / 1.4.11 inactive components);
        // they are still listed with --details.
        if (item.pass || item.disabled) continue;
        // Plain-text pairs over images/gradients are axe "incomplete"; counted separately.
        if (kind === 'text' && item.complex) continue;
        pairs += 1; note(combo, view, kind, item);
      }
    }
    for (const [state, result] of Object.entries(entry.states || {})) {
      states += result.axe.length + result.checks.length;
      result.axe.forEach((v) => note(combo, view, `${state}:axe`, { target: v.target, fg: v.data?.fgColor, bg: v.data?.bgColor, ratio: v.data?.contrastRatio }));
      result.checks.forEach((c) => note(combo, view, `${state}:${c.kind}`, c));
    }
  }
  rows.push({ combo, axe, pairs, states, incomplete, total: axe + pairs + states });
}
console.log('| theme / accent | axe violations | failing computed pairs | failing forced-state checks | total | axe incomplete |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.combo} | ${r.axe} | ${r.pairs} | ${r.states} | **${r.total}** | ${r.incomplete} |`);
console.log(`\nTotal failures: ${rows.reduce((s, r) => s + r.total, 0)}; distinct: ${distinct.size}`);
if (details) {
  const sorted = [...distinct.values()].sort((a, b) => b.where.size - a.where.size);
  for (const d of sorted) {
    const i = d.item;
    console.log(`- [${d.kind}] ${i.target} ${i.fg || ''} on ${i.bg || ''} = ${i.ratio} (need ${i.need || ''}) ${i.note || ''} ×${d.where.size} e.g. ${[...d.where].slice(0, 3).join(', ')}`);
  }
}
