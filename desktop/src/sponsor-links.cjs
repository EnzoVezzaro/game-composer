// Sponsor links in the rail (item 191). The main window still denies every
// window.open and navigation; only these two exact URLs are handed to the
// system browser. Anything else, including look-alike hosts, stays denied.
const SPONSOR_URLS = Object.freeze([
  'https://ko-fi.com/enzojuniorvezzaro',
  'https://github.com/sponsors/EnzoVezzaro',
]);

function isSponsorUrl(url) {
  return typeof url === 'string' && SPONSOR_URLS.includes(url);
}

// Window-open handler: opens an allowlisted sponsor URL externally, then denies
// the in-app window either way.
function createWindowOpenHandler(openExternal) {
  return ({ url } = {}) => {
    if (isSponsorUrl(url) && typeof openExternal === 'function') {
      Promise.resolve(openExternal(url)).catch(() => {});
    }
    return { action: 'deny' };
  };
}

module.exports = { SPONSOR_URLS, isSponsorUrl, createWindowOpenHandler };
