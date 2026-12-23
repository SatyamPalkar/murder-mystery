# Movement (owned by gameplay-designer)

For `game-engineer` to build and `playtester` to check. **Every target number is a first guess** until it has been played on a real iPhone and a computer. px are room pixels, `y` divided by .78 (`FORESHORTEN`); a "cycle" is two steps. `actor`, `scene`, `camera`, `input` and `audio` with a number mean that file and line at commit 59fe49f. "Measured" means the real classes were run at 60 frames a second outside a browser. Nobody has yet watched any of this on a phone.

**What is wrong.** The figures move at the right times, but the legs, the sounds and the ground don't agree. A walk stops with the legs wide apart, the first footfall is heard half a second late, and each footfall sounds while the feet are passing, not landing. That is why there is no feel.
**The aim.** A person with weight, carrying a lamp in a quiet house: quick to answer, unhurried to look at, never sliding. The order below is by how much each part matters.

## 1. Stopping: finish the step
- **Now:** speed fades (actor 63) and below 14 px/s the picture jumps to standing (actor 90). Measured: a 10 px glide, then the jump, once at phase .76, with the legs at their widest. This is the worst moment in the walk.
- **Target:** feet are together at phase 0 and .5 (frames 0 and 8). If they passed that point less than .12 of a cycle ago, step back to it in .12 s. Otherwise run on to the next one in .16 to .30 s while the body slows evenly over at most 24 px, through `nav.step`. Only then show standing. On a tapped route the end is known, so stretch or shorten the last three steps by up to 15% to land with feet together on the goal. New input breaks in at once and keeps the phase.
- **Right when:** in ten stops filmed at 60 frames a second, the legs never snap shut, and nobody slides with both feet down.

## 2. Starting: the first step at once
- **Now:** speed eases in over .33 s (actor 63), and the walk resumes at whatever phase it stopped at (actor 76). Measured: the first footstep is heard after .47 s (Ash) or .53 s (Reed), and a 60 px tap makes no footstep at all.
- **Target:** start at phase .08, or .58 on alternate starts, so a foot is already lifting in the first frame. Speed is 50 px/s in that frame and full after .20 s, easing out. The first footfall then comes at about .17 s. On touch, show the marker at once but wait 50 ms before the feet move, so a pinch (input 32) doesn't make the detective twitch.
- **Right when:** leg and marker both change within 5 frames of a tap, and even a 60 px tap gives one footfall and a settle.

## 3. Footsteps: on the landing foot
- **Now:** the sound plays at phase 0 and .5 (actor 77, scene 267). In the frames of Ash and Reed that is where the feet pass; the heel lands near frames 3 to 4 and 11 to 12. Others play at fixed volume however far away (scene 273, 298, 322).
- **Target:** play at phase .22 and .72. Keep the three floor voices (audio 68). Volume: normal walk .8, brisk 1, last step .5. Left and right foot differ by 4% in pitch. Others: guest .45, friend .35, companion .3, times `1 - distance/900`, never below .2 of that. Companions together make at most one step sound in 120 ms, or four detectives sound like a crowd. Rugs stay almost silent: crossing from stone to rug should be noticed.
- **Right when:** in slow motion the sound falls within 2 frames of the heel. Eyes shut, a tester can say when the hall rug starts.

## 4. Turning: through the views between
- **Now:** a quarter turn is instant, and a half turn shows a side for .07 s (actor 81-85). Speed swings through zero with no pause.
- **Target:** keep a heading, and take the view from it with 8° of slack at each border so it can't flicker. Pass through each neighbouring view: 45 ms each while walking (half turn .18 s), 60 ms standing (.24 s). Go the short way, and on an exact half turn go by the front, to show the face. Drop speed by angle, then recover in .15 s: up to 45° full speed, 90° 70%, 135° 45%, 180° 20%. A half turn swings on feet-together. Until eight views exist, use the same rule with four at 80 ms a view.
- **Right when:** reversing left to right reads as a person turning, not a picture flipping, and walking at 22° never flickers between views.

## 5. Camera: still unless it is needed
- **Now:** it chases every step with no dead zone (camera 123, 118). The look-ahead (.42 of speed) is beaten by the 16% pull towards the middle (`INWARD`). Measured at 390x844: walking right near the far wall, the detective is 46 px *ahead* of the view. After stopping, the view goes on 12 px, then drifts back 41 px, over 2.2 s. That is the swimming, and it moves things under the next tap.
- **Computer:** at 1440x900 only 63 px of the room's height is hidden. When less than 170 px is hidden on an axis, just map the detective's place in the room to the view's place, with no look-ahead. It will hardly move.
- **Phone, or zoomed in:** dead zone 60 px each side and 40 px up and down. After .4 s of walking one way, look 90 px ahead, built over .9 s, and use `INWARD` only when standing. One critically damped spring, .35 s. On stopping, finish within .4 s and **stay there**. Never come back to centre by itself. Keep the leaning-in, the doorway rule (camera 121) and the first look round a room.
- **Right when:** on a phone the view is still within .5 s of stopping, small steps don't move it, and more floor shows ahead of the walker than behind.

## 6. Arriving: turn, breathe, then look
- **Now:** speed is zeroed, the view is set, and the panel opens in the same frame (scene 224-227). At a door the detective freezes while the screen fades (scene 224, 57), and appears standing still on the other side.
- **Target:** settle (part 1), turn to the thing, wait .12 s, open. At most .45 s after the feet stop. With E or the prompt button, already standing: turn and .06 s, at most .25 s. A guest starts turning back .15 s after you do. Any new tap or key cancels the opening. **Doors:** keep walking through the .28 s fade, and on the far side start up to 56 px behind the arrival point and walk in during the fade-in, if that ground is free and outside the door's zone.
- **Care:** `arrived()` must still fire exactly once, or staged scenes (`stage.js`) and `gather()` hang.
- **Right when:** the detective is seen facing the object before every panel, and no tester says that panels feel slow.

## 7. Companions: a loose group, not a queue
- **Now:** they walk in the leader's exact line, 60 px apart (scene 293-296), all start, stop and look round together, pass through each other and the leader, and jump to their goal if stuck (scene 297).
- **Target:** places 78, 140 and 200 px behind, 26 px to alternate sides of the trail when that ground is free. Start .15, .30 and .45 s after the leader. Stop only at feet-together. Any two people stay 56 px apart across and 30 px in depth. If the leader comes back within 70 px, step 40 px aside. Turn to look at the leader .3 to .9 s after stopping, each at a different time. Up to 1.25 times the speed to catch up. If stuck for .5 s, find a path; only past 400 px fade out and in (.2 s). Never jump in sight.
- **Right when:** with four detectives, five laps of each room show no overlap longer than .3 s, no jump, and nobody blocking a doorway.

## 8. Tap marker: say where we are going
- **Now:** a ring appears where the finger was, for .52 s, and only on bare floor (input 47, scene 252). A tap on a door, guest or object shows nothing.
- **Target:** put the ring at the *end of the path*: it grows in .18 s, stays at 35% until arrival, then fades in .2 s. Only one at a time. For an object or guest the ring sits where you will stand, and the clue glint or door name brightens at once. With a held finger, one ring follows at 25%.
- **Right when:** after tapping the piano, a tester can point to where the detective will stop before they get there.

## 9. Speed: calm at the ends, brisk in the middle
- **Now:** everybody walks at 176 px/s, because the slowest stride already hits the upper limit (actor 21). Ash, Cole and Felix take 170 steps a minute and look as if they scuttle; a normal walk is about 115. Across the six rooms, 73 routes between doors and objects take 4.1 s in the middle and 7.2 s at the longest.
- **Target:** 150 px/s. On tapped routes over 450 px (53 of the 73), rise to 190 after the first .3 s and return to 150 for the last 110 px. Keys rise to 190 after 1 s one way. Tapping the same goal again on the way, or holding Shift, gives 210. No other double-tap gesture. Above 150, count the stride as up to 12% longer than drawn: about 7 px of slip in a step. The usual route takes 4.0 s and the longest 6.9 s, so it is calmer but no slower. The map already jumps between rooms.
- **Right when:** testers call the walk neither slow nor rushed after 20 minutes, and see no skating at closest zoom.

## 10. Lantern: the light swings, late
- **Now:** the light follows in x with a .07 s lag and not at all in y (actor 98). In the frames checked, the lantern is fixed to the hand and never swings.
- **Target:** lag .12 s both ways. While walking, sway 5 px across once a cycle and 2 px up and down twice. On stopping, swing on by 8 px and die away in about 1.2 s at 1.1 swings a second. The wall and floor light and the shadows of others move with it. Glide between the lamp positions of the views. Companions get the same at half size.
- **Right when:** after a stop, the pool of light rocks once or twice and rests. If a tester notices it before being asked, halve it.

## 11. Guests: a glance, not a turret
- **Now:** any guest within 185 px turns at once to follow you, and turns back past 230 (scene 274).
- **Target:** wait .25 to .6 s, then turn at 80 ms a view, at most 90° from their own pose. Turn fully only if you stand within 124 px for .5 s. Go back 1.5 s after you leave. Same timing for all three, or players will read it as a clue.
- **Right when:** walking quickly past gets a late half-turn, and stopping gets their face.

## 12. Shadows
- **Now:** a soft contact shadow is painted into every frame; leave it. The long one points away from the strongest light and jumps when another light wins (scene 277, actor 102).
- **Target:** ease its angle (short way round), length and strength over .25 s. Contact shadow never moves apart from the feet.
- **Right when:** crossing the hall slowly, no shadow jumps.

## 13. Idle life
- **Now:** breathing shows 12 pictures in 4.6 s from the front and 8 from the sides, and people blink (actor 88-90).
- **Target:** after 2.5 s standing near an object or guest on offer, turn one or two views towards it. Otherwise, every 9 to 16 s, turn one view, hold 1.4 s, turn back. Only one person in the room at a time. Fade .2 s between breathing pictures only if the steps show at closest zoom.
- **Right when:** left alone for a minute, the room looks inhabited and nobody fidgets.

## 14. Online friends
- **Now:** places arrive every 90 ms and are chased (scene 317-320). Measured: 30 px behind, speed wavering between 167 and 181, which is fine. They jump past 320 px and turn only once they stop.
- **Target:** the same start, stop, turns and sounds as everyone else. Show them 120 ms late, moving evenly between the last two places. Past 320 px fade out and in, .15 s each. `cleanPlace` (`src/net/online.js` 185) throws away any view but the four it knows, so teach it the new ones, or friends will freeze whenever they face a new way.
- **Right when:** on two phones side by side, a friend stops within .3 s and faces the same way.

## 15. Corners and reduced motion
- **Corners now:** the next point is taken 12 px early (actor 54), and easing rounds the rest. Only 19 of 73 routes have a corner and 5 turn more than 60°. **Target:** aim 40 px ahead along the path when `nav.clear` allows. Low value; do it last. **Right when:** nobody cuts through furniture.
- **Reduced motion now:** no look-ahead, frozen breathing, gentler zoom (camera 119, scene 131, 263). **Target:** keep steps, turns and sounds, which show what is happening. Turn off light sway, look-ahead, idle turns and ring growth. Dead zone 90 px. **Right when:** only people and the view that must follow them move.

## Try these first

| Number | Now | First guess | Why |
| --- | --- | --- | --- |
| Settle: time, distance | jump, 10 px | .16 to .30 s, up to 24 px | time to bring the back foot up |
| Start phase; time to full speed | any; .33 s | .08 or .58; .20 s | a foot moves in the first frame |
| Footfall phase | 0, .5 | .22, .72 | where the heel lands in the art |
| Turn, each 45° view | 0 | 45 ms walking, 60 standing | seen, but not waited for |
| Speed in a turn of 90°, 135°, 180° | 100% | 70, 45, 20% | weight |
| Pause before a panel; most in all | 0 | .12 s; .45 s | the look is the point; longer is lag |
| Walk, long way, hurry | 176 | 150, 190, 210 px/s | calm, with no longer crossings |
| Dead zone; look-ahead; spring | 0; 74 px; two eases | 60 x 40; 90 px; .35 s | about 37 CSS px on a phone |
| Companion places | 60, 120, 192 px | 78, 140, 200, 26 aside | shoulders are about 60 px wide |
| Light lag; sway; rest | .07 s; 0; 0 | .12 s; 5 px; 1.2 s | a hanging weight |

**Build order:** 1 to 3 together (they share the phase), then 4 and 6, then 5, then the rest.
**From `character-artist`, best while the eight views are being rendered:** keep feet-together on frames 0 and 8 and heels near 3.5 and 11.5 in every view; swing the lantern about 5° in the walk; give its position in each view (`LAMP`, actor 10); see if Ash, Cole and Felix can take a stride of about 130 units instead of 114.

## Deliberately not done
- **Dust:** too dark to see at this size, and it says "platform game". Same for wet footprints, which would look like a clue.
- **Vibration:** iPhones have none in Safari (`navigator.vibrate` is missing), and tricks that fake it can break at any update. Not worth it for Android alone.
- **Running, leaning or squashing the figure, or bobbing the camera with each step:** wrong for the tone, and the last can make people sick.
- **An on-screen joystick:** tap and held finger are enough.
- **Different speeds or guest reactions per person:** the choice of detective must not matter, and a jumpy guest would be a false clue.
