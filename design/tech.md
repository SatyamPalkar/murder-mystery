# Technical plan (owned by the main session)

New version of Death at Blackmere, built beside the live game, which stays untouched. The owner approved: a rebuilt playable version, storyline changes, more lifelike characters, and professional-engine quality. The killer (Felix), the setting (Blackmere Manor, Cornwall, 14 November 1932) and 1 to 4 players on one shared screen stay.

This overrides AGENTS.md in two places: the game is rebuilt from what was seen in play rather than patched, and it uses one library, Phaser 3.90.0 (`vendor/phaser-3.90.0.min.js`, MIT). Why Phaser: a proven game engine that runs from a web link, with WebGL rendering, camera, scenes, tweens and particles. Still no build step: plain ES modules, plain CSS, relative paths.

## Files

| Path | Owner |
| --- | --- |
| `index.html`, `style.css`, `src/*.js` | game-engineer |
| `src/data/story.js` | mystery-writer (data only) |
| `src/data/rules.js` | gameplay-designer (data only) |
| `figures/*` | character-artist |
| `art/rooms/*.jpg` | the original room art, 1512x1008. World units = image pixels. Do not redraw |
| `design/*.md` | as in AGENTS.md |

## Map (changed so the story makes sense)

- hall: up the stairs to gallery, left to music, right to study, bottom to cloakroom.
- music: right to hall, bottom to garden. The winter garden adjoins the music room, so Felix could slip back to the piano unseen.
- study: left to hall. Top window to garden along the terrace, only after `open_window` has been inspected.
- garden: top to music, right to study window (terrace; only once found).
- gallery: bottom to hall only. It is upstairs.
- cloakroom: top to hall only.

## Ids everyone uses

Rooms: `hall music study garden gallery cloakroom`. Guests: `vera felix iris`. Detectives: `ash reed third fourth` (writer gives `third` and `fourth` proper surnames of one syllable, as with Ash and Reed; the ids stay).

Clue ids, with the object in the room art they sit on (pixel position in the 1512x1008 art):

| id | room | object |
| --- | --- | --- |
| hall_clock | hall | broken long-case clock (1225,240) |
| invitation | hall | tray and books on the lower-left table (230,820) |
| gramophone | music | gramophone (1295,220) |
| programme | music | music stand (1180,240) |
| piano_drawer | music | piano, four-note puzzle (350,300) |
| body | study | Edmund under a dust sheet beside the desk (1030,230) |
| torn_silk | study | in his hand (1090,265) |
| dispatch_box | study | red box on the desk, three-wheel lock (865,200) |
| torn_envelope | study | papers on the desk (720,190) |
| open_window | study | window behind the desk (1050,60) |
| muddy_tracks | garden | prints by the lower doors (765,850) |
| wet_shoes | garden | wicker sofa (230,790) (new; writer decides what it is) |
| plate_camera | gallery | camera on tripod (1135,200) |
| silver_case | gallery | silver display case (375,220) |
| cloakroom_book | cloakroom | open book on the desk (285,745) |
| veras_wrap | cloakroom | clothes rail, lower right (1190,860) |
| unpaid_bills | cloakroom | small silver box on the desk (140,775) |

The writer may add up to two clues or drop some, and must list any change at the top of `design/mystery.md`.

Guests stand: Vera gallery (560,650), Felix music (900,640), Iris cloakroom (900,520). They may move between rooms as the story advances if the story data says so.

## Figures interface

`BlackmereFigures.svg(id, {view, phase, walk, idle, blink, talk})` returns SVG innards for viewBox `-60 -182 120 194`, feet at y=0. `BlackmereFigures.portrait(id, {expr, blink, talk})` returns innards for a bust, viewBox `0 0 400 480`. `expr` is one of `calm guarded shaken angry`. `figures/figures.js` must stay a plain script exposing the global `BlackmereFigures`, with no DOM access, because the engine bakes frames to textures at load. All SVG ids must be unique per character id. No SVG filters (slow to bake).

## Quality bar

Smooth camera follow, path finding round furniture, depth sorting with furniture in front of people, flickering candle and lantern lighting, rain, lightning and thunder, footsteps that change with the floor, room-by-room ambience, fades between rooms, an opening scene, staged conversations with large portraits, autosave under the new key `blackmere-remake-v1`, settings, keyboard, mouse and touch, phone layout, and reduced motion. Never touch `blackmere32-v1`.

Testing browser: `node /home/user/tools/shot.mjs <url> <out.png> [w] [h] [js] [wait]` (playwright-core in /home/user/tools, Chrome at /usr/bin/google-chrome, software WebGL). Serve the folder with `python3 -m http.server`. Write temporary files in /tmp, not here.

## Build contract (two game-engineers, separate files)

**Engineer W (world)** owns `index.html`, `src/main.js`, `src/bus.js`, `src/world/*`, `src/audio.js`, `tools/bake.mjs`, `art/sprites/*`, `art/portraits/*`.
**Engineer C (case and screens)** owns `src/case.js`, `src/ui/*`, `style.css`, `tests/*`.
Neither edits the other's files, the story, the rules or the figures. Ask in the final report instead.

`src/bus.js`: `export const bus = { on(name, fn), off(name, fn), emit(name, data) }` (W writes it first, about ten lines; C may assume it).

World to screens: `near {kind:'clue'|'guest'|'door', id, label}` or `near null` · `inspect {id}` · `talk {id}` · `room {id, first}` after arrival · `ready`.
Screens to world, through `export const world` in `src/world/index.js`: `start(roomId, detectiveId)`, `pause()`, `resume()`, `goTo(roomId)`, `setDetective(id)`, `refresh()` (re-reads the case: which clues are found or locked, which doors are open, where guests stand), `stage(eventId)` (plays a staged moment; resolves when done), `closeUp(targetId|null)` (camera eases in), `interact()` (same as pressing E).
World reads the case only through `src/case.js`: `game.found` (Set of clue ids), `game.visited` (Set), `game.canInspect(clueId)`, `game.doors(roomId)` → `[{to, side, label, open}]`, `game.guestRoom(guestId)`, `game.guestSpot(guestId)` → `{x, y, view}`, `game.flags` (Set), `game.settings` `{sound, music, reducedMotion, textSpeed}`.
Audio: `audio.unlock()`, `audio.play(name)`, `audio.room(id)`, `audio.duck(on)`, `audio.setVolumes(settings)`. Names C may use: `page seal paper click clue lock_turn lock_open wrong stamp thunder gavel piano_C piano_D piano_E piano_F piano_G sting_reveal heartbeat`.
DOM: `index.html` has `<div id="game">` (canvas) and `<div id="ui">` (everything C renders), loads `style.css`, vendor Phaser as a plain script, then `src/main.js` as a module. `main.js` imports world, `src/ui/index.js` (`export function startUI()`), and audio, exposing `window.__game = {game, world, audio, bus}` for tests.
Portraits: `art/portraits/<id>-<expr>-<n>.webp`, n: 0 rest, 1 mouth open, 2 blink. 400x480 at 1.5x. Baked offline, never at run time.
Everything must work from a plain static host under a content policy that allows only the page's own files, inline styles, data: and blob: images. No external fonts, no eval. Local storage may throw. The page runs in a sandboxed frame: no alert, confirm or prompt.

## Online play

Added so that friends can play on their own devices. Everybody walks at once, there are no turns, and there is one case book. Votes are private on each screen and hold up only the charge.

- `src/net/link.js` opens the lines (PeerJS 1.5.5, WebRTC, the public broker at 0.peerjs.com). `src/net/online.js` is the table: who is there, what is sent, coming back after a drop. `src/ui/online.js` has the screens.
- The browser that starts the table is the host and keeps the true case (`blackmere-online-v1`). A guest has a copy: what they do happens on their own screen at once, goes to the host, and the host's answer replaces the copy.
- **A phone that shows another app** stops the page, cuts it off from the broker, or throws the page away and loads it again. So: the host keeps the table from the moment it is made, with a secret `token` for the broker that gets the same code back at once; `wake()` registers afresh when the page is looked at again; a tab that was at a table goes back there after a reload (`online.interrupted`); a guest goes on calling until the host answers; chairs are kept for those who are away; and if the host opens their own invitation, the new tab takes the table over and the old one lets go. The broker says nothing to somebody who takes over their own id, so `register()` hangs up and calls again.
- `case.js` knows `online`, `seat` (whose screen this is) and `seats` (what each player has seen). `pack(seat)` leaves out what the others voted, their envelopes and their notes.
- Whatever arrives is checked before use: a guest may only call the commands listed in `COMMANDS`, and only for their own detective.
- A page inside claude.ai may not open such lines, so online play works on the public site, not in the Artifact.
- To test: `node tests/browser.mjs online-two` (also `online-away`, `online-return`, `online-end`, `online-wrong`, `online-four`) plays with several browsers and a broker of its own.

## Voices

The narrator and the guests are recordings, found by who speaks and the exact words. After changing any spoken text, record it again: see `design/voice.md`.

## Living guests

`src/live/` is loaded only when a guest may soon be talked to, and only if the setting "Living faces" is on, the player has not asked for less movement or to save data, and the browser has WebGL 2.

- `index.js` owns the one canvas. `prepare(id)` fetches and builds a guest. `appear(el, id, mood, {arrived, leave})` puts them over the still portrait in `el`.
- `figure.js` reads `art/live/<guest>.fig` into a three.js scene; `perform.js` moves them; `direct.js` turns a line into timed cues.
- `src/ui/portrait.js` is the only caller. It keeps the still pictures going underneath, so anything that fails leaves the game as it was.
- While a guest is alive the room behind is drawn 20 times a second (`world.ease`). If a picture still takes too long, the guest is drawn with fewer dots, and after that the stills come back for the rest of the visit.
- Tests: the browser tests set `BLACKMERE_STILL`, because there is no graphics card. The part `living` sets `BLACKMERE_LIVE_ALWAYS` instead, which never gives up on a slow machine.
