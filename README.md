# murder-mystery

**Death at Blackmere** (Nightfall Mysteries, Case No. 001) is a murder mystery for one to four players, on one screen or online with friends. A storm has cut off a Cornish manor in 1932, the host is dead, and somebody has bought your debts. Walk the rooms, collect clues, question three guests, vote in the Black Ledger, and name the killer. A narrator tells the story and reads the clues aloud; the slider in the settings turns that down or off.

> The files in `design/`, `src/data/` and `AGENTS.md` give away the solution.

## Play it

**https://satyampalkar.github.io/murder-mystery/**

To play with friends, each on their own device:

1. Choose “Play online with friends”, type your name and press “Start a table”.
2. Press “Send the invitation” (or “Copy the invitation” on a computer) and send it to up to three friends. They can also type the five-letter code.
3. Everyone chooses a detective, and whoever started the table presses “Begin”.

Whoever started the table has the case in their browser, so they have to come back to the game after sending the invitation. A friend who is early waits at the door and is let in as soon as they do. A phone that pauses or reloads the page while another app is in front does no harm, and somebody who closes the page can go back to the case from the title screen. The browsers talk to each other directly. [PeerJS](https://peerjs.com)'s free public service introduces them, and passes the messages on when a direct line is not possible.

## Run it yourself

There is nothing to build. Serve this folder and open the address it prints:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000. Opening `index.html` as a file does not work, because browsers block modules loaded that way. The case saves itself in the browser.

## What is where

| Folder | What it holds |
| --- | --- |
| `src/` | the game: `case.js` (rules and saves), `data/` (story), `world/` (rooms, people, light, camera), `ui/` (screens), `live/` (the guests as living people), `net/` (online play) |
| `art/` | rooms, portraits, the people's walking and idle frames, the living guests, and the recorded voices |
| `design/` | notes on the story, the rules, the art and the engine. Start with `design/tech.md` |
| `tests/` | rule and story tests, and full playthroughs in a browser |
| `tools/` | `cast/` renders the 3D people, `live/` packs the living guests and matches their lips to their words, `bake.mjs` bakes the props, `voice/` records the narrator and the guests, `report.py` makes a page of the test results |
| `vendor/` | Phaser, three.js, PeerJS, and licences for what the game is built on |

## Tests

```sh
node --test tests/*.test.mjs
PLAYWRIGHT=/path/to/playwright-core/index.mjs node tests/browser.mjs
```

The second one needs `playwright-core` and Chrome (set `CHROME` if it is not at `/usr/bin/google-chrome`), and the `peer` package for the online parts (set `PEER` to its `dist/module.mjs`). It writes `tests/results.json` and screenshots to `tests/shots/`.

## Credits

Made with [Phaser 3](https://phaser.io), © Phaser Studio Inc. and contributors, [three.js](https://threejs.org), © its authors, and [PeerJS](https://peerjs.com), © Michelle Bu and Eric Zhang. People based on [Microsoft Rocketbox avatars](https://github.com/microsoft/Microsoft-Rocketbox), © Microsoft. All under the MIT licence. The narrator and the guests speak with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), © hexgrad, under the Apache 2.0 licence.
