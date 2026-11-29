# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.2.x | Yes |
| < 0.2 | No |

The PyPI package [`kitty-game-composer`](https://pypi.org/project/kitty-game-composer/) and the npm packages [`@kitty-game-composer/cli`](https://www.npmjs.com/package/@kitty-game-composer/cli) and [`@kitty-game-composer/sdk`](https://www.npmjs.com/package/@kitty-game-composer/sdk) follow the same policy.

## Reporting a vulnerability

Please report privately. Do not open a public issue, discussion or pull request for a security problem.

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**. This creates a private advisory that only the maintainer can see.

Include what you can of:

- the affected version or commit, and your host OS;
- the steps or manifest that trigger the issue;
- what an attacker gains (for example a path escape out of the project folder, a skipped SHA-256 check, a non-loopback listener, or command injection into the Kiri call);
- a proof of concept, if you have one. Use homebrew or synthetic files only, never commercial ROMs or firmware.

You should get an acknowledgement within 7 days. Once a fix is ready, the advisory is published with credit to you, unless you ask to stay anonymous.

## Scope

In scope: the Python core and CLI (`gamecomposer/`), the desktop app (`desktop/`), the SDK (`sdk/`), the npm launcher (`cli-npm/`), the guest images and player pages in `examples/`, and the manifest schema. Registry entries and their player pages are covered by the [registry repo's policy](https://github.com/EnzoVezzaro/game-composer-registry).

Out of scope: vulnerabilities in Kiri itself, in upstream emulators, or in third-party games. Report those to their own projects; we will still want to hear about them if Kitty makes them easier to reach.
