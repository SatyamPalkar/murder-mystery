# Art: figures, portraits and props (owned by character-artist)

Everything is painted by `figures/figures.js`. Preview: `figures/index.html` (serve the project folder and open `/figures/`; portraits there are the baked files; `figures/study.jpg` is a copy of `art/rooms/study.jpg`).

## Interface

| Call | Returns |
| --- | --- |
| `svg(id, {view, phase, walk, idle, blink, talk})` | SVG innards, viewBox `-60 -182 120 194`, feet on y = 0 |
| `portrait(id, {expr, blink, talk})` | SVG innards holding one 600 x 720 bitmap, viewBox `0 0 400 480`, clear background, cut off at the bottom edge. **Offline only:** 10 to 25 s for the first frame of a mood |
| `prop(name)` | `{svg, viewBox, w, h, anchor}`. w and h are room pixels. `anchor` is the fraction of w and h that sits on the clue position |
| `pace(id)` | Distance covered in one full walk cycle (phase 0 to 2π), in viewBox units. Multiply by the drawing scale |
| `props`, `moods`, `cast` | Names of the props and moods, and the cast |

Notes for the engine:

- **Walk speed.** Advance `phase` by `2π × distance / (pace(id) × scale)` and the planted foot does not slide sideways. Walking up or down the screen it still slips a little, because the figures are seen from a lower angle than the floor.
- **How many frames.** 12 walk phases and 8 to 12 idle phases look smooth. Paint frames when first needed, not all at load.
- **Cost.** Measured in a software-rendered browser: a figure frame is 110 to 150 KB of SVG, about 5 ms to write and 35 ms to turn into a picture. The first frame of each person and view takes 40 to 100 ms more. Portraits must come from `art/portraits`; if a file is missing, show nothing rather than paint one in the browser. A full `node tools/bake.mjs` takes several minutes. Phones have not been measured.
- **Loops.** `idle` and `phase` loop cleanly at 2π. With reduced motion, use `idle: 0` and `walk: 0`.
- **Light.** Figures already have a warm key, a cold rim, a lantern glow and a floor shadow. Keep any extra glow on top faint.

## How a person is made

1. Bodies are lofted tubes on a skeleton with two-bone limbs. Turning only rotates the model, so height, clothes and the lantern hand cannot change. Their small heads are sculpted solids.
2. Portraits use a finer head of their own (`OIL` holds each face: widths, nose, lids, lips, lines) with real eyelids, eyeballs, lips and hairline. Mood, blink and speech move that sculpture. `cast` holds the colours both share.
3. Hair, brows, lashes and whiskers are laid on as single strands that follow the comb (`flowOf`).
4. `varnish` then paints over everything: flat planes, loose strokes along the form, bristle marks. Eyes, lips and jewellery are left finer.

## Light

| | Colour | From |
| --- | --- | --- |
| Key | amber | the lantern side: viewer's right in portraits; low for detectives, higher for guests. In portraits the brow is a little darker than the cheeks |
| Rim | moon blue | behind, viewer's left |
| Shade | warm brown, never pure black on skin | under hat, chin, arms and hem |

Light falls away towards the feet and the bottom of a portrait.

## Proportions

About seven heads tall, seen from 14 degrees above. An adult mid-room is about 190 px in the 1512 x 1008 art. Height factors: Ash 1.0, Reed 0.955, Cole 1.02, Wren 0.95, Vera 0.985, Felix 1.015, Iris 0.94.

## The cast

| Id | Look | Main colours | Silhouette | Bearing and idle |
| --- | --- | --- | --- | --- |
| ash | Mid-forties, square jaw, stubble, tired eyes | coat `#8f7250`, tie `#7d2a22` | fedora, belted trench coat | right hand in pocket |
| reed | About thirty, freckles, green eyes | coat `#1f4d4b`, scarf `#e2d5bd`, hair `#7e3218` | cloche, bob, waisted coat | hand on hip |
| third (Cole) | About fifty, broad, dark skin, greying beard | tweed `#4b3a55`, tie `#a07628` | flat cap, beard, broad jacket | hand at his watch chain |
| fourth (Wren) | Mid-twenties, wide cheekbones | cape `#74261f` | tilted beret, cape, long plait | weight on one leg |
| vera | Late forties: long, narrow face, high cheekbones, fine long nose, heavy lids, thin arched brows, thin lips; dark waved hair streaked silver | silk `#1b1720`, gold `#d3a94f`, pearls, silver clip `#c4ccd6` | piled hair, long gown | head bowed; hands clasped, turning over each other |
| felix | Early thirties, blue-grey eyes, thin moustache, half smile | silk `#20212c`, silver `#cfd8e2` | bare slick head, slim dinner suit | one hip out; right fingers tap a tune on his thigh |
| iris | About thirty: short, round face, smooth skin, broad nose, full lips, straight brows, round wire glasses, level gaze; sleek black hair with a parting | wool `#6d747d`, silver buttons | small smooth head with a low knot, narrow suit, notebook | upright; writes and glances down |

Only detectives carry a lantern, always in their left hand.

## Clues in the art: do not change without `mystery-writer`

- Chevrons are on both of Felix's cuffs, drawn as one fine dull line (`#5b6172`, half strength), tone on tone. They can be found only by looking closely. Do not brighten them. His left hand stays in his pocket in every pose, so the lower band on that sleeve is hidden. No tear is drawn. There is no pose yet with that hand out, for use after `q_felix_sleeve`.
- Vera has gold piping, and a silver paste clip with sprays of silver thread on her black bodice, in the room and in her portrait. It is the fair rival to Felix's silver. No zigzag. She has no wrap. The wrap is the prop `veras_wrap`: black silk, whole silver fringe, ripped hem.
- Iris wears no ring. Her jacket buttons are silver and none is missing.

## Props

`body` (Edmund under a dark sheet, one hand and a white linen sleeve showing, no gore; put it at about (1030, 228) in the study, over the painted cloth), `torn_silk` (separate, so it can be taken; about (1100, 266), by his hand), `lantern_down`, `clue_glint` (one still frame; fade it in the engine), `veras_wrap`, and these three for close-ups (`VIEWS` in `src/ui/closeup.js`):

| Prop | View | Put its anchor at | Shows |
| --- | --- | --- | --- |
| `pollen_keys` | `piano_keys` (also `piano_drawer`) | (320, 306) exactly: `prop: ['pollen_keys', 320, 306]` | unbroken orange lily pollen over the bass keys, three anthers, a petal |
| `running_order` | `programme` | (1182, 196) exactly: `prop: ['running_order', 1182, 196]` | Edmund's pencilled sheet over the music, 9:10 and 9:25 readable |
| `wet_shoes` | `wet_shoes` | (304, 878), as in the room, instead of (250, 880). Suggested view: `{ x: 285, y: 850, w: 210 }` | wet rubber galoshes on a puddle, pollen on the lining |

The first two are drawn to the painted keys and stand, so do not move or scale them. A tighter view reads better: `piano_keys: { x: 330, y: 300, w: 200 }`, `programme: { x: 1184, y: 198, w: 120 }`.
