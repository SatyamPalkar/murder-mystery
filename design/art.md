# Art: people, portraits and props (owned by character-artist)

**People** are 3D. They are built from Microsoft Rocketbox avatars (MIT, see `vendor/rocketbox-LICENSE.md`), dressed and lit in Blender by `tools/cast/`, and shipped as pictures: `art/portraits/<id>-<mood>-<0 rest | 1 mouth open | 2 eyes shut>.webp` (800 x 960) and `art/sprites/<id>-<page>.webp`. **Props** are still drawn by `figures/figures.js` and baked by `tools/bake.mjs`. The drawn people in that file are no longer used.

## How to change a person

1. Needs Python 3.13 with `bpy==5.3.1`, `numpy` and `pillow`, and a clone of https://github.com/microsoft/Microsoft-Rocketbox. Set `ROOT` in `tools/cast/rb.py` to its `Assets` folder, and run everything from one work folder.
2. Edit the person's function in `people.py`: which body and head, cloth colours, hat, hair, jewellery, and how they stand.
3. `python faces.py <id>` renders quick mood tests, `python faces.py <id> big` the real portraits, `python sprites.py <id> [views] [walk,idle,settle]` the room frames. `./all.sh sprites.py ash reed` does several at once. Finished frames are kept, so delete a person's old frames first. All seven take about an hour on four processor cores. Detectives get only the calm mood, since the game never shows another; add `all` to the command for the rest. Felix, Vera and Iris have combed strands of hair (`combed` in `people.py`); `HAIR=.25` renders a quarter of the strands, which is enough for room frames.
4. `python pack.py <work> <game> [ids]` writes the sheets, portraits and `atlas.js`.

| File | What it does |
| --- | --- |
| `rb.py` | loading, skin and cloth materials, lights, camera, render settings |
| `cast.py` | the `Person` class (mix a head and a body, pose, reach, curl fingers, expressions), re-dyeing cloth, hats, strands of hair |
| `people.py` | the seven people, their moods and poses |
| `faces.py`, `sprites.py`, `pack.py` | portraits, room frames, sheets |

### Room frames

The figure's box is `-60 -182 120 194` with feet on y = 0, at 2.25 pixels a unit, from every side. Eight views, 45 degrees apart: `front`, `front-left`, `left`, `back-left`, `back`, `back-right`, `right`, `front-right`. Left and right are the viewer's. Key light and rim stay with the viewer, so a person turns under the light.

| Frames | How many | Notes |
| --- | --- | --- |
| `<view>-walk-<n>` | 16 | the legs pass each other at n = 0 and 8 for everybody, the nearest the walk gets to standing |
| `<view>-idle-<n>` | 12 from the front, 8 from the other sides | one slow breath and one shift of weight. The feet stay put |
| `<view>-settle-<n>` | 6 | coming to rest. 0 to 2 follow walk 0, 3 to 5 follow walk 8, and both lead to idle 0. About 55 ms each |
| `blink-<n>`, `front-left-blink-<n>`, `front-right-blink-<n>` | as idle | eyelids, laid over the idle frame of the same number |

In `atlas.js` each person also has:

- `pace`: floor covered in one walk cycle, in figure units, measured at the planted foot (`stride` is the recorded distance, 1 to 6 % more). It is a floor distance, so it holds for every view.
- `land`: the walk phase, 0 to 1, at which each foot meets the floor. Use it for footsteps.
- `lamp`: where a detective's flame hangs in each view, right of and up from the feet.

The camera looks down at 14 degrees, so in the pictures the floor is foreshortened by sin 14° = .24. The rooms are painted from higher up, and the engine moves people by .78 up and down the screen. Feet therefore stay put across the screen but slip when somebody walks towards or away from the viewer. Only new frames from a higher camera (`EL` in `sprites.py`) would cure that.

What gives the walk its weight, in `pose()` and `breathe()` in `people.py`: the lantern hand rides on the shoulder and swings against the left leg, the lantern swings behind the hand, and at a stop the knees give and body and lantern run on a little. Wren's cape is hung over the arms again in every frame (`drape`), so it lifts with them.

## Light

| | Colour | From |
| --- | --- | --- |
| Key | amber | the lantern side: viewer's right in portraits; low for detectives, higher for guests. In portraits the brow is a little darker than the cheeks |
| Rim | moon blue | behind, viewer's left |
| Shade | warm brown, never pure black on skin | under hat, chin, arms and hem |

Light falls away towards the feet and the bottom of a portrait.

## The cast

| Id | Rocketbox body + head | Look | Bearing and idle |
| --- | --- | --- | --- |
| ash | Medical_Male_03 + Male_Adult_07 | stubble, brown fedora, belted tan coat, dark red tie | right hand in his coat pocket |
| reed | Medical_Female_02 + Female_Adult_15 | red bob, dark green cloche and long coat, cream scarf | hand on hip |
| third (Cole) | Male_Adult_03 + Male_Adult_12 | dark skin, greying beard, flat cap, plum check jacket, open collar | hand at his watch chain |
| fourth (Wren) | Female_Adult_11 | plait over the shoulder, dark red beret and cape with gold hem | arms at rest |
| vera | Female_Adult_11 + Female_Adult_02 | hair drawn back in a coil and streaked silver, two rows of pearls, long black gown with a gold hem | hands clasped, head bowed |
| felix | Business_Male_01 + Business_Male_03 | dark slick hair, thin moustache, dinner suit, bow tie and studs | left hand in his pocket, right fingers tapping |
| iris | Business_Female_03 + Business_Female_01 | dark skin, neat black hair, round wire glasses, grey suit and skirt | writes in a notebook, glancing down |

Only detectives carry a lantern, always in their left hand.

## The living guests

Vera, Felix and Iris come to life while they are talked to: `src/live/` draws them over their still portrait with three.js, as soon as their figure has arrived. The stills remain for slow devices, for less movement, and for the first moment.

- `tools/live/export.py <guest> <game>` (Blender, about 25 s) writes `art/live/<guest>.fig` and the pictures in `art/live/<guest>/`. It takes the same people as `tools/cast/`, so change them there first. Held poses are in `STILLS`, recorded movements in `CLIPS` (Rocketbox animations), combed hair in `HAIR`.
- A `.fig` is gzip: the length of a JSON manifest (u32), the manifest, then the numbers it points to. Positions are 16 bits, movements 12 pictures a second.
- `tools/live/lips.py` writes the shapes of the lips for every recorded line: see voice.md.
- How they behave is in `src/live/perform.js` (moods, eyes, breath, hands). How a line is played is in `src/live/direct.js`: most of it follows from the words, and the lines that matter most are written out in `SCENES`.
- About 1.3 to 1.8 MB a guest. They are fetched a moment after entering a room where one of them is. Keep a guest under 200,000 triangles and 15 draw calls.

## Clues in the art: do not change without `mystery-writer`

- Felix's jacket shows **no** chevrons and no tear, in the room or in his still portrait, where no cuff can be seen. The living Felix lifts his right hand, and that cuff has its two silver chevrons, as the valet's book says. His left arm never comes up (`kept` in `src/live/perform.js`): the torn cuff is the one he keeps turned away. The words of the story carry that clue.
- Vera has gold at her hem, and a silver paste clip with sprays on her black bodice, in the room and in her portrait. It is the fair rival to Felix's silver. No zigzag. She has no wrap. The wrap is the prop `veras_wrap`: black silk, whole silver fringe, ripped hem.
- Iris wears no ring.

## Props

`body` (Edmund under a pale dust sheet, one sleeve and his shut left hand showing, no gore; put it at about (1030, 228) in the study, over the painted cloth), `torn_silk` (separate, so it can be taken; (1104, 281), in his hand), `lantern_down`, `clue_glint` (one still frame; fade it in the engine), `veras_wrap`, and these three for close-ups (`VIEWS` in `src/ui/closeup.js`):

`body`, `wet_shoes`, `veras_wrap`, `running_order` and `torn_silk` are rendered in Blender by `tools/cast/props.py`, lit warm from the left and blue from the right like the rooms, with real shadows on the floor. `tools/cast/order.py` writes the page first. `tools/cast/pack_props.py` puts the pictures into `props-0.webp` at twice their size in the room, and `pack.py ... atlas` writes `atlas.js` again. Edmund's left hand is shut, and the silk hangs from it. Vera's portraits are smoothed by `tools/retouch/vera.py` after they are packed: run it once only.

| Prop | View | Put its anchor at | Shows |
| --- | --- | --- | --- |
| `pollen_keys` | `piano_keys` (also `piano_drawer`) | (320, 306) exactly: `prop: ['pollen_keys', 320, 306]` | unbroken orange lily pollen over the bass keys, three anthers, a petal |
| `running_order` | `programme` | (1182, 196) exactly: `prop: ['running_order', 1182, 196]` | Edmund's pencilled sheet over the music, 9:10 and 9:25 readable |
| `wet_shoes` | `wet_shoes` | (304, 878), as in the room, instead of (250, 880). Suggested view: `{ x: 285, y: 850, w: 210 }` | wet rubber galoshes on a puddle, pollen on the lining |

The first two are drawn to the painted keys and stand, so do not move or scale them. A tighter view reads better: `piano_keys: { x: 330, y: 300, w: 200 }`, `programme: { x: 1184, y: 198, w: 120 }`.

## The study door and the whole clock

Only the opening shows these (`src/ui/opening.js`, `src/world/opening.js`).

- `art/door/frame.webp` (wall and frame, with the opening black) and `art/door/leaf.webp` (the door alone, cut out). `tools/door/door.py <folder> <samples>` renders both with Blender at 2250 by 1500. The leaf is the box (849, 234, 1401, 1392) of that picture, and its place is in `style.css` as `--door-l`, `--door-t`, `--door-w` and `--door-h`: change them together. Cracks and splinters are drawn over it in the page.
- `art/rooms/clock-whole.webp` lies over the broken clock in the hall until the shot.
