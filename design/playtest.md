# Playtest notes (owned by playtester)

**Contains spoilers.**

## Session 2, 2026-12-23: movement, furniture, zoom

**Setup.** A copy of the new walking code, Chrome driven by script with the clock stepped by hand. Every room, 1 to 4 detectives, a computer, a tablet and phones upright and sideways, and online for 2 and 4. The session was cut short before the notes were written, so these are taken from its logs by the engineer. Not tested: real phones, and sound by ear.

**Passed.** In 132 walks through the six rooms nobody left the floor, nobody jumped and nobody got stuck. Every clue, guest and open door could be reached by tap, and panels opened .13 to .20 s after the feet stopped. The view came to rest within .45 s of a stop. Detectives walk out as a room fades and walk in to the next. The gathering in the hall, a guest leaving, everyone going back and passing the lantern all finish. Walking is the same at 20, 30, 60 and 120 pictures a second.

**Found, and fixed the same day**
1. **E did nothing while a walking key was held** (major). The held key counted as a change of mind and called off the panel. Only a new press does now.
2. **Companions fidgeted** (minor). When the leader stepped 70 px to and fro, they walked up to 255 px. They now stay until the leader is 90 px away.
3. **Online, a friend sometimes stopped and set off again** when messages came unevenly (minor, 3 to 4 times in 7 walks). Each message now says whether the detective is still walking.

**Left as it is.** Two companions sometimes cross in front of each other for up to .6 s on the move (5 times in 132 walks).

## Session 1, 2026-12-23

**Setup.** Local copy, Chrome driven by a script with software drawing, so nothing here is about speed or frame rate. Sound was not heard. Four runs:
1. Solo, 1440x900, title to the confession ending (two charges).
2. Two players, 1024x768 touch, title to the arrest ending, one deal taken in each vote.
3. Phone, 390x844 touch, opening to 6 clues, then every doorway.
4. Detective: main suspect after each clue, noted during runs 1 and 2.

I already know the solution, so remarks on difficulty are opinion. Screenshots are in `/tmp/pt/`, which is temporary.

**Verdict.** Not ready to hand to new players yet, but close. The rooms, writing and puzzles are very good and nothing crashed. What stops people is doors hidden under buttons, a vote whose wording reads backwards, and a killer who is given away by his costume and then confirmed by the first charge.

## Problems, worst first

### 1. Phone: three doors cannot be tapped. BLOCKER. game-engineer
- **Steps:** at 390x844, stand in the study and tap the doorway to the entrance hall. The name pill ("Wren") sits on top of it. The same happens from the gallery to the hall and from the hall to the cloakroom. Three taps each, no result. In the study I also tapped just above the pill: the detective walked down, but did not leave and no "Go to" button appeared.
- **Expected:** tapping a door goes through it.
- **Note:** the map still works, but only to rooms already seen, so a new player may never reach the cloakroom. Tapping floor beside the pill did get out of the study once.
- **Fix:** let taps pass through the pill (`pointer-events: none` when solo, or on everything but its button), move it to the bottom left, and raise the lowest camera position so bottom doors sit above the buttons.
- **Shots:** `s3-20-now.png`, `s3-37-d-study-hall.png`, `s3-38-d-gallery-hall.png`, `s3-40-d-hall-cloakroom.png`

### 2. From 9 clues, the gold charge button covers the bottom doors on every screen. MAJOR. game-engineer
- **Steps:** 1440x900, 9 clues, in the gallery. Click the "Entrance hall" doorway. The click lands on "You have enough to name a killer." and starts the last ferry vote, which cannot be cancelled. Seen in two separate games.
- **Expected:** a door is a door, and the last vote never starts by accident.
- **Fix:** move the button to the top bar or bottom right, label it "Name the killer", and ask once before the ferry vote: "This calls the last vote. Go on?"
- **Shots:** `s1-72-gdoor.png`, `s1-73-gdoor2.png`

### 3. "You lose 4 marks" is good news, and nobody will read it that way. MAJOR. gameplay-designer
- **Steps:** find 3 clues and read the first vote. "Put it back: you lose 1 mark. Pocket it: you lose 4 marks."
- **Expected:** a first-timer knows which is the temptation. Marks are debt, but "lose" and "gain" sound like points, so the deal looks like the punishment. The rule card never says how marks go down.
- **Fix:** always say debt: "Your debt falls by 4" and "Your debt rises by 1". Add to the rule card: "Marks are what you owe. Fewer is better."
- **Shots:** `s1-16-vote.png`, `s2-11-vote.png`

### 4. With two or more players, the vote does not say that dealing hurts the case. MAJOR. gameplay-designer
- **Steps:** two players, first vote. "Pocket it: you lose 2 marks, whatever the others do." The solo version says "The case against the killer weakens". The group version leaves it out, in all three votes.
- **Expected:** both prices are visible. As written, pocketing is never worse than putting it back and sometimes better, so there is no dilemma on screen.
- **Fix:** add "The case weakens." to every group deal.
- **Shots:** `s2-11-vote.png`, `s2-36-vote2.png`, `s2-41-ferry2.png`

### 5. Felix wears the evidence. MAJOR. character-artist, with mystery-writer
- **Steps:** find the torn silk ("one silver thread", second clue), then walk into the music room. Felix's visible cuff has a bright silver zigzag, the brightest thing on him in a dim room. It shows again beside him in every conversation.
- **Expected:** the link comes from the valet's book and questions. Vera's black dress shows only gold trim, so nothing on her competes.
- **Fix:** make the chevrons thin and dark until the valet's book is found, or tuck both cuffs away. Give Vera a visible bit of silver on black too.
- **Shots:** `s1-22-music.png`, `s1-24-questions.png`

### 6. The first failed charge confirms the whole solution. MAJOR. gameplay-designer
- **Steps:** at 11 clues, without having seen the cloakroom or asked Iris anything, charge Felix, relief money, record, with one weak proof. The screen says "3 of your 3 answers hold. 2 of your 3 proofs hold."
- **Expected:** doubt remains. Here the mystery is over and only a proof swap is left. The heading "The charge does not hold" also contradicts "3 of 3 hold".
- **Fix:** give one combined count ("5 of the 6 parts hold"), or words only ("Nearly. Something in it would not stand up in court").
- **Shot:** `s1-53-verdict.png`

### 7. "You have enough to name a killer" can be false. MAJOR. gameplay-designer
- **Steps:** solo, 9 clues from the hall, music room, garden and gallery plus the body and silk. The message appears, yet none of the three accepted proofs for "why" had been found, so a perfect charge was impossible. With two players it appeared with the garden and gallery unseen and two guests never met.
- **Expected:** the game does not invite a charge that must fail.
- **Fix:** say "You may name a killer now, or keep looking." Better, also require at least four rooms seen and all three guests questioned.
- **Shots:** `s1-43-nine.png`, `s2-39-nine.png`

### 8. Two players can finish having seen about half the game. MAJOR. gameplay-designer
- **Steps:** study (body, silk, envelope, box), cloakroom (book, wrap, box), music room (gramophone, running order), then charge. Correct first time with 9 clues, never entering the garden or gallery and never speaking to Vera or Felix.
- **Expected:** the best scenes (the cough, the glass plates, the music stopping) are hard to miss. All of them were missed.
- **Fix:** the gate in problem 7 also fixes this.

### 9. Faces go ghostly whenever a gesture is described. MAJOR. game-engineer
- **Steps:** ask Felix where he was, or Vera about her husband. As the line "He smiles with great ease" shows, his portrait drops to half opacity and half brightness and the room shows through. The cause is `.stage-cast.narrating` in `style.css`. The baked portraits themselves are solid.
- **Expected:** this is the moment to look at the face.
- **Fix:** in conversations keep opacity at 1 and dim to about 85% brightness at most. Fade only for narration about something else.
- **Shots:** `s3-25-talk2.png`, `tests/shots/talking-03.jpg`

### 10. The speech panel hides the people talking. MAJOR. game-engineer
- **Steps:** talk to anyone. At 1440x900 the panel covers the detective's head. At 1024x768 it covers Iris completely and half of Reed.
- **Expected:** the two people stand clear of the panel.
- **Fix:** aim the conversation camera so both figures sit between portrait and panel, or hide the room figures while a portrait is up.
- **Shots:** `s1-24-questions.png`, `s2-25-iris.png`, `s2-26-tired.png`

### 11. Rooms open on carpet, and the way to go is out of sight. MAJOR. game-engineer
- **Steps:** start a case at any size. The goal is "The shot came from the study. Start there." but the study door is off screen and only "Gallery" is labelled. On entering the study you see a rug: no desk, no body, although the caption says "the host is on the floor".
- **Expected:** the first goal and the body are visible without guessing.
- **Fix:** on a first visit, start the camera on the room's key object, then ease back to the detective. Show door names at the screen edge with an arrow. Zoom out about 15% on large screens.
- **Shots:** `s1-10-hall.png`, `s1-12-study.png`, `s3-08-study.png`

### 12. Envelopes spoil secrets. MAJOR. gameplay-designer, with mystery-writer
- **Steps:** pocket the receipt at 3 clues. In both games where I did, the envelope crossed out "To end three years of playing in secret". That tells the reader that somebody has been playing in secret before any guest has said so.
- **Expected:** a private fact narrows the case without revealing backstory.
- **Fix:** never cross out that answer until a guest has explained the hand, or reword it as "For fame". The insurance answer is safer early.
- **Shots:** `s3-14-env.png`, `s2-28-ashenv.png`

### 13. The killer is clear by about clue 6. MAJOR. mystery-writer
- See the suspect log below. In the music room Felix says he played through the shot. The gramophone and the unbroken pollen, both within a few steps, prove him wrong at once.
- **Expected:** the alibi stands for a while.
- **Fix:** open the pollen clue only after Felix's alibi and one other guest's account, or after vote 1. Give Vera or Iris a stronger false trail early, such as the insurance reminder in the study.

### 14. "Everyone else, look away" appears before pages everyone should see. MINOR. game-engineer
- **Steps:** with two players, it appears before the shared rule card and again before the shared charge page. After Reed seals the last vote, Reed is also asked to pass the screen to Reed.
- **Fix:** for shared pages: "Everyone may look. Reed holds the lantern." Skip the page if that player already has the screen.
- **Shot:** `s2-42-charge2p.png`

### 15. The guest portraits look like waxworks. MINOR, but it is one of the owner's two goals. character-artist
- Large flat cheeks, heavy sharp shadows on the neck, a hard hairline like a cap, long necks. Vera and Iris look alike in the charge screen and on the glass plates. The room figures are much better and look like another game.
- **Fix:** soften the hairline and neck shadow, shorten necks, narrow the jaw shading, and give Vera a different hair shape and face from Iris.
- **Shots:** `s1-23-felix.png`, `s1-40-cough.png`, `s2-25-iris.png`, `s1-46-plate8.png`

### 16. Family silver looks like proof of "why" and is refused. MINOR. mystery-writer
- **Steps:** prove "To hide who took the relief money" with the silver slip reading "£800, to the Harbour Relief Fund". It fails and costs a charge.
- **Fix:** accept it, or make the text show clearly that it proves only that Edmund was repaying.

### 17. The charge page asks you to pick proof from titles alone. MINOR. game-engineer
- "The running order" and "Vera's box" mean little an hour later, and reading them again means closing the page.
- **Fix:** show the case book's short note when a proof is chosen.
- **Shots:** `s1-50-why.png`, `s2-44-sign.png`

### 18. Close-ups do not show what the words describe. MINOR. character-artist or game-engineer
- Wet galoshes: only a sofa. Pollen: clean keys. Running order: ordinary sheet music. The cough: floor tiles.
- **Fix:** add small overlays in the close-ups, as was done well for the body and Vera's wrap.
- **Shots:** `s1-36-shoes.png`, `s1-31-piano_keys.png`, `s1-29-programme.png`

### 19. The big accusation and the endings have no people in the room. MINOR. game-engineer
- "You ask them all into the hall" appears over whichever room you are in. The endings play over an empty hall with one bust at a time.
- **Fix:** move everyone to the hall and stand all three guests and the detectives there.
- **Shots:** `s1-48-charge.png`, `s1-70-conf.png`, `s2-46-end.png`

### 20. A loyal solo player still loses. MINOR (opinion). gameplay-designer
- I refused every deal, named the right killer, missed one proof on the first charge, got the confession, and read "Owned by the collector" (5 marks). In the two-player game one of the two took the deal in every vote, and both "walk free".
- **Fix:** let a confession clear 3 marks when alone, and make the arrest page say what was lost.
- **Shots:** `s1-71-fin.png`, `s2-51-end.png`

## Suspect log

| Clue, in the order met (solo) | Main suspect | How sure |
| --- | --- | --- |
| 1 Edmund's body | nobody | - |
| 2 Torn silk | nobody yet | - |
| 3 The clock | nobody | - |
| (enter music room) | **Felix**, from his silver cuff | half |
| (Felix: "You heard me yourself") | Felix, protesting too much | half |
| 4 Gramophone, hot and on repeat | Felix | likely |
| 5 Running order | Felix | likely |
| 6 Pollen on the keys | **Felix, his alibi is false** | near certain |
| 7 Muddy prints, 8 galoshes with pollen | Felix | certain |
| 9 The cough, 10 silver, 11 plate 8 | Felix, both women cleared | proved |

By the other route (two players, cloakroom first) it is better: the valet's book leaves Vera or Felix evenly, and Vera's forty tassels then clear her. That is a fair, satisfying step. Without the visible cuff it would be the high point of the case.

## What worked (please keep)

- The rooms, light and rain, and small figures with good feet, shadows and scale in all six rooms. Furniture passes in front of people correctly.
- The writing, above all the guests' answers and the music stopping when you lift the needle.
- Splitting the box numbers between two players' letters: it makes people talk.
- The dispatch box, glass plates and piano screens. The body under the sheet.
- Privacy: nothing private showed before "I am...", sealing gives no clue to the vote, and the choices swap sides.
- The ending, turning over each vote with "Did Ash say so?".
- Text was readable at all three sizes. Smallest on phone: the goal line under the room name.

## Not tested

Sound and music, real speed and smoothness, real phones, 3 and 4 players, the escape and wrong-person endings, hints past the second step, settings, the piano solution, phone play past 6 clues except doors and the 9-clue screen, whole games on phone, and how long a real first game takes. Difficulty needs a real person who does not know the answer.
