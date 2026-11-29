// External links (item 191 sponsor links, plus the repository links in
// Settings > About and the Help menu). The main window still denies every
// window.open and navigation; only these exact URLs are handed to the system
// browser. Anything else, including look-alike hosts and extra paths, stays denied.
const SPONSOR_URLS = Object.freeze([
  'https://ko-fi.com/enzojuniorvezzaro',
  'https://github.com/sponsors/EnzoVezzaro',
]);

const REPO_URL = 'https://github.com/EnzoVezzaro/game-composer';
const REPO_URLS = Object.freeze({
  repo: REPO_URL,
  issues: `${REPO_URL}/issues`,
  releases: `${REPO_URL}/releases`,
});

const EXTERNAL_URLS = Object.freeze([...SPONSOR_URLS, ...Object.values(REPO_URLS)]);

function isSponsorUrl(url) {
  return typeof url === 'string' && SPONSOR_URLS.includes(url);
}

function isExternalUrl(url) {
  return typeof url === 'string' && EXTERNAL_URLS.includes(url);
}

// Opens an allowlisted URL in the default browser; anything else is ignored.
// Returns whether it was handed off. Never throws.
function openAllowed(openExternal, url) {
  if (!isExternalUrl(url) || typeof openExternal !== 'function') return false;
  try { Promise.resolve(openExternal(url)).catch(() => {}); } catch { return false; }
  return true;
}

// Window-open handler: opens an allowlisted URL externally, then denies the
// in-app window either way.
function createWindowOpenHandler(openExternal) {
  return ({ url } = {}) => {
    openAllowed(openExternal, url);
    return { action: 'deny' };
  };
}

module.exports = { SPONSOR_URLS, REPO_URLS, EXTERNAL_URLS, isSponsorUrl, isExternalUrl, openAllowed, createWindowOpenHandler };
