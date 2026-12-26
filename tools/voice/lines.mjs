// Every line the game can say aloud, with who says it and how it is to be pronounced. Run: node tools/voice/lines.mjs > lines.json
import * as story from '../../src/data/story.js';
import { VOTES, TEXT, NUMBERS, HINT_TIERS, HINT_CHARGE, hintText, fill, revealPages } from '../../src/data/rules.js';
import { idOf } from '../../src/voice.js';

const lines = new Map();
/** who: narrator, vera, felix or iris. mood changes the pace a little. */
const add = (who, text, mood = 'calm') => { if (text) lines.set(idOf(who, text), { id: idOf(who, text), who, mood, text, say: spoken(text) }); };
const NAME = 'Ash'; // lines that hold a player's name cannot be recorded, because players choose their own
const narrator = (...texts) => texts.flat().filter(t => t && !t.includes(NAME)).forEach(t => add('narrator', t));

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const count = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
const NUMERALS = { I: 'one', II: 'two', III: 'three', IV: 'four' };
/** Written marks turned into what a reader would say. */
export function spoken(text) {
  return text
    .replace(/£(\d),000/g, (_, n) => `${count(+n)} thousand pounds`).replace(/£(\d)00/g, (_, n) => `${count(+n)} hundred pounds`)
    .replace(/\b(\d{1,2}):(\d\d)\b/g, (_, h, m) => `${count(+h)} ${+m === 0 ? 'o’clock' : +m < 10 ? `oh ${count(+m)}` : count(+m)}`)
    .replace(/(\d) o’clock/g, (_, h) => `${count(+h)} o’clock`)
    .replace('9 May', 'the ninth of May').replace('Play E, G, C, D', 'Play E; G; C; D')
    .replace(/\b(I|II|III|IV) · ([A-G])\b/g, (_, n, note) => `${NUMERALS[n]}, ${note}`)
    .replace('I, II, III, IV.', 'One, two, three, four.')
    .replace('“I. Bell”', '“I Bell”').replace('set to ON', 'set to on')
    .replace(/[“”]/g, '"').replace(/’/g, '\'');
}

export function all() {
  lines.clear();
  narrator(story.title.tagline);
  const { hall, shot, door, storm, things, lie, note } = story.prologue;
  narrator(hall.tell, shot.tell, door.tell, door.asides.map(a => a.text), door.open, storm.tell, storm.wedged, storm.over, storm.all, things.flatMap(t => [t.saved, t.lost]), lie.arrives, lie.not, note.tell, note.each, note.text, note.after);
  for (const l of [...lie.says, ...lie.caught]) add(l.speaker || 'narrator', l.text, l.expr);
  for (const t of [...things, ...lie.others]) add(lie.guest, t.vera, 'calm');
  for (const d of story.detectives) narrator(d.background, d.stake);
  narrator(story.letters.map(l => l.text), TEXT.lettersFound, TEXT.ledgerOpens, TEXT.ruleSolo, TEXT.harmRule, [2, 3, 4].map(n => fill(TEXT.rule, { target: NUMBERS.freeMarksPerPlayer * n })));
  for (const r of story.rooms) narrator(r.first, r.later, r.again);
  for (const c of story.clues) narrator(c.text, c.shown, HINT_TIERS.map(t => hintText(c, t.tier)), fill(TEXT.pointerDone, { clue: c.title }));
  narrator(HINT_CHARGE);
  for (const p of story.puzzles) narrator(p.prompt, p.locked, p.wrong, p.solved, (p.options || []).map(o => o.text));
  for (const g of story.guests) {
    narrator(g.role);
    for (const [mood, text] of Object.entries(g.greeting)) add(g.id, text, mood);
    for (const q of g.questions) { narrator(q.once); for (const a of [...q.answer, ...(q.after?.answer || [])]) add(g.id, a.text, a.expr); }
    for (const text of [...story.barks[g.id].early, ...story.barks[g.id].late]) add(g.id, text, 'guarded');
    for (const a of [g.accused, ...g.default]) add(g.id, a.text, a.expr);
    for (const by of Object.values(story.confront)) for (const a of [by[g.id], by[g.id]?.after]) if (a) add(g.id, a.text, a.expr);
  }
  const beats = list => list.forEach(b => { add(b.speaker || 'narrator', b.text, b.expr); narrator(b.without?.text); });
  for (const e of story.events) beats(e.beats);
  for (const e of Object.values(story.endings)) beats(e.beats);
  narrator(story.accusation.opening, ['who', 'why', 'how'].map(k => story.accusation[k].question));
  narrator(TEXT.interrupt, TEXT.allSealed, TEXT.lastVote, TEXT.lastVoteSolo, TEXT.sealed, TEXT.tide, TEXT.chargeReady);
  for (const v of Object.values(VOTES)) narrator(v.intro, v.solo.intro);
  for (const c of [...story.accusation.why.choices, ...story.accusation.how.choices]) narrator(fill(TEXT.strike, { choice: c.text }));
  for (const r of story.rooms) narrator(fill(TEXT.pointer, { room: r.name.toLowerCase() }), fill(TEXT.pointer, { room: r.name }));
  for (const verdict of [TEXT.verdictMost, TEXT.verdictSome, TEXT.verdictLittle]) narrator(fill(TEXT.chargeWrong, { verdict }));
  for (const n of [1, 2]) for (const ending of ['confession', 'escape', 'arrest']) for (const perfect of [true, false]) for (const final of [0, 99]) for (const vote of ['keep', 'deal']) for (const harm of [0, 1])
    for (const fates of [['alone', 'owned'], ['owned', 'owned'], ['together', 'together']]) {
      const ids = story.detectives.slice(0, n).map(d => d.id), each = v => Object.fromEntries(ids.map(i => [i, v]));
      const rounds = Object.keys(VOTES).map(roundId => ({ roundId, votes: each(vote), dealers: vote === 'deal' ? ids : [], keepers: vote === 'keep' ? ids : [], delta: each(0), debts: each(6), harm }));
      const pages = revealPages({ ending, debts: each(3), fate: Object.fromEntries(ids.map((id, i) => [id, fates[i]])), signed: each(0), total: 9, target: 2 * n, endingMarks: 0, last: { perfect }, ledger: { rounds, debts: each(3) }, strength: { final, ledgerHarm: 0, needed: NUMBERS.confessionStrength } }, each(NAME));
      for (const p of pages) if (p.kind === 'vote') narrator(p.line, p.cost); else narrator(p.kind === 'cost' ? p.line : p.aloud);
    }
  narrator(story.truth.map(t => `${t.time}. ${t.text}`));
  return [...lines.values()];
}
if (process.argv[1]?.endsWith('lines.mjs')) console.log(JSON.stringify(all(), null, 1));
