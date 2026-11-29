// Worlds list: one card per open project, instance groups inside, one row per
// service. Builds DOM nodes only (no HTML strings); every value comes from the
// renderer's Kiri-derived state. The renderer owns state and IPC and passes
// handlers in `ctx`; worlds-actions.js decides which controls a state offers.
(function defineWorldsView(root) {
  'use strict';

  function create(ctx) {
    const { node, icon, tr, model, actions } = ctx;
    const S = () => ctx.getState();

    // ---------- small parts ----------

    function pill(status) {
      return node('span', { className: 'pill', dataset: { status }, text: tr(`status.${status === 'error' ? 'errorLabel' : status}`, model.STATUS_LABELS[status]) });
    }

    function who(row) {
      return `${row.service} #${row.instance} in ${ctx.projectLabel(row.configPath)}`;
    }

    function copyButton(text, focusKey, labelText) {
      const copied = S().copied === focusKey;
      return node('button', {
        type: 'button',
        className: `icon-button small copy-button${copied ? ' is-copied' : ''}`,
        'aria-label': copied ? tr('worlds.copied', 'Copied') : labelText,
        title: copied ? tr('worlds.copied', 'Copied') : labelText,
        dataset: { focusKey },
        onClick: (event) => { if (event && event.stopPropagation) event.stopPropagation(); ctx.handlers.copy(text, focusKey); },
      }, [icon(copied ? 'check' : 'copy')]);
    }

    // A kebab toggle plus its menu; items exist in the DOM even when closed so
    // every action keeps one stable focus key.
    function overflow(menuId, labelText, items, disabled) {
      const open = S().menuOpen === menuId && !disabled;
      const toggle = node('button', {
        type: 'button',
        className: 'icon-button',
        'aria-haspopup': 'menu',
        'aria-expanded': open ? 'true' : 'false',
        'aria-label': labelText,
        title: labelText,
        disabled: disabled || null,
        dataset: { focusKey: `${menuId}|menu` },
        onClick: () => ctx.handlers.toggleMenu(menuId),
      }, [icon('kebab')]);
      const menu = node('div', { className: 'menu', role: 'menu', 'aria-label': labelText, hidden: !open }, items);
      return node('span', { className: 'kebab', dataset: { menu: menuId } }, [toggle, menu]);
    }

    function menuItem(text, focusKey, onClick, variant = '') {
      return node('button', { type: 'button', role: 'menuitem', className: variant, text, dataset: { focusKey }, onClick });
    }

    function menuSeparator() {
      return node('span', { className: 'menu-sep', role: 'separator' });
    }

    // ---------- service row ----------

    function actionButton(action, row, focusKey, variant) {
      const labelText = actions.label(action, tr);
      const iconName = { open: 'play', up: 'play', logs: 'log', refresh: 'refresh', restart: 'refresh' }[action];
      return node('button', {
        type: 'button',
        className: `button small ${variant}`.trim(),
        'aria-label': `${labelText} ${who(row)}`,
        dataset: { focusKey },
        onClick: () => ctx.handlers.act(action, row),
      }, [iconName ? icon(iconName) : null, node('span', { text: labelText })].filter(Boolean));
    }

    // While a call runs the row offers only Cancel (single-service request) or a
    // disabled busy label; every other control is withheld until Kiri answers.
    function busyControl(row, prefix) {
      const pending = ctx.inFlight.get(row.key);
      const focusKey = `${prefix}${row.key}|${row.pending}`;
      if (pending && pending.target.services && pending.target.services.length === 1) {
        return node('button', {
          type: 'button', className: 'button small',
          'aria-label': `${tr('action.cancel', 'Cancel')} ${row.pending} ${who(row)}`,
          dataset: { focusKey }, text: tr('action.cancel', 'Cancel'),
          onClick: () => ctx.handlers.cancel(row.key),
        });
      }
      return node('button', {
        type: 'button', className: 'button small', disabled: true, 'aria-busy': 'true',
        dataset: { focusKey }, text: actions.busyLabel(row.pending, tr),
      });
    }

    function rowControls(row, prefix = '') {
      if (row.pending) return [busyControl(row, prefix)];
      const set = actions.serviceActions(row);
      const out = [];
      if (set.primary) out.push(actionButton(set.primary, row, `${prefix}${row.key}|${set.primary}`, 'primary'));
      const [first, ...rest] = set.secondary;
      if (first === 'logs') out.push(actionButton('logs', row, `${prefix}${row.key}|logs`, 'ghost'));
      const extra = first === 'logs' ? rest : set.secondary;
      const items = extra.map((action) => menuItem(actions.label(action, tr), `${prefix}${row.key}|${action}`, () => ctx.handlers.act(action, row)));
      if (items.length && set.danger.length) items.push(menuSeparator());
      for (const action of set.danger) {
        items.push(menuItem(`${actions.label(action, tr)}…`, `${prefix}${row.key}|${action}`, () => ctx.handlers.act(action, row), 'danger'));
      }
      if (items.length) out.push(overflow(`${prefix}row:${row.key}`, tr('worlds.moreFor', `More actions for ${who(row)}`, { name: who(row) }), items, false));
      return out;
    }

    function address(row) {
      if (row.url) {
        return node('span', { className: 'svc-addr' }, [
          node('button', {
            type: 'button', className: 'link mono',
            text: row.url.replace(/^https?:\/\//, ''),
            title: row.url,
            'aria-label': `Open ${row.service} #${row.instance} player at ${row.url}`,
            dataset: { focusKey: `${row.key}|url` },
            onClick: () => ctx.handlers.act('open', row),
          }),
          copyButton(row.url, `${row.key}|copy`, tr('worlds.copyUrl', `Copy address ${row.url}`, { url: row.url })),
        ]);
      }
      const port = row.spec.port === null ? '—' : `container :${row.spec.port}`;
      return node('span', { className: 'svc-addr is-idle' }, [
        node('span', { className: 'mono', text: port }),
        node('span', { className: 'cell-sub', text: tr('worlds.portLater', 'host port assigned on start') }),
      ]);
    }

    function lastAction(row) {
      if (!row.lastAction) return node('span', { className: 'svc-last', text: tr('worlds.noAction', 'no action yet') });
      return node('span', { className: 'svc-last', title: ctx.abs(row.lastActionAt) }, [
        node('span', { text: `${row.lastAction} · ${ctx.rel(row.lastActionAt)}` }),
      ]);
    }

    function serviceRow(row, index) {
      const selected = S().selected === row.key;
      const select = node('button', {
        type: 'button',
        className: 'row-select',
        'aria-pressed': selected ? 'true' : 'false',
        'aria-label': `${row.service} #${row.instance}, ${model.STATUS_LABELS[row.status]}. ${tr('worlds.showDetail', 'Show detail')}`,
        dataset: { index: String(index), focusKey: `${row.key}|select` },
        onClick: () => ctx.handlers.select(row.key),
      }, [
        node('span', { className: 'svc-dot', dataset: { status: row.status }, 'aria-hidden': 'true' }),
        node('span', { className: 'svc-name' }, [
          node('span', { className: 'row-name', text: row.service }),
          node('span', { className: 'row-sub', text: `${row.spec.platform} · ${row.spec.game}` }),
        ]),
      ]);
      const detail = row.error ? row.error.title : row.detail;
      const state = node('span', { className: 'svc-state' }, [
        pill(row.status),
        row.pending ? node('span', { className: 'svc-busy', text: actions.busyLabel(row.pending, tr) }) : null,
        node('span', { className: 'cell-sub', text: detail }),
      ].filter(Boolean));
      const meta = node('span', { className: 'svc-meta' }, [
        node('span', { className: 'meta-item', text: model.resourcesLabel(row.spec) }),
        node('span', { className: 'meta-item', dataset: { health: row.health } }, [
          node('span', { className: 'meta-key', text: tr('worlds.health', 'health') }),
          node('span', { text: ` ${row.health}` }),
        ]),
        node('span', { className: 'meta-item' }, [node('span', { className: 'meta-key', text: tr('worlds.last', 'last') }), node('span', { text: ' ' }), lastAction(row)]),
      ]);
      const children = [
        select, state, address(row), meta,
        node('span', { className: 'svc-actions' }, rowControls(row)),
      ];
      if (row.error && !row.pending) {
        children.push(node('p', { className: 'svc-error' }, [icon('alert'), node('span', { text: `${row.error.title}. ${row.error.next}` })]));
      }
      return node('div', {
        className: `svc${selected ? ' selected' : ''}`,
        'aria-busy': row.pending ? 'true' : null,
        dataset: { name: row.service, key: row.key, instance: row.instance, status: row.status },
      }, children);
    }

    // ---------- instance group ----------

    function groupButton(op, group, labelText, variant, rows) {
      const busy = model.isBusy(S().sandboxes, group.rowKeys);
      return node('button', {
        type: 'button',
        className: `button small ${variant}`.trim(),
        disabled: busy || null,
        'aria-label': `${labelText} instance #${group.instance} of ${ctx.projectLabel(group.configPath)}`,
        dataset: { focusKey: `${group.key}|group-${op}` },
        onClick: () => ctx.handlers.groupAct(op, group, rows),
      }, [op === 'up' ? icon('play') : null, node('span', { text: labelText })].filter(Boolean));
    }

    function instanceGroup(group, filter, startIndex) {
      const rows = group.rowKeys.map((key) => S().sandboxes.rows[key]);
      const shown = rows.filter((row) => actions.matchesFilter(row, filter));
      if (!shown.length) return null;
      const set = actions.groupActions(rows);
      const busy = model.isBusy(S().sandboxes, group.rowKeys);
      const where = `#${group.instance}`;
      const items = set.danger.map((op) => menuItem(
        `${actions.label(op, tr)} ${where}…`, `${group.key}|group-${op}`,
        () => ctx.handlers.groupAct(op, group, rows), 'danger',
      ));
      const head = node('div', { className: 'instance-head' }, [
        node('span', { className: 'instance-id mono', text: where }),
        node('span', { className: 'group-sub', text: group.placeholder ? tr('worlds.notStarted', 'not started yet') : tr('worlds.runningOf', `${set.running}/${set.total} running`, { running: set.running, total: set.total }) }),
        busy ? node('span', { className: 'svc-busy', text: tr('worlds.busy', 'Working…') }) : null,
        node('span', { className: 'instance-actions' }, [
          set.primary ? groupButton('up', group, tr('worlds.startInstance', 'Start all'), '', rows) : null,
          items.length ? overflow(`group:${group.key}`, tr('worlds.moreInstance', `More actions for instance ${where}`, { id: where }), items, busy) : null,
        ].filter(Boolean)),
      ].filter(Boolean));
      let index = startIndex;
      return node('div', { className: 'instance', dataset: { group: group.key } }, [
        head,
        node('div', { className: 'svc-list' }, shown.map((row) => serviceRow(row, index++))),
      ]);
    }

    // ---------- project card ----------

    function projectCard(project, filter, startIndex) {
      const name = project.config?.name ?? 'Project';
      const state = S();
      const groups = state.sandboxes.groups.filter((group) => group.configPath === project.configPath);
      const rows = groups.flatMap((group) => group.rowKeys.map((key) => state.sandboxes.rows[key]));
      const aggregate = actions.aggregateStatus(rows);
      const running = rows.filter((row) => row.status === 'running').length;
      const instances = groups.filter((group) => !group.placeholder).length;
      const creating = Boolean(state.creating[project.configPath]);
      let index = startIndex;
      const bodies = groups.map((group) => {
        const built = instanceGroup(group, filter, index);
        index += group.rowKeys.filter((key) => actions.matchesFilter(state.sandboxes.rows[key], filter)).length;
        return built;
      }).filter(Boolean);
      const head = node('header', { className: 'card-head' }, [
        node('div', { className: 'card-title' }, [
          node('h2', { className: 'project-title', text: name }),
          node('span', { className: 'state-badge', dataset: { status: aggregate } }, [
            node('span', { text: tr(`status.${aggregate === 'error' ? 'errorLabel' : aggregate}`, model.STATUS_LABELS[aggregate]) }),
            node('span', { className: 'badge-count', text: ` · ${running}/${rows.length}` }),
          ]),
          node('span', { className: 'card-count', text: tr(instances === 1 ? 'worlds.instanceOne' : 'worlds.instanceMany', `${instances} instance${instances === 1 ? '' : 's'}`, { count: instances }) }),
        ]),
        node('div', { className: 'card-path' }, [
          icon('folder'),
          node('span', { className: 'mono path-text', title: project.configPath, text: actions.shortPath(project.configPath) }),
          copyButton(project.configPath, `${project.configPath}|copy-path`, tr('worlds.copyPath', 'Copy manifest path')),
        ]),
        node('div', { className: 'card-actions' }, [
          node('button', {
            type: 'button',
            className: 'button small',
            disabled: creating || null,
            'aria-busy': creating ? 'true' : null,
            'aria-label': `Start a new instance of ${name}`,
            dataset: { focusKey: `${project.configPath}|new` },
            onClick: () => ctx.handlers.newInstance(project),
          }, [icon('plus'), node('span', { text: creating ? tr('worlds.busyUp', 'Starting…') : tr('worlds.newInstance', 'New instance') })]),
          overflow(`project:${project.configPath}`, tr('home.moreFor', `More actions for ${name}`, { name }), [
            menuItem(tr('world.editManifest', 'Edit manifest'), `${project.configPath}|edit`, () => ctx.handlers.editManifest(project)),
            menuSeparator(),
            menuItem(`${tr('worlds.actClose', 'Close project')}…`, `${project.configPath}|close`, () => ctx.handlers.askClose(project), 'danger'),
          ], false),
        ]),
      ]);
      const empty = bodies.length ? null : node('p', { className: 'card-empty', text: tr('worlds.filterNone', 'No sandboxes in this project match the filter.') });
      return {
        element: node('section', { className: 'world-card', dataset: { project: project.configPath, status: aggregate }, 'aria-label': name }, [head, ...bodies, empty].filter(Boolean)),
        count: index - startIndex,
      };
    }

    function list(filter) {
      const out = [];
      let index = 0;
      for (const project of S().projects) {
        const card = projectCard(project, filter, index);
        index += card.count;
        out.push(card.element);
      }
      return { cards: out, visible: index };
    }

    // ---------- filters ----------

    function summary(counts, filter) {
      const item = (key, count, labelText, extraClass) => {
        const active = filter === key;
        return node('li', { className: `summary-item${extraClass}`, dataset: key === 'all' ? { filter: key } : { status: key, zero: count === 0 ? 'true' : 'false', filter: key } }, [
          node('button', {
            type: 'button',
            className: 'filter-chip',
            'aria-pressed': active ? 'true' : 'false',
            'aria-label': tr('worlds.filterBy', `Show ${labelText} (${count})`, { label: labelText, count }),
            disabled: (count === 0 && !active && key !== 'all') || null,
            dataset: { focusKey: `filter|${key}` },
            onClick: () => ctx.handlers.setFilter(key),
          }, [
            node('span', { className: 'summary-count', text: String(count) }),
            node('span', { className: 'summary-label', text: labelText }),
          ]),
        ]);
      };
      const items = [item('all', counts.total, counts.total === 1 ? tr('worlds.sandboxOne', 'sandbox') : tr('worlds.sandboxMany', 'sandboxes'), ' total')];
      for (const status of model.STATUSES) {
        items.push(item(status, counts[status], tr(`status.${status === 'error' ? 'errorLabel' : status}`, model.STATUS_LABELS[status]), ''));
      }
      return items;
    }

    // ---------- detail panel controls ----------

    function detailControls(row) {
      return rowControls(row, 'detail:');
    }

    return Object.freeze({ list, summary, detailControls, pill, copyButton });
  }

  const api = Object.freeze({ create });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) root.GCWorldsView = api;
}(typeof window !== 'undefined' ? window : null));
