(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCi18nEn = value; })(typeof window !== 'undefined' ? window : globalThis, function () { return Object.freeze({
  'nav.registry':'Registry','nav.consoles':'Consoles','nav.games':'Games','nav.controllers':'Controllers','nav.sandboxes':'Sandboxes','nav.settings':'Settings',
  'wizard.source':'Source','wizard.details':'Name and description','wizard.configure':'Configure','wizard.manifest':'Manifest','wizard.review':'Review and create','action.back':'Back','action.next':'Continue','action.create':'Create','action.cancel':'Cancel',
  'empty.registry':'No entries found. Change your search or filters.','empty.library':'Your library is empty. Add a game or browse the registry.','empty.sandboxes':'No sandboxes yet. Start from a template or your library.',
  'settings.appearance':'Appearance','settings.language':'Language','settings.runtime':'Runtime','settings.registry':'Registry','settings.library':'Library','settings.sandboxes':'Sandboxes','settings.controllers':'Controllers','settings.menuBar':'Menu bar','settings.about':'Updates and About',
  'field.required':'Required','field.advanced':'Advanced','status.valid':'Manifest is valid','status.invalid':'Manifest has errors','notice.missingFile':'File needed on the other machine: {path}'
}); });
