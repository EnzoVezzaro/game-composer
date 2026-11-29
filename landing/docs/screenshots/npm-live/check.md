# npm-live copy check (2026-11-29)

`landing/` served over HTTP at `http://127.0.0.1:8765/index.html` and read in headless
Playwright Chromium at 1440x900 and 390x900. Both viewports: HTTP 200, zero console errors,
zero page errors, zero failed requests, zero broken images, all in-page `#` links resolve.
Both npm links resolve to `https://www.npmjs.com/package/@kitty-game-composer/sdk`: the
package name in `#start` and "npm" in the footer Source column beside GitHub and Releases.

Screenshots of `#start`: `start-1440.png` (1440x488) and `start-390.png` (390x608).

Link check: `https://registry.npmjs.org/@kitty-game-composer/sdk/0.2.0` returns the published
0.2.0 metadata (MIT, maintainer enzovezzaro). The npm website itself answers 403 with a
Cloudflare "Just a moment..." challenge to automated browsers and `curl`; that is bot
protection on the correct URL, not a dead link. The GitHub and Releases links remain private
and return 404 to anonymous visitors, as recorded in `../README.md`.
