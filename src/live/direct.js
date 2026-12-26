// Says how a line is played: when the guest looks away, nods, breathes in, or lifts a hand. Most of it comes from the words
// themselves; the lines that matter most are written out by hand below.

const SHAPES = { p: 'PP', f: 'FF', t: 'TH', d: 'DD', k: 'kk', c: 'CH', s: 'SS', n: 'nn', r: 'RR', a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', x: 'E', h: 'kk' };
/** Unpacks what tools/live/lips.py heard: [[from, to, shape, how strongly]], the silences, and the whole length. */
export function unpack(text = '') {
  const shapes = [], rests = []; let t = 0;
  for (let i = 0; i < text.length; i += 2) {
    const c = text[i], end = t + (text.charCodeAt(i + 1) - 35) / 100;
    if (c === '_') { if (rests.at(-1)?.[1] === t) rests.at(-1)[1] = end; else rests.push([t, end]); } else shapes.push([t, end, SHAPES[c], c === 'x' || c === 'h' ? .45 : 1]);
    t = end;
  }
  return { shapes, rests: rests.filter(([a, b]) => a > .05 && b - a > .07 && b < t - .02), dur: t };
}

/** Where in the recording each letter falls. The pauses in the words are matched to the silences that were heard. */
export function timing(text, rests, dur) {
  const marks = [[0, 0]], free = [...rests];
  for (const m of text.matchAll(/[.,;:?!](?=\s)/g)) {
    const [i0, t0] = marks.at(-1), guess = t0 + (m.index - i0) / Math.max(1, text.length - i0) * (dur - t0);
    const near = free.filter(([a]) => a > t0 + .1 && Math.abs(a - guess) < Math.max(.5, dur * .14)).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]) + (Math.abs(p[0] - guess) - Math.abs(q[0] - guess)) * .4)[0];
    if (!near) continue;
    marks.push([m.index, near[0]], [m.index + 2, near[1]]);
    while (free.length && free[0][0] <= near[0]) free.shift();
  }
  marks.push([text.length, dur]);
  return i => { const k = Math.max(1, marks.findIndex(m => m[0] >= i)), [a, s] = marks[k - 1], [b, e] = marks[k]; return b === a ? s : s + (i - a) / (b - a) * (e - s); };
}

/** The same line is always played the same way. */
function dice(text) { let a = 7; for (const c of text) a = Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// What each of them does with their hands. A movement is a recorded one; a pose is held. How likely each is, by mood.
const HABITS = {
  vera: { calm: [['talk', 2], ['easy', 3], ['sure', 2], ['offer', 1], [null, 2]], guarded: [[null, 4], ['own', 2], ['sure', 2]], shaken: [['own', 3], ['breast', 3], ['sad', 2], [null, 1]], angry: [['angry', 5], ['low', 2]] },
  felix: { calm: [['easy', 4], ['talk', 3], ['talk2', 2], ['offer', 2], ['own', 1], ['breast', 1]], guarded: [['own', 3], ['talk2', 2], [null, 2]], shaken: [['nervous', 4], ['sad', 2], ['breast', 1], ['own', 2]], angry: [['angry', 5], ['low', 1]] },
  iris: { calm: [['talk', 2], ['talk2', 2], [null, 3], ['own', 1]], guarded: [[null, 3], ['own', 3], ['nervous', 1]], shaken: [['breast', 3], ['sad', 2], ['nervous', 2], ['own', 1]], angry: [['angry', 3], ['low', 2], ['sure', 2]] },
};
const HELD = new Set(['own', 'breast', 'offer', 'low']);
const WRY = { vera: .6, felix: .7, iris: .15 }; // how often a calm line ends on half a smile
const PAST = /\b(nine|eight|seven|ten|Sunday|Monday|Tuesday|Thursday|October|March|September|winters?|years?|once|afternoon|dinner|remember|last|had|was|were)\b/;
const SAD = /\b(Edmund|husband|Tom|Mr Vale|he|him|his)\b/;

/** The cues of a line: [[seconds, what happens]]. See `cue` in perform.js. */
export function direct(id, { text, expr = 'calm' }, { rests, dur }) {
  const when = timing(text, rests, dur), at = (word, from = 0) => { const i = text.indexOf(word, from); return i < 0 ? null : when(i); };
  const known = SCENES.find(s => s.who === id && text.startsWith(s.says));
  if (known) return known.cues.map(([on, does]) => [typeof on === 'number' ? on : at(on.replace(/^[<>]/, '')) + (on[0] === '<' ? -.35 : on[0] === '>' ? .3 : 0), does]).sort((a, b) => a[0] - b[0]);

  const roll = dice(id + text), one = list => { let n = roll() * list.reduce((s, x) => s + x[1], 0); return list.find(x => (n -= x[1]) <= 0)[0]; }, cues = [], say = (t, c) => cues.push([t, c]);
  const clauses = []; { let from = 0; for (const m of text.matchAll(/[.,;:?!]+[”"’']?(\s|$)/g)) { const to = m.index + m[0].length; if (to - from > 5) { clauses.push({ from, to, end: m[0][0], words: text.slice(from, to) }); from = to; } } if (from < text.length - 2) clauses.push({ from, to: text.length, end: '.', words: text.slice(from) }); }
  const side = roll() < .5 ? 1 : -1, final = clauses.length - 1, long = dur > 2.4;
  const before = expr === 'calm' ? (PAST.test(clauses[0].words) && long ? 'recalling' : 'calm') : expr;

  // ---- before the first word
  const turnsAway = long && (expr === 'shaken' ? roll() < .7 : expr === 'guarded' ? roll() < .55 : before === 'recalling' && roll() < .7);
  say(-.35, { mood: before, look: turnsAway ? (expr === 'calm' ? 'recall' : expr === 'shaken' ? 'down' : 'aside') : 'you', tilt: side * (2 + roll() * 3), breathe: long ? 1 : .5, brow: expr === 'angry' ? 0 : .3, lean: 0, push: 0, chin: expr === 'shaken' ? -3 : expr === 'angry' ? -2 : 0 });

  // ---- clause by clause
  clauses.forEach((c, i) => {
    const t = when(c.from), end = when(c.to), last = i === final, asks = c.end === '?';
    if (i === 0 && turnsAway) say(Math.min(end - .15, t + Math.max(.5, (end - t) * .65)), { look: 'you', mood: expr });
    else if (i > 0) {
      const away = !last && roll() < .5 && end - t > .9;
      if (away) { say(t - .05, { look: SAD.test(c.words) && expr === 'shaken' ? 'down' : PAST.test(c.words) ? 'recall' : side > 0 ? 'aside' : 'away' }); say(t + (end - t) * .7, { look: 'you' }); }
      else say(t - .1, { look: 'you', tilt: -side * (1 + roll() * 4) * (i % 2 ? 1 : -1) });
      if (/[.?!]/.test(clauses[i - 1].end)) say(t - .25, { breathe: .7, blink: roll() < .5 ? 1 : 0 });
    }
    say(t + Math.min(.22, (end - t) * .3), { nod: (expr === 'angry' ? 6 : 3) + roll() * 2.5 });
    if (end - t > 1.5) say(t + (end - t) * .62, { nod: 2 + roll() * 3, brow: roll() < .5 ? .35 : 0 });
    if (asks) say(t + (end - t) * .45, { brow: .7, tilt: side * 6, push: .06, look: 'you' });
    if (c.end === '!') say(t + .1, { push: .12, nod: 5, look: 'you' });
    if (last && i > 0 && expr === 'calm' && roll() < WRY[id]) say(t - .05, { mood: id === 'vera' && roll() < .4 ? 'proud' : 'wry', brow: .35 });
    if (last && expr === 'shaken') say(end + .05, roll() < .5 ? { look: 'down', swallow: 1 } : { slow: 1, breathe: .8 });
    if (last && expr === 'angry') say(t + .1, { push: .14, lean: 4, hold: 1.4 });
  });
  // ---- people they name
  for (const m of text.matchAll(/\b(Vera|Iris|Felix|Mrs Vale)\b/g)) if (roll() < .6) { const t = when(m.index); say(t - .05, { look: 'others' }); say(t + .75, { look: 'you' }); }

  // ---- the hands
  if (dur > 1.5) {
    const does = one(HABITS[id][expr]), t = expr === 'shaken' ? .3 : -.1 + roll() * .4;
    if (does && HELD.has(does)) {
      say(t, { hands: does, took: expr === 'angry' ? .55 : .95 });
      if (does === 'own' && dur > 3) { say(t + 1.3, { hands: 'own2', took: .6 }); say(t + 2.0, { hands: 'own3', took: .6 }); }
      if (does === 'own' && roll() < .5) say(t + .1, { look: 'own' });
      if (does === 'own') say(t + .9, { look: 'you' });
    } else if (does) say(t, { move: [does, roll(), expr === 'angry' ? 1.15 : .95 + roll() * .15] });
    if (does && expr !== 'shaken') say(Math.max(t + 1.4, dur - .35), { hands: 'rest', took: 1 });
  } else if (/\?$/.test(text) && roll() < .6 && dur > .9) say(0, { move: ['shrug', 0, 1.2] });
  return cues.sort((a, b) => a[0] - b[0]);
}

// ------------------------------------------------------------------------------------------------- played by hand
// A cue comes at a number of seconds, or at a word: '<word' a little before it, '>word' a little after.
export const SCENES = [
  // the opening: she is lying, and then she is caught
  { who: 'vera', says: 'No. Do not tell me.', cues: [[-.4, { mood: 'shaken', look: 'away', breathe: 1.3, tilt: -3 }], ['<Do', { look: 'you', hands: 'breast', took: .8 }], ['Do', { nod: 4 }], ['<I can', { look: 'down', slow: 1 }], ['>hand', { swallow: 1 }]] },
  { who: 'vera', says: 'You will want to know whether', cues: [[-.35, { mood: 'calm', look: 'you', brow: .5, breathe: 1, tilt: 3 }], ['know', { nod: 4, move: ['easy', 0, 1.05] }], ['<We were', { look: 'aside', mood: 'guarded' }], ['<There', { look: 'you', hands: 'own', took: .9 }], ['no trouble', { nod: 5, hold: 1.6, push: .08 }], ['at all', { hands: 'own2', took: .6 }], ['<Edmund', { look: 'own', mood: 'calm' }], ['<and me', { look: 'you', brow: .4 }]] },
  { who: 'vera', says: 'Oh. You read other', cues: [[-.3, { mood: 'shaken', look: 'down', breathe: 1.4 }], ['<You', { look: 'you', mood: 'guarded', chin: 4, hands: 'rest', took: .9 }], ['read', { nod: 5 }], ['other', { brow: .7, mood: 'proud' }]] },
  { who: 'vera', says: 'I said that there was no trouble', cues: [[-.3, { mood: 'guarded', look: 'you', tilt: -4, breathe: .8 }], ['no trouble', { nod: 4 }], ['<That', { look: 'recall', mood: 'soft' }], ['<Edmund', { hands: 'own', took: 1 }], ['<and now', { look: 'you', mood: 'guarded', push: .12 }], ['spoiled', { nod: 6, hold: 1.2 }]] },
  // the questions
  { who: 'vera', says: 'Do come in.', cues: [[-.35, { mood: 'calm', look: 'you', brow: .5, breathe: 1, tilt: 4 }], [-.10, { move: ['easy', .4, 1.25] }], [.05, { nod: 5, push: .05 }], ['Everyone', { look: 'others', mood: 'wry', tilt: -3 }], ['<has', { look: 'you', brow: .4, nod: 3 }], ['>has', { hands: 'rest', mood: 'wry' }]] },
  { who: 'vera', says: 'Five to nine', cues: [[-.45, { mood: 'recalling', look: 'down', breathe: 1.2 }], [.35, { look: 'recall' }], ['at the head', { hands: 'own', took: 1.15 }], ['stairs', { look: 'aside', tilt: 4 }], ['<I called', { look: 'you', mood: 'guarded', push: .08 }], ['coward', { nod: 6, mood: 'angry' }], ['<and he', { mood: 'soft', look: 'own', tilt: 6 }], ['straightened', { hands: 'own2', took: .5 }], ['my pearls', { hands: 'own3', took: .55 }]] },
  { who: 'vera', says: 'One is not told which', cues: [[-.5, { mood: 'soft', look: 'own', breathe: .8, tilt: 5 }], [.3, { mood: 'shaken' }], ['which', { look: 'aside', slow: 1 }], ['conversation', { hands: 'breast', took: .9 }], ['<will', { look: 'you', push: .16, tilt: 3 }], ['last', { nod: 4, slow: 1 }], ['>last', { look: 'down', swallow: 1 }]] },
  { who: 'vera', says: 'I have buried a husband', cues: [[-.55, { mood: 'guarded', look: 'away', tilt: 0, breathe: 1.4 }], [-.15, { hands: 'low', took: .55 }], [.22, { look: 'you', mood: 'angry', nod: 7, push: .1 }], ['husband', { move: ['angry', .5, 1.15] }], ['since', { nod: 4 }], ['dinner', { nod: 4, chin: -3 }], ['<Be', { lean: 5, push: .2, nod: 6, chin: -5 }], ['brief', { hold: 1.4 }]] },
  { who: 'felix', says: 'It was finished', cues: [[-.45, { mood: 'angry', look: 'aside', breathe: 1.5 }], ['<finished', { look: 'you', nod: 6 }], ['>finished', { move: ['angry', .3, 1.1] }], ['<Edmund', { push: .16, lean: 4 }], ['three years', { nod: 6, hold: 1.5 }], ['<every note', { mood: 'proud', brow: .6, chin: 3 }], ['mine', { hands: 'breast', took: .5, nod: 5 }], ['<every bow', { mood: 'angry', look: 'away' }], ['his', { look: 'you', nod: 4 }]] },
  { who: 'felix', says: 'I thought that as long as he was playing', cues: [[-.6, { mood: 'shaken', look: 'down', breathe: 1.2, chin: -4 }], ['long', { look: 'recall' }], ['<playing', { mood: 'soft', hands: 'breast', took: 1 }], ['<I must', { look: 'you', tilt: 5 }], ['beside', { nod: 3, slow: 1 }], ['>him', { look: 'down', swallow: 1 }]] },
  { who: 'felix', says: 'He caught hold of my sleeve', cues: [[-.4, { mood: 'angry', look: 'you', breathe: 1.3 }], ['caught', { hands: 'breast', took: .7, look: 'down' }], ['<Not', { look: 'you', nod: 6, push: .12 }], ['<I think', { mood: 'shaken', look: 'recall' }], ['<finish', { look: 'you', tilt: 5 }], ['>sentence', { look: 'down', slow: 1 }]] },
  { who: 'iris', says: 'Yes. That is my hand.', cues: [[-.7, { mood: 'shaken', look: 'down', breathe: 1.3, chin: -4 }], [.05, { nod: 5 }], ['<That', { look: 'you' }], ['<I have been', { mood: 'soft', hands: 'breast', took: 1, look: 'recall' }], ['October', { look: 'down', slow: 1 }], ['<somebody', { look: 'you', tilt: 5, push: .08 }], ['>me', { swallow: 1 }]] },
];
