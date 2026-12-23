# Rules (owned by gameplay-designer)

Numbers, ledger text and resolvers are in `src/data/rules.js`; if the two files differ, that file wins. All numbers are guesses, balanced by enumeration, until playtested.

**What was wrong.** Theories were free, so nobody hesitated. Votes never touched the case. With two players the count named the betrayer. The ending hid the betrayals.

**The idea.** Every deal with the collector pays in marks and in a private, true fact, and it weakens the case. Nothing about anyone's vote is shown until the ending, so players must talk, bluff and guess.

## 1. Flow of a case

| Step | 1 player | 2 to 4 players |
| --- | --- | --- |
| Title | Continue (if a save exists), New case | same |
| Set-up | Pick a detective | Pick 2, 3 or 4, then a detective each. Seat order is pick order |
| Briefing | Read | Read aloud together |
| Letters | All four at once | One pass screen each. `dealLetters(n)`: 2 players hold letters 1+3 and 2+4; 3 hold 2, 1, 1; 4 hold one each |
| Rule card | `TEXT.ruleSolo`, `TEXT.harmRule` | `TEXT.rule`, `TEXT.harmRule` |
| Explore | No turns | Turns (section 2) |
| Vote 1, receipt | At 3 clues | same |
| Vote 2, confession | At 7 clues | same |
| Charge opens | At 9 clues | same |
| Vote 3, ferry | First time the charge is opened | same |
| Charge | Up to two (section 5) | same |
| Ending | Reveal (section 6) | same |

New case over an existing save asks once: "Start again? The case in progress will be lost." Buttons: "Start again", "Keep my case".

## 2. Turns (2 to 4 players)

- **Trigger:** the active detective takes 3 actions. An action is a new clue, a new question to a guest, or a solved puzzle.
- **Free:** walking, re-reading, a failed puzzle attempt, hints, private pages.
- **Result:** when the third action's panel is closed, show `TEXT.handOver` with one button, "I am {next}". A vote that is due runs first.
- **Options:** "End my turn" is always available, even with no action taken.
- **Shared:** clues and testimony go in the case book for everyone. Nobody ever loses a turn or leaves the game.
- **Others:** the other detectives follow into the room, so everyone's figure stays on screen.
- **Saved:** active seat, actions left.

## 3. Private screens

- **Trigger:** letters, votes, or "Private pages" in the menu.
- **Pass screen:** black, showing `TEXT.pass` and one button, `TEXT.passButton`. Nothing private is drawn behind it, and it makes the same sound every time.
- **Private pages** hold only the reader's own letters, own past choices, and own envelopes, under `TEXT.marksPrivate`. They never show a running debt. Closing returns to a black screen: "Pass the screen to {active}."
- **Hiding:** switching tab or app, or locking the phone, returns to the pass screen.
- **Solo:** no pass screens. Private pages open directly.

## 4. The Black Ledger

**Trigger:** `voteDue(found, votesDone, openingCharge)`. Wait until any panel, puzzle or conversation closes. Show `TEXT.interrupt` over the room for about 2 seconds, then the vote.

**Two inputs per player (it was four):**
1. "I am {name}".
2. Hold either choice for 0.7 seconds to seal. Both choices show their full note. Letting go early cancels.

Sealing goes straight to the next player's pass screen with "Your vote is sealed." After the last, `TEXT.allSealed`. The two choices swap sides by `voteOrder`, so a thumb's position tells nothing. Keyboard: arrow keys choose, Enter twice seals. The setting "Tap twice instead of holding" does the same for touch.

**Choices** (n = 2 to 4; marks are owed, so minus is good)

| Vote | Keep faith | Deal | Harm to case |
| --- | --- | --- | --- |
| Receipt | Everyone keeps: −2 each. Otherwise +1 | −2 always | 1 if anyone deals, 2 if everyone does |
| Confession | Exactly one other signs: −1. Otherwise +1 | Only signer: −3. Otherwise +1 | same |
| Ferry | Everyone waits: −2 each. One boards: +3. Several: 0 | Alone: marks so far cleared. Several: +2 | same |

| Solo | Refuse | Deal | Harm |
| --- | --- | --- | --- |
| Receipt | −1 | −4 | 2 |
| Confession | +1 | −1 | 1 |
| Ferry | −1 | −4 | 2 |

**Envelopes** (receipt and confession only, one for every player, `envelopeFor`)
- **Deal:** one wrong answer crossed out, "why" after the receipt and "how" after the confession. Never "who".
- **Keep:** a room that still holds something useful. This is weaker, but it costs the case nothing.
- Both are always true. Both kinds of voter get an envelope, so having one proves nothing. An unread one appears the next time its owner passes a private screen: at the start of their turn, in Private pages, or above the ferry choices. The owner taps "Close" to go on.
- No envelope holds anything the group needs. Every clue and proof stays open to everyone.

**What the table sees:** only `TEXT.allSealed`. No count, no range, no marks, no change to the case.

### Two players: who betrayed whom stays hidden

Everything Ash can see before the ending, by what the two of them chose:

| Ash | Reed | Screen says | Ash's envelope | Ash's page |
| --- | --- | --- | --- | --- |
| keep | keep | The book closes | a room | "You: Put it back" |
| keep | deal | The book closes | a room | "You: Put it back" |
| deal | keep | The book closes | a crossed-out answer | "You: Pocket it" |
| deal | deal | The book closes | a crossed-out answer | "You: Pocket it" |

Rows 1 and 2 are identical, and so are rows 3 and 4. Ash's view depends only on Ash's vote, so nothing can be worked out. This holds for all three votes and every player count. A hidden vote by the house was rejected: it would only blur the answer, and it would punish loyal tables.

**Build rule:** while the case is open, never call `resolveVote`, `resolveLedger` or `resolveEnding` for display, and never show `caseStrength().score`.

**Saved:** each vote and its envelope at the moment of sealing, before any animation. On reload, sealed seats are skipped and the next unsealed seat gets the pass screen.

## 5. Case strength and the charge

**Strength** runs 0 to 8: up to 6 for valid proofs found (two count for each question), plus 1 at 60% of all clues and 1 more at 85%. Taken off at the ending: ledger harm, 1 for using a second charge, up to 2 for solution hints. **5 or more after a perfect charge brings a confession; less brings an arrest.** While playing, show only `caseStrength().label`, which depends only on the number of clues.

**The charge**
- **Locked** below 9 clues: `TEXT.chargeLocked`. The tab never names or counts missing evidence.
- **Trigger:** "Name the killer", after the ferry vote. Players may leave and keep searching; only signing uses a charge.
- **Options:** one answer and one proof each for who, why and how. Proofs come only from clues found, all listed, and each may be used once. Then `TEXT.chargeSigner` and a name (solo skips the choice). Then hold to sign.
- **Perfect** (3 answers, 3 proofs): the case ends.
- **First charge not perfect:** `TEXT.chargeWrong`. It gives counts only. A proof counts only under a right answer. The accused answers no new questions; what they already said stays in the case book.
- **Same charge again:** refused with `TEXT.chargeSame`, at no cost.
- **Second charge not perfect:** arrest if the killer is right and at least 4 of the 6 parts hold. Otherwise the killer escapes.
- **Signer's marks:** −2 if perfect first time, −1 if perfect second time, +2 for each charge that fails. This is what makes a private fact worth keeping quiet about.
- **Saved:** the whole charge and its signer before the result is shown. A reload shows the result again and never gives the charge back.

**It can always end.** Nine clues can be found without opening any lock, signing needs only three clues, and two charges always end the case.

## 6. Ending reveal

`resolveEnding`, then `revealPages`. One page at a time, "Continue" between them, and saved, so a reload reopens the ending.

1. **Case:** `story.endings[ending]`.
2. **Three votes,** each on its own page: detective by detective, the choice turns over, then the line ("Ash pocketed the receipt. Reed put it back, and paid for it."), the marks, what each dealer was told and "Did Ash say so?", and whether the case suffered.
3. **What it cost:** why there was or wasn't a confession.
4. **The debts:** ledger, charge and dawn marks, the total, then who walks free.
5. **What happened:** the writer's account and any clues never found. Buttons: "New case", "Title".

**Marks at dawn, for everyone:** confession −1, arrest 0, escape +2.
**Who walks free:** everyone, if the total is 2 marks per player or less and the killer did not escape. Otherwise only the single lowest. A tie frees no one. Solo: 2 marks or fewer.

## 7. Pacing and hints

- No timer. The storm builds with progress: rain at the start, first thunder at vote 1, lights flicker at vote 2, and at 9 clues the tide line, `TEXT.chargeReady`.
- A hint is about the first unfound clue that isn't locked (`hintTarget`). Each press goes up one tier for that clue. Anyone may ask, and it is never an action.

| Tier | Button | Gives | Cost |
| --- | --- | --- | --- |
| 1 | A nudge | The room | Free |
| 2 | Where to look | The object | Free |
| 3 | Show me | What to do, and the object is marked | Strength −1, at most −2 in a case |

- The button glows after 4 minutes without a new clue. With every clue found it shows `HINT_CHARGE`. Hints never say who, why or how. Show the tier 3 cost before the press. Past −2, show `costPaid`.
- **Saved:** tier reached for each clue, and number of tier 3 hints.

## 8. Save (`blackmere-remake-v1`)

`seed` (made once per case), `ids`, `phase`, `activeSeat`, `actionsLeft`, `found`, `asked`, `solved`, `lettersRead`, `votes`, `envelopes` (each with `read`), `charges`, `hintTiers`, `solutionHints`, `endingPage`. Write after every change, and before showing any result. A determined player can edit browser storage; that is accepted.

## 9. Balance

Every ballot (8 per player) was run for 1 to 4 players against thin, middling and full cases, solved first time, second time, or lost.

**2 to 4 players, right on the first charge, every clue found:**

| Players | Ballots | All free | One free | None free | Confession | All keep | All deal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 64 | 36 | 27 | 1 | 42 | All free, confession | One free (the signer), arrest |
| 3 | 512 | 54 | 404 | 54 | 382 | All free, confession | One free (the signer), arrest |
| 4 | 4096 | 111 | 3193 | 792 | 3462 | All free, confession | One free (the signer), arrest |

- **No choice is always best** while the killer is caught: no ballot was best against every set of opponents, and in full cases each choice in each vote beat the other in some games. Only when two players lose the case entirely does dealing every time come out best, and nobody knows that when voting.
- **Loyalty has a price.** If everyone keeps faith and the first charge fails, a table lands just over the limit. One agreed signer in vote 2 fixes that, which is worth arguing about.
- **Known lean:** with 3 or 4 players and thin or middling evidence, dealing in votes 1 and 2 wins more often than keeping faith, because no confession is at stake. Players can't see their strength, but watch this in testing.

**Solo:**

| Case | Refuse all | One big deal | Take all |
| --- | --- | --- | --- |
| Full, first charge | Free, confession | Free, confession | Free, arrest |
| Middling, first charge | Free, confession | Free, arrest | Free, arrest |
| Full, second charge | Not free, confession | Free, confession | Free, arrest |
| Middling, second charge | Not free, confession | Not free, arrest | Free, arrest |
| Thin, first charge | Not free, arrest | Free, arrest | Free, arrest |

Freedom can be bought. The confession has to be earned.

## 10. Walk-through

| Point | 1 player | 2 players | 4 players |
| --- | --- | --- | --- |
| Clues 1 to 3 | Hall and study | Ash's whole turn | Ash's whole turn |
| Vote 1 | 1 input | 4 inputs | 8 inputs (was 16) |
| Clues 4 to 7 | Reads envelope, follows it | Reed 3, Ash 1; each opens an envelope and may lie | Reed, then the third seat |
| Vote 2 | Mostly about the case | Agree on one signer, or bluff | One of four should sign. Who? |
| Clues 8 to 9 | Charge opens | Ash | Third seat |
| Vote 3 and charge | Leave or wait | Who signs? −2 is at stake | Same, four ways |

Questions also use actions, so turns change hands more often than the clue counts suggest. Nobody waits longer than nine actions, and every vote, charge and argument involves the whole table.
