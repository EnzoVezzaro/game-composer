// Pure route/state helpers for the single shell. UMD so Node tests can assert
// the IA contract without a DOM. No product fact is invented here.
(function defineShellRoutes(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCShellRoutes = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const DESTINATIONS = Object.freeze(['project', 'sandboxes', 'registry', 'consoles', 'games', 'controllers', 'settings', 'wizard']);
  const STAGES = Object.freeze(['select', 'configure', 'review']);
  const LIBRARY_ROUTES = Object.freeze(['consoles', 'games', 'controllers']);

  function parseRoute(route) {
    const raw = String(route || 'project');
    const [head, ...tail] = raw.split('/');
    if (head === 'registry' && tail[0] === 'detail') return { kind: 'registry/detail', id: decodeURIComponent(tail[1] || ''), group: '' };
    if (head === 'registry') return { kind: 'registry', id: '', group: '' };
    if (head === 'settings') return { kind: 'settings', id: '', group: tail[0] || 'appearance' };
    if (head === 'sandbox') {
      const [path, instance] = decodeURIComponent(tail[0] || '').split('#');
      return { kind: 'sandbox', id: path || '', group: instance || '' };
    }
    if (LIBRARY_ROUTES.includes(head)) return { kind: head, id: '', group: '' };
    if (head === 'wizard') return { kind: 'wizard', id: '', group: '' };
    if (head === 'sandboxes') return { kind: 'sandboxes', id: '', group: '' };
    return { kind: 'project', id: '', group: '' };
  }

  function isShellRoute(route) {
    return !['project', 'sandboxes'].includes(parseRoute(route).kind);
  }

  // Voxel accepts five states. Kiri's `error` becomes `failed`; every other
  // Kiri value that is not one of the five is `unknown`. No metric is added.
  const VOXEL_STATES = Object.freeze(['starting', 'running', 'stopped', 'unknown', 'failed']);
  function voxelStatus(status) {
    if (status === 'error') return 'failed';
    return VOXEL_STATES.includes(status) ? status : 'unknown';
  }
  function voxelInstances(rows) {
    return (Array.isArray(rows) ? rows : []).map((row) => Object.freeze({
      key: String(row.key || ''),
      project: String(row.project || ''),
      instance: String(row.instance || ''),
      service: String(row.service || ''),
      name: String(row.name || row.service || ''),
      status: voxelStatus(row.status),
    }));
  }

  return Object.freeze({
    DESTINATIONS, STAGES, LIBRARY_ROUTES, VOXEL_STATES,
    parseRoute, isShellRoute, voxelStatus, voxelInstances,
  });
});
