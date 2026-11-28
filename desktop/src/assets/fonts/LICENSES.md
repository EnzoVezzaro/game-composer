# Bundled font licences

All faces are local `.woff2` files. `index.html` uses no remote `@import`, CDN or Google Fonts
request; CSP stays `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:`.
The files are the Latin subsets served by Google Fonts on 2026-11-28, kept under the SIL Open Font
License 1.1. The variable face files are shared by their listed weights (`font-weight` is declared
per `@font-face` in `src/styles/tokens.css`).

| Face | Files | Weight | Licence text |
| --- | --- | --- | --- |
| Archivo | `archivo-700.woff2`, `archivo-800.woff2` | 700, 800 | `OFL-archivo.txt` |
| Source Sans 3 | `source-sans-3-400.woff2`, `source-sans-3-500.woff2`, `source-sans-3-600.woff2` | 400, 500, 600 | `OFL-sourcesans3.txt` |
| JetBrains Mono | `jetbrains-mono-400.woff2`, `jetbrains-mono-500.woff2` | 400, 500 | `OFL-jetbrainsmono.txt` |

Source: `https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&family=Source+Sans+3:wght@400;500;600&family=JetBrains+Mono:wght@400;500`,
Latin subset URLs from `fonts.gstatic.com`, downloaded into this directory. Licence texts come from
`google/fonts` (`ofl/<family>/OFL.txt`). No pixel font is used for interface text.
