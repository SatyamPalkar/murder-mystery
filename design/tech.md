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
