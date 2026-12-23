# murder-mystery

**Death at Blackmere** (Nightfall Mysteries, Case No. 001) is a murder mystery for one to four players on one screen. A storm has cut off a Cornish manor in 1932, the host is dead, and somebody has bought your debts. Walk the rooms, collect clues, question three guests, vote in the Black Ledger, and name the killer.

> The files in `design/`, `src/data/` and `AGENTS.md` give away the solution.

## Play it

There is nothing to build. Serve this folder and open the address it prints:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000. Opening `index.html` as a file does not work, because browsers block modules loaded that way. The case saves itself in the browser.

## What is where

| Folder | What it holds |
| --- | --- |
| `src/` | the game: `case.js` (rules and saves), `data/` (story), `world/` (rooms, people, light, camera), `ui/` (screens) |
| `art/` | rooms, portraits and the people's walking and idle frames |
| `design/` | notes on the story, the rules, the art and the engine. Start with `design/tech.md` |
| `tests/` | rule and story tests, and full playthroughs in a browser |
| `tools/` | `cast/` renders the 3D people, `bake.mjs` bakes the props, `report.py` makes a page of the test results |
| `vendor/` | Phaser, and licences for what the game is built on |

## Tests

```sh
node --test tests/*.test.mjs
PLAYWRIGHT=/path/to/playwright-core/index.mjs node tests/browser.mjs
```

The second one needs `playwright-core` and Chrome (set `CHROME` if it is not at `/usr/bin/google-chrome`). It writes `tests/results.json` and screenshots to `tests/shots/`.

## Credits

Made with [Phaser 3](https://phaser.io), © Phaser Studio Inc. and contributors. People based on [Microsoft Rocketbox avatars](https://github.com/microsoft/Microsoft-Rocketbox), © Microsoft. Both under the MIT licence.
