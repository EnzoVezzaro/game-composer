// Shared, DOM-free helpers for the renderer: time formatting, message cleanup
// and turning bridge errors into a title + next step a person can act on.
(function defineUiCore(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) root.GCCore = api;
}(typeof window !== 'undefined' ? window : null, () => {
  'use strict';

  const MAX_DETAIL_CHARS = 600;

  const ERROR_TITLES = Object.freeze({
    PYTHON_API_SPAWN_FAILED: 'Python could not be started',
    PYTHON_API_ABORTED: 'The action was cancelled',
    PYTHON_API_TIMEOUT: 'The action timed out',
    PYTHON_API_OUTPUT_LIMIT: 'The action produced too much output',
    PYTHON_API_TERMINATED: 'The action was terminated',
    PYTHON_API_MODULE_UNAVAILABLE: 'Python packages are missing',
    PYTHON_API_CONFIG_NOT_FOUND: 'gamecomposer.yml was not found',
    PYTHON_API_PERMISSION_DENIED: 'Permission was denied',
    PYTHON_API_UNKNOWN_OPERATION: 'The action is not supported',
    PYTHON_API_INVALID_REQUEST: 'The request was invalid',
    PYTHON_API_OPERATION_FAILED: 'The action failed',
    PYTHON_API_LIFECYCLE_FAILED: 'The action failed',
  });

  // Ordered: the first matching rule names the cause and the next step.
  const HINTS = Object.freeze([
    {
      test: /cancelled by the user/i,
      title: 'Cancelled',
      next: 'The app stopped waiting; the runtime may have finished part of the work. Press Refresh status to see the current state.',
      cancelled: true,
    },
    {
      test: /Kiri CLI is required|could not execute Kiri/i,
      title: 'Kiri is not available',
      next: 'Install and start Kiri, make sure the kiri command is on PATH, then press Refresh status.',
    },
    {
      test: /could not download asset/i,
      title: 'Could not download a required asset',
      next: 'Check the source URL and network connection, then press Retry.',
    },
    {
      test: /cannot connect|connection refused|daemon (is )?not running|Kiri command timed out/i,
      title: 'Kiri is not responding',
      next: 'Open the Kiri app and wait until it reports ready, then press Refresh status.',
    },
    {
      test: /jsonschema is required|No module named|is missing (PyYAML|jsonschema|game-composer)/i,
      title: 'Python packages are missing',
      next: 'Open the Project view for the exact install command, then press Check again.',
    },
    {
      test: /No such container/i,
      title: 'This sandbox has no container yet',
      next: 'Press Up to create it; logs exist only after the sandbox has started once.',
    },
    {
      test: /SHA-256 mismatch|maxBytes/i,
      title: 'A pinned asset did not match its digest',
      next: 'Check the source URL and sha256 in the manifest; nothing was started.',
    },
    {
      test: /timed out/i,
      title: 'The action timed out',
      next: 'Check that Kiri is running and not busy, then try again.',
    },
  ]);

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function formatTime(date) {
    const value = date instanceof Date ? date : new Date(date);
    if (date === null || date === undefined || Number.isNaN(value.getTime())) return '--:--:--';
    return `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
  }

  // Removes markdown markup and Electron's IPC wrapper so errors read as plain sentences.
  function cleanMessage(text) {
    if (text === undefined || text === null) return '';
    const cleaned = String(text)
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^(?:[A-Za-z]*Error:\s*)+/, '')
      .replace(/Python API operation "[^"]+" exited with code \d+:\s*/g, '')
      .replace(/\b[A-Z][A-Za-z]*Error_?:\s*/g, '')
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s{0,3}>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,:;!?]|$)/g, '$1$2')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return cleaned.length > MAX_DETAIL_CHARS ? `${cleaned.slice(0, MAX_DETAIL_CHARS - 1)}…` : cleaned;
  }

  function describeError(error) {
    const code = error && typeof error.code === 'string' ? error.code : null;
    const raw = error instanceof Error || (error && typeof error.message === 'string')
      ? error.message
      : typeof error === 'string' ? error : '';
    let message = cleanMessage(raw);
    // Error codes do not survive Electron IPC, so the main process prefixes them: "[CODE] message".
    const tagged = /^\[([A-Z][A-Z0-9_]+)\]\s*/.exec(message);
    const resolvedCode = code || (tagged ? tagged[1] : null);
    if (tagged) message = message.slice(tagged[0].length);
    message = message || 'No error detail was reported.';
    const hint = HINTS.find((rule) => rule.test.test(message));
    const title = hint ? hint.title : (resolvedCode && ERROR_TITLES[resolvedCode]) || 'The action could not run';
    const next = hint ? hint.next : 'Read the detail below, fix the cause, then try again.';
    return Object.freeze({ title, message, next, code: resolvedCode, cancelled: Boolean(hint && hint.cancelled) });
  }

  return Object.freeze({ ERROR_TITLES, MAX_DETAIL_CHARS, formatTime, cleanMessage, describeError });
}));
