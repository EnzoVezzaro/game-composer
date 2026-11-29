## What and why

<!-- One or two sentences. Link the issue if there is one: Closes #123 -->

## Changes

-

## Tests

<!-- Tick what you ran and paste the summary line. Leave unticked what you did not run. -->

- [ ] `pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm`
- [ ] `npm --prefix sdk test`
- [ ] `npm --prefix desktop run check && npm --prefix desktop test`
- [ ] `npm --prefix cli-npm test`
- [ ] `git diff --check`
- [ ] Real `kitty up` on Kiri (host: ___), or "not run"

## Screenshots

<!-- UI changes: before/after, light and dark. -->

## Checklist

- [ ] No commercial ROMs, BIOS files, firmware or links to them
- [ ] New remote assets are pinned by HTTPS URL and SHA-256, with licence notes
- [ ] No secrets, `.env` files or personal data
- [ ] Docs and CHANGELOG updated if behaviour changed
- [ ] Commits follow Conventional Commits (`feat(scope): ...`)
