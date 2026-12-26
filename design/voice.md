# The narrator and the voices

The user asked (24 December 2026) for a narrator who tells the story from the start, gives the main point at each step, and reads letters and clues out.

## Who speaks
Every line is recorded beforehand with Kokoro 82M (open weights, Apache 2.0) and kept in `art/voice/` as small mono MP3 files.

| Who | Kokoro voice | Changes |
| --- | --- | --- |
| Narrator | `bm_george` | a little slower, one semitone lower |
| Felix | `bm_fable` | nearly as it comes |
| Vera | `bf_emma` | slower and slightly lower |
| Iris | `bf_isabella` | slightly higher |

Guests speak a little slower when shaken and a little faster when angry.

## What is spoken
The opening, letters, rules, a line for every room (different on each return), every clue, locked things, puzzle prompts and results, hints, conversations, staged moments, votes (never the choices), the questions of the charge, the verdict, the ending and the truth.

- Private letters and envelopes are read out only when a player has a screen of their own (alone or online), never on a shared one.
- Lines that hold a player's name are not spoken, because players choose their names.
- The narrator says only words that are already on the screen, so nothing is given away.
- One voice at a time: a new line takes the place of the old one, and closing a panel stops the reading. Music and weather sink while somebody speaks.
- The slider "Narrator and voices" in the settings turns it down or off. It never holds the game up: text and taps work as before.

## Code
`src/voice.js` finds a recording by who says it and the exact words, queues it and stops it. `src/audio.js` plays it (`speak`, `hush`). `src/ui/listen.js` is the button that reads something again. `src/data/recorded.js` lists the recordings and is written by the tool.

## After changing any words
A changed line is silent until it is recorded again, and `tests/voice.test.mjs` fails to say so.

    pip install kokoro-onnx soundfile sherpa-onnx
    node tools/voice/lines.mjs > /tmp/lines.json
    python tools/voice/speak.py /tmp/lines.json <folder with kokoro-v1.0.onnx and voices-v1.0.bin> .
    python tools/voice/check.py /tmp/lines.json . <folder with a sherpa-onnx Whisper model>
    python tools/live/lips.py /tmp/lines.json <folder with Rhubarb Lip Sync 1.14> .

The last one matches the lips of the living guests to the new recordings. `tests/live.test.mjs` fails if a line has none.

`lines.mjs` also says how written marks are read: 9:17 as "nine seventeen", £800 as "eight hundred pounds".
