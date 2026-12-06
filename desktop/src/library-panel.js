// Library add / edit / remove forms for the studio shell (consoles, games,
// controllers). The shell passes its DOM helpers and Python request function;
// every write goes through the existing `registry:request` IPC to Python,
// which validates and stores the item in the local library.json. Nothing is
// uploaded: a game file is hashed and copied into the local data folder.
(function defineLibraryPanel(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCLibraryPanel = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const KIND_FOR_ROUTE = Object.freeze({ consoles: 'console', games: 'game', controllers: 'controller' });
  const CONFIRM_MS = 4000;

  // Where each Add form can take its item from. The first origin is the existing form.
  const ORIGINS = Object.freeze({ console: ['registry', 'source'], controller: ['registry', 'source'], game: ['file', 'url'] });

  function sourceModule(ctx) {
    if (ctx.sourceField) return ctx.sourceField;
    if (typeof window !== 'undefined' && window.GCSourceField) return window.GCSourceField;
    return typeof require === 'function' ? require('./source-field.js') : null;
  }

  function createLibraryPanel(ctx) {
    const { node, button, t, request, desktop, base, pageHead, noticeLine, setNotice, describe, navigate, state, loadCatalog, view } = ctx;
    const SourceField = sourceModule(ctx);

    // Tabs above an Add form: registry setup vs URL/path (consoles, controllers), file vs URL (games).
    function originTabs(kind, current, route) {
      const holder = node('div', { className: 'segmented origin-tabs', role: 'tablist', 'aria-label': t('library.origin'), dataset: { originTabs: kind } });
      for (const origin of ORIGINS[kind]) {
        const tab = node('button', { type: 'button', role: 'tab', className: 'segment', dataset: { origin }, 'aria-selected': String(origin === current), text: t(`library.origin.${origin}`) });
        tab.addEventListener('click', () => { if (origin !== current) openForm(route, null, origin); });
        holder.append(tab);
      }
      return holder;
    }

    const withOrigin = (kind, item, form, route) => (item || !SourceField ? form : node('div', {}, [originTabs(kind, ORIGINS[kind][0], route), form]));

    // ---------- URL or local path (consoles, games, controllers) ----------
    async function sourceForm(kind, route, origin) {
      const needsConsole = kind !== 'controller';
      const { entries, error } = needsConsole ? await registryOf('console') : { entries: [], error: null };
      const errors = errorBox();
      const form = node('form', { className: 'library-form', dataset: { form: `${kind}-source` }, novalidate: true });
      const choices = kind === 'game' ? consoleChoices(entries) : entries;
      const consoleSelect = needsConsole ? select(kind === 'console' ? 'library.baseConsole' : 'library.console', choices, choices[0]?.id || '') : null;
      const name = node('input', { type: 'text', name: 'name', 'aria-label': t('library.displayName'), placeholder: t('source.nameHint') });
      const input = SourceField.createSourceInput({ node, button, t, desktop }, {
        kind, mode: origin === 'url' ? 'url' : 'path', folder: kind === 'controller' ? 'never' : 'allow',
        onError: (caught) => errors.show([describe(caught).message]),
      });
      form.append(...[
        node('p', { className: 'lede', text: t(`source.lede.${kind}`) }),
        input.element,
        consoleSelect ? field(kind === 'console' ? 'library.baseConsole' : 'library.console', consoleSelect,
          kind === 'console' ? t('source.baseConsoleHint') : '') : null,
        field('library.displayName', name),
        errors, actions(`library.add${kind[0].toUpperCase()}${kind.slice(1)}`, route),
      ].filter(Boolean));
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = { ...input.values(), name: name.value };
        if (kind === 'console') values.baseId = consoleSelect.value;
        if (kind === 'game') values.consoleId = consoleSelect.value;
        const problems = SourceField.validateSource(values, t);
        if (needsConsole && !consoleSelect.value) problems.push(t(kind === 'console' ? 'library.errorBase' : 'library.errorConsole'));
        if (problems.length) { errors.show(problems); return; }
        await save(errors, 'library.addSource', SourceField.sourcePayload(kind, values), route);
      });
      show(`library.add${kind[0].toUpperCase()}${kind.slice(1)}`, t(`source.title.${kind}`), node('div', {}, [originTabs(kind, origin, route), form]), error);
    }

    async function registryOf(kind) {
      let error = null;
      try { await loadCatalog(); } catch (caught) { error = caught; }
      return { entries: (state.catalog || []).filter((entry) => entry.kind === kind), error };
    }
    const field = (labelKey, control, hint) => node('label', { className: 'field' }, [
      node('span', { text: t(labelKey) }), control, hint ? node('small', { text: hint }) : null,
    ]);
    function select(labelKey, options, selected, { placeholder = 'field.choose', required = true } = {}) {
      const item = node('select', { 'aria-label': t(labelKey), required });
      item.append(node('option', { value: '', text: t(placeholder) }));
      for (const option of options) item.append(node('option', { value: option.id, text: option.name || option.id }));
      item.value = selected || '';
      return item;
    }
    function errorBox() {
      const box = node('div', { className: 'form-errors', role: 'alert', 'aria-live': 'assertive' });
      box.show = (errors) => {
        box.replaceChildren(...(errors || []).map((message) => node('p', { className: 'field-error', text: message })));
      };
      return box;
    }
    function actions(submitKey, route) {
      return node('div', { className: 'form-actions' }, [
        button(t(submitKey === 'library.save' ? 'library.cancelEdit' : 'action.cancel'), () => navigate(route)),
        node('button', { type: 'submit', className: 'button primary', text: t(submitKey) }),
      ]);
    }
    async function save(errors, operation, payload, route) {
      try {
        await request(operation, payload);
        setNotice(t('library.savedItem'));
        navigate(route, { keepNotice: true });
      } catch (error) {
        errors.show([describe(error).message]);
      }
    }
    function show(titleKey, subtitle, form, registryError) {
      state.epoch = (state.epoch || 0) + 1;
      base([
        pageHead(t(titleKey), subtitle),
        registryError ? node('p', { className: 'field-error', role: 'alert', text: `${t('library.registryNeeded')} ${registryError.message || ''}`.trim() }) : null,
        form, noticeLine(),
        node('p', { className: 'local-note', text: t('library.localOnly') }),
      ]);
    }
    const consoleChoices = (registryConsoles) => view.createChoices(state.library, registryConsoles).consoles;

    // ---------- Game ----------
    async function gameForm(item) {
      const route = 'games';
      const { entries, error } = await registryOf('console');
      let consoles = consoleChoices(entries);
      const errors = errorBox();
      const form = node('form', { className: 'library-form', dataset: { form: 'game' }, novalidate: true });
      const path = node('input', { type: 'text', name: 'path', 'aria-label': t('library.gameFile'), placeholder: t('library.gamePathHint'), dataset: { navKey: 'library-path' } });
      const name = node('input', { type: 'text', name: 'name', 'aria-label': t('library.gameTitle'), value: item?.name || item?.title || '', required: true });
      let consoleSelect = select('library.console', consoles, item?.consoleId || '');
      const consoleField = field('library.console', consoleSelect);
      const notes = node('textarea', { name: 'notes', 'aria-label': t('library.notes'), value: item?.notes || '', rows: '3' });
      const choose = async (picked) => {
        if (!picked) return;
        path.value = picked;
        try {
          const found = await request('library.detectLocalGame', { path: picked });
          if (!name.value) name.value = found.title || '';
          // Python lists the consoles for this file's platform first (saved ones before registry ones).
          const detected = (found.consoles || []).map((entry) => ({ id: entry.id, name: entry.source === 'config' ? `${entry.name} · library` : entry.name }));
          const available = found.archive ? detected : [...detected, ...consoleChoices(entries)];
          consoles = available.filter((entry, index, all) => all.findIndex((other) => other.id === entry.id) === index);
          const selection = consoles.some((entry) => entry.id === consoleSelect.value) ? consoleSelect.value : detected[0]?.id || '';
          const next = select('library.console', consoles, selection);
          consoleSelect.replaceWith(next);
          consoleSelect = next;
          errors.show([]);
        } catch (caught) { errors.show([describe(caught).message]); }
      };
      if (!item) {
        const browse = button(t('library.chooseFile'), () => desktop.pickRom().then(choose).catch((caught) => errors.show([caught.message])), 'primary');
        browse.dataset.action = 'pick-rom';
        const drop = node('div', { className: 'rom-drop', tabindex: '0', role: 'button', 'aria-label': t('library.dropHint'), text: t('library.dropHint') });
        drop.addEventListener('click', () => browse.click());
        drop.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); browse.click(); } });
        drop.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList?.add?.('is-dragging'); });
        drop.addEventListener('dragleave', () => drop.classList?.remove?.('is-dragging'));
        drop.addEventListener('drop', (event) => {
          event.preventDefault(); drop.classList?.remove?.('is-dragging');
          const file = event.dataTransfer?.files?.[0];
          if (file?.path) choose(file.path);
        });
        path.addEventListener('change', () => choose(String(path.value || '').trim()));
        form.append(field('library.gameFile', node('div', { className: 'file-row' }, [path, browse]), t('library.anyFile')), drop);
      }
      form.append(field('library.gameTitle', name), consoleField, field('library.notes', notes), errors);
      const submit = actions(item ? 'library.save' : 'library.addGame', route);
      if (!item) {
        const folder = button(t('library.importFolder'), async () => {
          const values = { path: String(path.value || '').trim(), name: name.value || 'folder', consoleId: consoleSelect.value };
          const problems = view.validateGame(values, t);
          if (problems.length) { errors.show(problems); return; }
          await save(errors, 'library.addLocalFolder', { path: values.path, consoleId: values.consoleId }, route);
        });
        submit.prepend(folder);
      }
      form.append(submit);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = { path: String(path.value || '').trim(), name: String(name.value || '').trim(), consoleId: consoleSelect.value, notes: notes.value || '' };
        const problems = view.validateGame(values, t, Boolean(item));
        if (problems.length) { errors.show(problems); return; }
        if (item) {
          await save(errors, 'library.updateItem', { kind: 'game', id: item.id, fields: { name: values.name, consoleId: values.consoleId, notes: values.notes } }, route);
        } else {
          await save(errors, 'library.addLocalGame', { path: values.path, title: values.name, consoleId: values.consoleId, notes: values.notes }, route);
        }
      });
      show(item ? 'library.editGame' : 'library.addGame', item ? (item.name || '') : t('library.addGameLede'), withOrigin('game', item, form, route), error);
    }

    // ---------- Console configuration ----------
    async function consoleForm(item) {
      const route = 'consoles';
      const { entries, error } = await registryOf('console');
      let baseEntry = entries.find((entry) => entry.id === item?.baseId) || entries[0] || null;
      let model = view.consoleFormModel(baseEntry, item);
      let nameTouched = Boolean(item);
      const errors = errorBox();
      const form = node('form', { className: 'library-form', dataset: { form: 'console' }, novalidate: true });
      const baseSelect = select('library.baseConsole', entries, model.baseId);
      const name = node('input', { type: 'text', name: 'name', 'aria-label': t('library.displayName'), value: model.name, required: true });
      const cpus = node('input', { type: 'number', name: 'cpus', min: '0.25', max: '256', step: '0.25', 'aria-label': t('library.cpus'), value: String(model.cpus) });
      const memory = node('input', { type: 'text', name: 'memory', 'aria-label': t('library.memory'), value: String(model.memory), placeholder: '256MiB' });
      const port = node('input', { type: 'number', name: 'port', min: '1', max: '65535', 'aria-label': t('library.port'), value: String(model.port) });
      const network = select('library.network', view.NETWORK_MODES.map((mode) => ({ id: mode, name: t(`library.network.${mode}`) })), model.network, { placeholder: 'library.network' });
      name.addEventListener('input', () => { nameTouched = true; });
      baseSelect.addEventListener('change', () => {
        baseEntry = entries.find((entry) => entry.id === baseSelect.value) || null;
        model = view.consoleFormModel(baseEntry, null);
        if (!nameTouched) name.value = model.name;
        cpus.value = String(model.cpus); memory.value = String(model.memory); port.value = String(model.port);
      });
      form.append(
        field('library.baseConsole', baseSelect, t('library.baseConsoleHint')), field('library.displayName', name),
        node('div', { className: 'form-grid' }, [field('library.cpus', cpus), field('library.memory', memory), field('library.port', port), field('library.network', network)]),
        errors, actions(item ? 'library.save' : 'library.addConsole', route),
      );
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = { baseId: baseSelect.value, name: name.value, cpus: cpus.value, memory: memory.value, port: port.value, network: network.value };
        const problems = view.validateConsole(values, t);
        if (problems.length) { errors.show(problems); return; }
        const payload = view.consolePayload(values);
        if (item) await save(errors, 'library.updateItem', { kind: 'console', id: item.id, fields: payload }, route);
        else await save(errors, 'library.addConsole', payload, route);
      });
      show(item ? 'library.editConsole' : 'library.addConsole', item ? (item.name || '') : t('library.addConsoleLede'), withOrigin('console', item, form, route), error);
    }

    // ---------- Controller configuration ----------
    async function controllerForm(item) {
      const route = 'controllers';
      const { entries, error } = await registryOf('controller');
      let baseEntry = entries.find((entry) => entry.id === item?.baseId) || entries[0] || null;
      let model = view.controllerFormModel(baseEntry, item);
      let nameTouched = Boolean(item);
      const errors = errorBox();
      const form = node('form', { className: 'library-form', dataset: { form: 'controller' }, novalidate: true });
      const baseSelect = select('library.baseController', entries, model.baseId);
      const name = node('input', { type: 'text', name: 'name', 'aria-label': t('library.displayName'), value: model.name, required: true });
      const gamepads = node('input', { type: 'number', name: 'gamepads', min: '0', max: '8', step: '1', 'aria-label': t('library.gamepads'), value: String(model.gamepads) });
      const mappingHost = node('div', { className: 'mapping-grid', role: 'group', 'aria-label': t('library.mapping') });
      let rowSelects = [];
      const paintRows = () => {
        rowSelects = model.rows.map((row) => {
          const control = node('select', { 'aria-label': `${t('library.mapButton')} ${row.button}`, dataset: { button: row.button } });
          control.append(node('option', { value: '', text: t('library.unmapped') }));
          for (const target of row.targets) control.append(node('option', { value: target, text: target }));
          control.value = row.target || '';
          return control;
        });
        mappingHost.replaceChildren(...model.rows.map((row, index) => node('label', { className: 'mapping-row' }, [
          node('span', { text: row.button }), rowSelects[index],
        ])));
      };
      paintRows();
      name.addEventListener('input', () => { nameTouched = true; });
      baseSelect.addEventListener('change', () => {
        baseEntry = entries.find((entry) => entry.id === baseSelect.value) || null;
        model = view.controllerFormModel(baseEntry, null);
        if (!nameTouched) name.value = model.name;
        gamepads.value = String(model.gamepads);
        paintRows();
      });
      form.append(
        field('library.baseController', baseSelect, t('library.baseControllerHint')), field('library.displayName', name),
        field('library.gamepads', gamepads),
        node('div', { className: 'field' }, [node('span', { text: t('library.mapping') }), mappingHost, node('small', { text: t('library.controllersNote') })]),
        errors, actions(item ? 'library.save' : 'library.addController', route),
      );
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = {
          baseId: baseSelect.value, name: name.value, gamepads: gamepads.value,
          rows: model.rows.map((row, index) => ({ button: row.button, target: rowSelects[index].value })),
        };
        const problems = view.validateController(values, t);
        if (problems.length) { errors.show(problems); return; }
        const payload = view.controllerPayload(values);
        if (item) await save(errors, 'library.updateItem', { kind: 'controller', id: item.id, fields: payload }, route);
        else await save(errors, 'library.addController', payload, route);
      });
      show(item ? 'library.editController' : 'library.addController', item ? (item.name || '') : t('library.addControllerLede'), withOrigin('controller', item, form, route), error);
    }

    function openForm(route, id = null, origin = null) {
      const kind = KIND_FOR_ROUTE[route];
      const item = id ? ((state.library && state.library[route]) || []).find((entry) => entry.id === id) || null : null;
      if (id && !item) { navigate(route); return Promise.resolve(); }
      if (!item && SourceField && (origin === 'source' || (kind === 'game' && origin === 'url'))) return sourceForm(kind, route, origin);
      if (kind === 'game') return gameForm(item);
      if (kind === 'console') return consoleForm(item);
      return controllerForm(item);
    }

    // Wires Add / Edit / Remove on a rendered library grid. Remove asks once more on the same button.
    function bind(container, route, rerender) {
      container.querySelectorAll('[data-action="add"]').forEach((item) => item.addEventListener('click', () => openForm(route)));
      container.querySelectorAll('[data-action="edit"]').forEach((item) => item.addEventListener('click', () => openForm(route, item.dataset.id)));
      container.querySelectorAll('[data-action="remove"]').forEach((item) => item.addEventListener('click', async () => {
        if (item.dataset.confirm !== 'true') {
          const label = item.getAttribute('aria-label');
          item.dataset.confirm = 'true';
          item.textContent = t('library.confirmRemove');
          // The accessible name carries the confirm step too, not only the visible text.
          if (item.dataset.name) item.setAttribute('aria-label', t('library.confirmRemoveNamed', { name: item.dataset.name }));
          setTimeout(() => {
            if (!item.dataset) return;
            item.dataset.confirm = 'false'; item.textContent = t('library.remove');
            if (label !== null) item.setAttribute('aria-label', label);
          }, CONFIRM_MS);
          return;
        }
        try {
          await request('library.remove', { kind: KIND_FOR_ROUTE[route], id: item.dataset.id });
          setNotice(t('library.removed'));
          await rerender();
        } catch (error) { setNotice(describe(error).message); }
      }));
    }

    return Object.freeze({ openForm, bind });
  }

  return Object.freeze({ KIND_FOR_ROUTE, ORIGINS, createLibraryPanel });
});
