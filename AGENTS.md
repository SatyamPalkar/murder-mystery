# Death at Blackmere

**This file contains spoilers, including who the killer is.**

Death at Blackmere (Nightfall Mysteries, Case No. 001) is a murder mystery web game for 1 to 4 players. Detectives walk through a dark 1930s manor, collect clues, question three guests, vote in the Black Ledger, and accuse a killer.

Live game: https://blackmere-case-7319.satyampalkar7.chatgpt.site/ (needs a ChatGPT sign-in)

## Goals

The owner has asked for two things:

1. Make the game more interesting.
2. Make the players proper human figures.

When a choice is unclear, pick what serves these two. Ask the owner before changing who did it, the setting, or the number of players.

## What we know

This comes from one full two-player playthrough and a quick look at solo mode on 2026-12-23. The source code had not been read when this file was written. Once it is here, trust the code over this file, and correct this file.

**Technical**
- The page is one HTML file of about 49 KB, including one inline script of about 34 KB, plus `manor.jpg`.
- Progress is saved in the browser under the localStorage key `blackmere32-v1`.
- Sound, phone layout, and games with 3 or 4 players have not been tested.

**Case**
- Victim: Edmund. He left his own recital at 9:12.
- Guests: Vera Vale, Felix Grey, Iris Bell. The killer is Felix.
- Evidence against Felix: a torn cuff with a silver zigzag, and a cloakroom book listing his jacket as "black silk, silver chevrons".
- Detectives include Ash and Reed. The third and fourth have placeholder names in the figure files.
- Places seen include the entrance hall, study, winter garden, and gallery.

**Keep these.** The room art, the writing, and the repeating-cough clue are the game's best parts.

**Weak spots, most important first**
1. The killer is too obvious. Only Felix fits the cuff, and only he can be asked "What happened to your sleeve?"
2. Accusing has no stakes. Wrong theories are free and return hints, and the Accuse tab lists the key evidence from the start.
3. The Black Ledger votes never affect the case. With two players, the count also reveals who betrayed whom.
4. The ending shows each player's debt but not the betrayals behind it.
5. The story has gaps. The gallery is described as a flight above the study but is reached through the winter garden. Edmund's body is never shown in the study. Nobody explains why he left at 9:12.
6. Guests look almost the same as the player, and their answers ignore the evidence found.

## Agents

The definitions are in `.claude/agents/`.

| Agent | Owns | Hands over |
| :- | :- | :- |
| `mystery-writer` | Clues, suspects, dialogue, endings | `design/mystery.md` |
| `gameplay-designer` | Rules, stakes, the Black Ledger, pacing, player counts | `design/gameplay.md` |
| `character-artist` | Figures, portraits, animation, visual style | Art files and `design/art.md` |
| `game-engineer` | The game's HTML, CSS, JavaScript, and saves | Working code |
| `playtester` | Playing the game and reporting problems | `design/playtest.md` |

Each file in `design/` is created the first time it is needed. Only its owner edits it.

## How work moves

The main session passes work between agents. An agent that needs something from another says so in its final report.

1. **Design.** `mystery-writer` decides what is true and what each clue proves. `gameplay-designer` decides when players get it and what it costs them.
2. **Art.** `character-artist` makes any visuals the design needs. This can run alongside design.
3. **Build.** `game-engineer` is the only agent that edits the game's code, so two agents never change that one file at once.
4. **Test.** `playtester` plays the result. Bugs go to `game-engineer`, and design problems go to the agent that owns them.

Skip steps a task doesn't need. A typo needs only `game-engineer`, and a walking glitch needs only `character-artist` and `game-engineer`.

If two agents disagree, the mystery must stay fair and solvable first, then be fun, then look good.

End every report with: what changed, what was checked, what is still unknown, and who should act next.

## Rules for everyone

- Back up `blackmere32-v1` before playing in the owner's browser, and restore it afterwards. They may have a game in progress.
- Work on a local copy. Publish to the live site only when the owner asks.
- Never invent how the code works. If the source isn't in the folder, say so and stop at a design.
- Keep the game running as a static page with no build step or new dependencies, unless the owner agrees.
- Say plainly what was not tested.

## Figures

A first set of human figures exists: `figures/figures.js`, with a preview page in `figures/index.html`. It covers four detectives and three guests, with front, back, and side views and a walk cycle. Build on it instead of starting again. If the folder isn't here, ask the owner for it.
