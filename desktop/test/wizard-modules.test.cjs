const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');
const i18n = require('../src/i18n.js');
const schema = require('../../specs/game-compose.schema.json');
const form = require('../src/schema-form.js');
const nav = require('../src/nav.js');
const { createSettingsStore } = require('../src/settings-store.cjs');
const settingsSchema = require('../src/settings-schema.js');
const wizard = require('../src/views/wizard.js');
const html = require('../src/html.js');
const registry = require('../src/views/registry.js');
const settingsView = require('../src/views/settings.js');

test('English and Spanish dictionaries have identical key sets and locale interpolation works', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  i18n.setLocale('es'); assert.equal(i18n.t('notice.missingFile', {path:'rom.nes'}), 'Archivo necesario en otro equipo: rom.nes');
});
test('schema form walks every schema property path and preserves immutable updates', () => {
  const fields = form.walkSchema(schema); const paths = new Set(fields.map(f=>f.path));
  function walk(node, prefix='') { for (const [key,value] of Object.entries(node.properties || {})) { const p=prefix?`${prefix}.${key}`:key; assert.ok(paths.has(p), `missing ${p}`); const child=value.$ref?schema.$defs[value.$ref.split('/').pop()]:value; walk(child,p); } }
  walk(schema); const source={a:{b:1}}; const next=form.setAt(source,'a.b',2); assert.equal(form.getAt(next,'a.b'),2); assert.equal(source.a.b,1);
});
test('navigation has back stack and breadcrumbs', () => { const n=nav.createNavigation(); n.go('registry/detail/game-x'); assert.equal(n.back(),'registry'); assert.equal(n.breadcrumb().length,1); });
test('wizard reducer moves through all steps without creating on cancel/reset', () => { let s=wizard.initialState(); for(let i=0;i<4;i++) s=wizard.reducer(s,{type:'NEXT'}); assert.equal(s.step,4); s=wizard.reducer(s,{type:'RESET'}); assert.equal(s.step,0); });
test('settings store loads defaults, saves, migrates v0, and resets groups', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gc-settings-')); const file=path.join(dir,'settings.json'); const store=createSettingsStore(file);
  assert.equal(store.load().version,1); store.save({...settingsSchema.defaults,language:'es'}); assert.equal(store.load().language,'es'); store.resetGroup('appearance'); assert.equal(store.load().appearance.theme,'system');
  fs.writeFileSync(file,JSON.stringify({version:0,language:'en'})); assert.equal(store.load().version,1); fs.rmSync(dir,{recursive:true,force:true});
});
test('settings renders all preference groups, keeps the menu-bar key, and escapes configured paths', () => {
  const data={...settingsSchema.defaults,library:{dataFolder:'</script>'},showInMenuBar:true};
  for (const group of settingsView.groups) assert.match(settingsView.render(data,key=>key,group),new RegExp(`data-group="${group}"`));
  const menu=settingsView.render(data,key=>key,'menuBar');
  assert.match(menu,/name="showInMenuBar"/); assert.match(menu,/checked/);
  assert.match(settingsView.render(data,key=>key,'library'),/&lt;\/script&gt;/);
  assert.match(settingsView.render(data,key=>key,'runtime'),/name="runtime\.pythonPath"/);
  assert.match(settingsView.render(data,key=>key,'registry'),/name="registry\.offline"/);
});
test('HTML helpers and registry renderer escape user-provided values', () => {
  assert.equal(html.escapeHtml('<script>'), '&lt;script&gt;'); assert.match(registry.cards([{kind:'game',id:'x',name:'<img>'}]), /&lt;img&gt;/);
});
