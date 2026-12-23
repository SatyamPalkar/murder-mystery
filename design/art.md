# Art: people, portraits and props (owned by character-artist)

**People** are 3D. They are built from Microsoft Rocketbox avatars (MIT, see `vendor/rocketbox-LICENSE.md`), dressed and lit in Blender by `tools/cast/`, and shipped as pictures: `art/portraits/<id>-<mood>-<0 rest | 1 mouth open | 2 eyes shut>.webp` (800 x 960) and `art/sprites/<id>-<page>.webp`. **Props** are still drawn by `figures/figures.js` and baked by `tools/bake.mjs`. The drawn people in that file are no longer used.

## How to change a person

1. Needs Python 3.13 with `bpy==5.3.1`, `numpy` and `pillow`, and a clone of https://github.com/microsoft/Microsoft-Rocketbox. Set `ROOT` in `tools/cast/rb.py` to its `Assets` folder, and run everything from one work folder.
2. Edit the person's function in `people.py`: which body and head, cloth colours, hat, hair, jewellery, and how they stand.
3. `python faces.py <id>` renders quick mood tests, `python faces.py <id> big` the real portraits, `python sprites.py <id>` every room frame. `./all.sh faces.py ash reed` does several. Finished frames are kept, so delete a person's old frames first. All seven take about 40 minutes on four processor cores. Detectives get only the calm mood, since the game never shows another; add `all` to the command for the rest. Felix, Vera and Iris have combed strands of hair (`combed` in `people.py`); `HAIR=.25` renders a quarter of the strands, which is enough for room frames.
4. `python pack.py <work> <game> [ids]` writes the sheets, portraits and `atlas.js`.

| File | What it does |
| --- | --- |
| `rb.py` | loading, skin and cloth materials, lights, camera, render settings |
| `cast.py` | the `Person` class (mix a head and a body, pose, reach, curl fingers, expressions), re-dyeing cloth, hats, strands of hair |
| `people.py` | the seven people, their moods and poses |
| `faces.py`, `sprites.py`, `pack.py` | portraits, room frames, sheets |

Notes for the engine: 16 walk phases, 12 idle phases from the front and 8 from the other sides. The figure's box is still `-60 -182 120 194` with feet on y = 0, at 2.25 pixels a unit. `pace` is the distance covered in one full step cycle, taken from the recorded walk, so feet do not slide sideways.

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

## Clues in the art: do not change without `mystery-writer`

- Felix's jacket shows **no** chevrons and no tear, in the room or in his portrait. His left hand stays in his pocket. The words of the story carry that clue.
- Vera has gold at her hem, and a silver paste clip with sprays on her black bodice, in the room and in her portrait. It is the fair rival to Felix's silver. No zigzag. She has no wrap. The wrap is the prop `veras_wrap`: black silk, whole silver fringe, ripped hem.
- Iris wears no ring.

## Props

`body` (Edmund under a dark sheet, one hand and a white linen sleeve showing, no gore; put it at about (1030, 228) in the study, over the painted cloth), `torn_silk` (separate, so it can be taken; about (1100, 266), by his hand), `lantern_down`, `clue_glint` (one still frame; fade it in the engine), `veras_wrap`, and these three for close-ups (`VIEWS` in `src/ui/closeup.js`):

| Prop | View | Put its anchor at | Shows |
| --- | --- | --- | --- |
| `pollen_keys` | `piano_keys` (also `piano_drawer`) | (320, 306) exactly: `prop: ['pollen_keys', 320, 306]` | unbroken orange lily pollen over the bass keys, three anthers, a petal |
| `running_order` | `programme` | (1182, 196) exactly: `prop: ['running_order', 1182, 196]` | Edmund's pencilled sheet over the music, 9:10 and 9:25 readable |
| `wet_shoes` | `wet_shoes` | (304, 878), as in the room, instead of (250, 880). Suggested view: `{ x: 285, y: 850, w: 210 }` | wet rubber galoshes on a puddle, pollen on the lining |

The first two are drawn to the painted keys and stand, so do not move or scale them. A tighter view reads better: `piano_keys: { x: 330, y: 300, w: 200 }`, `programme: { x: 1184, y: 198, w: 120 }`.
