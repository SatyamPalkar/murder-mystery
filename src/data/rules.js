// Rules of Death at Blackmere: numbers, ledger text, pure resolvers. Prose version: design/gameplay.md.
// No DOM, no Phaser, no clock, no Math.random. Same inputs, same outputs.
// Numbers are GUESSES balanced by enumeration, until the playtester has tried them.
//
// ASSUMPTIONS about src/data/story.js (passed in as `story`; checkStory() tests them):
//   story.clues       array of {id, room, name|title, tags?, hints?: [nudge, object, solution]}, or an object keyed by id
//   story.accusation  {who, why, how}, each {choices: [{id, text|label}], answer: choiceId, proofs: [clueId]}
//                     `proofs` lists every clue that proves the RIGHT answer. Three different clues must be able to
//                     cover who, why and how, and each answer needs one proof that is a physical clue (not testimony).
//   story.endings     {confession, arrest, escape}
//   story.guests      each {id, name, questions: [{id, requires}]}; every guest has a question open from the start
//   story.letters     optional, up to 4 private letters, dealt by dealLetters()
// `seat` is a detective's place at the table, 0-3. `votes`, `debts` are objects keyed by detective id.

export const SLOTS = ['who', 'why', 'how'];
export const ROUNDS = ['receipt', 'confession', 'ferry'];
export const ROOM_NAMES = {
  hall: 'entrance hall', music: 'music room', study: 'study',
  garden: 'winter garden', gallery: 'gallery', cloakroom: 'cloakroom',
};

export const NUMBERS = {
  startMarks: 6,
  freeMarksPerPlayer: 2,       // the table walks free together at 2 marks each, added up
  actionsPerTurn: 3,           // 2-4 players; solo has no turns
  voteWaits: 2,
  voteAtClues: { receipt: 3, confession: 7 }, // ferry comes when the charge is first opened
  chargeAtClues: 9,            // the charge gate, all three parts: see chargeGate()
  chargeAtRooms: 5,            // of 6, and every guest asked at least one question
  attempts: 2,
  sealHoldMs: 700,
  hintOfferMs: 240000,         // the hint button glows after this long with no new clue
  proofsCounted: 2,            // valid proofs that count towards strength, per question
  breadthAt: [0.6, 0.85],      // +1 strength for each share of all clues found
  confessionStrength: 5,       // strength runs 0-8
  secondAttemptHarm: 1,
  solutionHintHarm: 1, maxHintHarm: 2,
  signer: { first: -2, second: -1, failed: 2 }, // marks for whoever signs a charge
  endingMarks: { confession: -1, arrest: 0, escape: 2 }, // marks for everyone
  soloConfession: -4,          // replaces endingMarks.confession when playing alone, so that loyalty can win
  verdictAt: { most: 4, some: 2 }, // parts of 6 that hold. 5 must never be told apart from 4: see afterCharge()
  arrestHolds: 4,              // a last, imperfect charge still arrests the right person at 4 of 6
};

// ---------------------------------------------------------------------------------------------
// The three votes. `keep` = keep faith (or refuse). `deal` = the choice the collector pays for.

// Marks are DEBT. Say "your debt falls / rises", never "you lose / gain". Every deal must say that the case weakens.
export const VOTES = {
  receipt: {
    id: 'receipt', title: 'The missing receipt',
    intro: 'A receipt lies in the ashes of a grate. The collector will pay well for it. You all promised to put it back.',
    keep: { label: 'Put it back', note: 'If everyone does, your debt falls by 2. If anyone pockets it, your debt rises by 1. You learn where to look next.' },
    deal: { label: 'Pocket it', note: 'Your debt falls by 2, whatever the others do. The case against the killer weakens. You learn one wrong motive.' },
    solo: {
      intro: 'A receipt lies in the ashes of a grate. The collector will pay well for it. Nobody would ever know.',
      keep: { label: 'Put it back', note: 'Your debt falls by 1. The case stays whole. You learn where to look next.' },
      deal: { label: 'Pocket it', note: 'Your debt falls by 4. The case against the killer weakens. You learn one wrong motive.' },
    },
  },
  confession: {
    id: 'confession', title: 'The false confession',
    intro: 'A blank confession has been pushed under the door, with the collector’s card pinned to it. He will pay well for one name. Two names are worth nothing to him.',
    keep: { label: 'Stay silent', note: 'If exactly one of the others signs, your debt falls by 1. Otherwise it rises by 1. You learn where to look next.' },
    deal: { label: 'Sign my name', note: 'If yours is the only name, your debt falls by 3. Otherwise it rises by 1. The case against the killer weakens. You learn one wrong method.' },
    solo: {
      intro: 'A blank confession has been pushed under the door, with the collector’s card pinned to it. There is only one name you could put on it.',
      keep: { label: 'Leave it blank', note: 'Your debt rises by 1. The case stays whole. You learn where to look next.' },
      deal: { label: 'Sign my name', note: 'Your debt falls by 1. The case against the killer weakens. You learn one wrong method.' },
    },
  },
  ferry: {
    id: 'ferry', title: 'The last ferry',
    intro: 'The collector keeps a ferry of his own. It will cross once more before the tide turns, without a lamp, and it goes one way. The telephone line is down, so nobody ashore knows there has been a murder. A witness who leaves cannot speak against the killer at dawn.',
    keep: { label: 'Wait together', note: 'If everyone waits, your debt falls by 2. If exactly one boards, yours rises by 3. If more do, it stays as it is.' },
    deal: { label: 'Take the ferry', note: 'Board alone and everything you owe so far is cleared. If another boards too, your debt rises by 2. The case against the killer weakens.' },
    solo: {
      intro: 'The collector keeps a ferry of his own. It will cross once more before the tide turns, without a lamp, and it goes one way. The telephone line is down, so nobody ashore knows there has been a murder. A witness who leaves cannot speak against the killer at dawn.',
      keep: { label: 'Wait for dawn', note: 'Your debt falls by 1. The case stays whole.' },
      deal: { label: 'Take the ferry', note: 'Your debt falls by 4. The case against the killer weakens.' },
    },
  },
};

const SOLO_MARKS = { receipt: { keep: -1, deal: -4 }, confession: { keep: 1, deal: -1 }, ferry: { keep: -1, deal: -4 } };

// Every fixed string of the ledger. {name} {next} {target} {choice} {clue} {room} {count} {needs} are filled by fill().
export const TEXT = {
  lettersFound: 'There is a locked red box on Edmund’s desk, with a flower, an anchor and a bell on its three wheels. You have seen those somewhere tonight. You go through your pockets.',
  ledgerOpens: 'The collector is about to make his first offer. This is how he keeps his books.',
  rule: 'Marks are what you owe the collector, so fewer is better. Each of you starts with 6. Finish with {target} marks or fewer between you and you all walk free. Otherwise only the one who owes least goes free, and a tie frees no one. If the killer escapes, you cannot walk free together.',
  ruleSolo: 'Marks are what you owe the collector, so fewer is better. You start with 6. Finish with 2 or fewer and you walk free. If the killer confesses, your debt falls by 4.',
  harmRule: 'Each deal with the collector weakens the case. A weak case still brings an arrest, but no confession.',
  interrupt: 'The candles gutter. The Black Ledger falls open.',
  pass: 'Pass the screen to {name}. Everyone else, look away.',
  passButton: 'I am {name}',
  // Pages everyone may see. Skip this page when {name} already has the screen.
  shared: 'Pass the screen to {name}, who holds the lantern. Everyone may look.',
  sharedButton: 'Go on',
  hold: 'Hold to seal. This cannot be undone.',
  sealed: 'Your vote is sealed.',
  allSealed: 'The book closes. It will be read aloud at dawn.',
  marksPrivate: 'You began the night owing 6 marks. Fewer is better. What the others wrote is sealed until dawn.',
  envelope: 'The collector has left you an envelope.',
  strike: 'One answer is crossed out: “{choice}”. That is not the truth.',
  pointer: 'Something still lies unseen in the {room}.',
  pointerDone: 'Look again at “{clue}”. It will stand as proof.',
  envelopeFoot: 'It is true. Whether you tell the others is your affair.',
  envelopeFootSolo: 'It is true, and nobody else will ever know that you were told.',
  // Under the choices of a vote. Never the debt as it stands: with friends that would give the votes away.
  stands: 'You each began the night owing 6. Fewer is better.',
  standsSolo: 'You began the night owing 6. Owe 2 or fewer at dawn and you walk free.',
  // The charge. No line may say or hint that the evidence is enough.
  chargeGate: 'Before you can name anyone, you must {needs}.', // filled by chargeGate()
  chargeLocked: 'Before you can name anyone, you must find {count} more clues.',
  chargeLockedOne: 'Before you can name anyone, you must find 1 more clue.',
  chargeReady: 'You may name a killer now, or keep looking.',
  tide: 'Far off, the sea turns over on the sand.',
  chargeButton: 'Name the killer',
  chargeHelp: 'Find 9 clues, see five rooms and question all three guests. Then you may make a charge: who, why and how, with a proof for each.',
  // Asked once, before the ferry vote. The vote starts only on `lastVoteYes`.
  lastVoteHead: 'Call the last vote?',
  lastVote: 'Before you name anyone, the Black Ledger opens one last time. Everyone must choose, and it cannot be stopped once it starts. Afterwards you may still go on looking before you sign a charge.',
  lastVoteSolo: 'Before you name anyone, the Black Ledger opens one last time. You must choose, and it cannot be stopped once it starts. Afterwards you may still go on looking before you sign a charge.',
  lastVoteYes: 'Call the vote',
  lastVoteNo: 'Not yet',
  chargeHead: 'You may make two charges. No more.',
  chargeSigner: 'Who signs the charge? If all of it holds, the signer’s debt falls by 2, or by 1 on the second charge. If not, it rises by 2.',
  chargeSignerSolo: 'If all of it holds, your debt falls by 2, or by 1 on the second charge. If not, it rises by 2.',
  chargeSame: 'You have already made that charge. Change an answer or a proof.',
  chargeSeal: 'Hold to sign as {name}. This cannot be undone.',
  chargeWrong: '{verdict} You have one charge left. The person you accused will say no more.',
  verdictMost: 'Most of this would stand up in court, but not all of it. An answer may be wrong, or a proof may not prove it.',
  verdictSome: 'Some of this would stand up in court. Too much of it would not.',
  verdictLittle: 'Hardly any of this would stand up in court.',
  handOver: '{name} has done enough for now. Pass the screen to {next}.',
};

export function fill(text, values = {}) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
}

// ---------------------------------------------------------------------------------------------
// Story access

const nameOf = c => c.name || c.title || c.id;
const labelOf = c => c.text || c.label || c.id;
export function clueList(story) {
  return Array.isArray(story.clues) ? story.clues : Object.entries(story.clues).map(([id, c]) => ({ id, ...c }));
}
const slotOf = (story, key) => story.accusation[key];
const mod = (a, n) => ((a % n) + n) % n;

/**
 * Answers that give away backstory just by being named. An envelope may cross one out only when the table has found or
 * asked one of `knownBy`; [] means it is safe from the start. `early` is a barer wording used until then.
 * Every wrong answer of "why" and "how" needs an entry, and each question needs one that is always safe.
 */
export const TOPICS = {
  why: {
    inheritance: { early: 'For the insurance', knownBy: ['silver_case'] },
    old_love: { knownBy: ['q_vera_felix', 'q_felix_vera'] },
    fame: { knownBy: ['q_vera_hand', 'q_felix_hand'] },
  },
  how: {
    false_time: { knownBy: [] },
    partner: { knownBy: ['q_felix_where', 'q_vera_hand', 'q_felix_hand'] },
    false_plate: { knownBy: ['programme', 'plate_camera', 'q_vera_where', 'q_iris_where', 'q_iris_camera'] },
  },
};

/** Wrong answers that may be crossed out now: [{id, text}]. `known` = Set of found clue ids and asked question ids. */
function strikes(key, known, story) {
  const out = [];
  for (const c of slotOf(story, key).choices) {
    const topic = TOPICS[key][c.id];
    if (c.id === slotOf(story, key).answer || !topic) continue;
    if (!topic.knownBy.length || topic.knownBy.some(id => known.has(id))) out.push({ id: c.id, text: labelOf(c) });
    else if (topic.early) out.push({ id: c.id, text: topic.early });
  }
  return out;
}

/** Everything that can be reached without solving a puzzle, whatever order the table plays in. */
function reachable(story) {
  const done = new Set(), guests = story.guests || [], events = story.events || [];
  const open = x => (x.requires || []).every(id => done.has(id));
  let clues = 0;
  for (let before = -1; before !== done.size;) {
    before = done.size;
    for (const c of clueList(story)) if (!done.has(c.id) && !c.puzzle && open(c)) { done.add(c.id); clues++; }
    for (const g of guests) for (const q of g.questions) if (open(q)) done.add(q.id);
    for (const e of events) if (e.trigger.all.every(id => done.has(id)) && clues >= e.trigger.minClues) done.add(e.id);
  }
  return { clues, done };
}

/** Lists the ways the story breaks the assumptions above. Empty = the case can always be finished and won. */
export function checkStory(story) {
  const bad = [], ids = new Set(clueList(story).map(c => c.id));
  for (const k of SLOTS) {
    const s = slotOf(story, k);
    if (!s) { bad.push(`accusation.${k} is missing`); continue; }
    if (!s.choices.some(c => c.id === s.answer)) bad.push(`accusation.${k}: answer is not one of the choices`);
    if (s.choices.length < 3) bad.push(`accusation.${k}: fewer than 3 choices, so a crossed-out answer solves it`);
    if (!s.proofs.some(p => ids.has(p))) bad.push(`accusation.${k}: no proof is a physical clue`);
    for (const p of s.proofs) if (!ids.has(p)) bad.push(`accusation.${k}: proof "${p}" is not a clue id`);
  }
  if (!bad.length) {
    const [a, b, c] = SLOTS.map(k => slotOf(story, k).proofs);
    if (!a.some(x => b.some(y => x !== y && c.some(z => z !== x && z !== y)))) bad.push('who, why and how cannot be proved by three different clues');
  }
  // The charge gate can always be met: enough clues without any puzzle, and a question each guest will always answer.
  if (reachable(story).clues < NUMBERS.chargeAtClues) bad.push('fewer clues can be found without puzzles than are needed to open the charge');
  if (new Set(clueList(story).map(c => c.room)).size < NUMBERS.chargeAtRooms) bad.push('fewer rooms than are needed to open the charge');
  if (!story.guests || !story.guests.length) bad.push('guests are missing');
  else for (const g of story.guests) if (!g.questions.some(q => !(q.requires || []).length)) bad.push(`guest ${g.id} has no question that is open from the start`);
  // Envelopes never spoil the backstory.
  const known = new Set([...ids, ...(story.guests || []).flatMap(g => g.questions.map(q => q.id))]);
  for (const k of ['why', 'how']) {
    if (!slotOf(story, k)) continue;
    for (const c of slotOf(story, k).choices) if (c.id !== slotOf(story, k).answer && !TOPICS[k][c.id]) bad.push(`accusation.${k}: "${c.id}" has no entry in rules.TOPICS`);
    for (const [id, t] of Object.entries(TOPICS[k])) for (const x of t.knownBy) if (!known.has(x)) bad.push(`rules.TOPICS.${k}.${id}: "${x}" is not a clue or question id`);
    if (!strikes(k, new Set(), story).length) bad.push(`accusation.${k}: no wrong answer is safe to cross out early`);
  }
  for (const e of ['confession', 'arrest', 'escape']) if (!story.endings || !story.endings[e]) bad.push(`endings.${e} is missing`);
  return bad;
}

// ---------------------------------------------------------------------------------------------
// Letters, turns, ledger triggers

/** Private letters: letter index -> seat. 2 players get 1+3 and 2+4; solo gets all. */
export function dealLetters(players, letters = 4) {
  return Array.from({ length: letters }, (_, i) => i % players);
}

/** Which vote is due now, or null. Call after every new clue, and when the charge is opened. */
export function voteDue(foundCount, votesDone, openingCharge = false, given = 0) {
  // openingCharge must be true only after chargeGate() is open and the table has confirmed TEXT.lastVote.
  const next = ROUNDS.find(r => !votesDone.includes(r));
  if (!next) return null;
  if (next === 'ferry') return openingCharge && foundCount >= NUMBERS.chargeAtClues ? next : null;
  // Clues that the opening put into their hands put the first offer off a little, or it would come before anybody had looked round.
  const wait = next === 'receipt' ? Math.min(given, NUMBERS.voteWaits) : 0;
  return foundCount >= NUMBERS.voteAtClues[next] + wait ? next : null;
}

/**
 * May the table name a killer yet? Nine clues, five rooms seen, and every guest asked at least one question.
 * progress = {found, visited, asked, charges}: clue ids, room ids and question ids (any iterables), and the number of
 * charges already made. Once a charge has been made the gate stays open, because an accused guest answers no questions.
 * Returns {open, clues, rooms, guests, text}: what is still missing, and the line to show (null when open).
 */
export function chargeGate({ found, visited, asked, charges = 0 }, story) {
  const seen = new Set(visited), done = new Set(asked);
  const clues = Math.max(0, NUMBERS.chargeAtClues - new Set(found).size);
  const rooms = Math.max(0, NUMBERS.chargeAtRooms - Object.keys(ROOM_NAMES).filter(r => seen.has(r)).length);
  const guests = story.guests.filter(g => !g.questions.some(q => done.has(q.id))).map(g => g.id);
  if (charges > 0 || (!clues && !rooms && !guests.length)) return { open: true, clues: 0, rooms: 0, guests: [], text: null };
  const s = n => (n === 1 ? '' : 's');
  const needs = [
    clues && `find ${clues} more clue${s(clues)}`,
    rooms && `see ${rooms} more room${s(rooms)}`,
    guests.length && `question ${list(guests.map(id => nameOf(story.guests.find(g => g.id === id))))}`,
  ].filter(Boolean);
  const joined = needs.length === 3 ? `${needs[0]}, ${needs[1]}, and ${needs[2]}` : needs.join(', and ');
  return { open: false, clues, rooms, guests, text: fill(TEXT.chargeGate, { needs: joined }) };
}

/** Which side each button is drawn on, so that a thumb's position gives nothing away. */
export function voteOrder(roundId, seat, seed) {
  return mod(Math.imul(seed + 7 * seat + 31 * ROUNDS.indexOf(roundId) + 1, 2654435761) >>> 16, 2) ? ['deal', 'keep'] : ['keep', 'deal'];
}

// ---------------------------------------------------------------------------------------------
// The Black Ledger

/**
 * One round. votes = {detectiveId: 'keep'|'deal'}, debts = marks before it.
 * PRIVATE until the ending: never show the result of a round while the case is open.
 */
export function resolveVote(roundId, votes, debts) {
  const ids = Object.keys(votes), n = ids.length;
  const dealers = ids.filter(i => votes[i] === 'deal'), d = dealers.length;
  const after = {}, delta = {};
  for (const id of ids) {
    const deal = votes[id] === 'deal';
    let x;
    if (n === 1) x = SOLO_MARKS[roundId][votes[id]];
    else if (roundId === 'receipt') x = deal || d === 0 ? -2 : 1;
    else if (roundId === 'confession') x = d === 1 ? (deal ? -3 : -1) : 1;
    else if (d === 0) x = -2;
    else if (d === 1) x = deal ? Math.min(0, -debts[id]) : 3;
    else x = deal ? 2 : 0;
    delta[id] = x;
    after[id] = debts[id] + x;
  }
  // Harm to the case: 1 if anyone deals, 2 if everyone does. Alone, there is nobody to make up for it: 2, but 1 for the confession.
  const harm = d === 0 ? 0 : n === 1 ? (roundId === 'confession' ? 1 : 2) : d === n ? 2 : 1;
  return { roundId, votes: { ...votes }, dealers, keepers: ids.filter(i => !dealers.includes(i)), delta, debts: after, harm };
}

/** All rounds in order. allVotes = {receipt: votes, ...}; rounds not yet complete are skipped. */
export function resolveLedger(allVotes, ids) {
  let debts = Object.fromEntries(ids.map(i => [i, NUMBERS.startMarks])), harm = 0;
  const rounds = [];
  for (const r of ROUNDS) {
    const v = allVotes[r];
    if (!v || !ids.every(i => v[i])) continue;
    const res = resolveVote(r, Object.fromEntries(ids.map(i => [i, v[i]])), debts);
    rounds.push(res); debts = res.debts; harm += res.harm;
  }
  return { rounds, debts, harm };
}

/**
 * The private envelope after the receipt and confession votes. Depends only on the reader's OWN vote and public
 * facts, so it tells them nothing about anyone else. Work it out once, when that player seals, and save it.
 * foundIds, askedIds = clues found and questions asked so far. Leaving askedIds out is safe: fewer answers can be struck.
 * Returns {kind, text, foot} or null for the ferry.
 */
export function envelopeFor(roundId, choice, seat, seed, foundIds, story, askedIds = []) {
  if (roundId === 'ferry') return null;
  const foot = TEXT.envelopeFoot;
  const slot = roundId === 'receipt' ? 'why' : 'how';
  // Never empty while checkStory() passes. If it were, a dealer would get the weaker envelope below, not a spoiler.
  const safe = strikes(slot, new Set([...foundIds, ...askedIds]), story);
  if (choice === 'deal' && safe.length) {
    const c = safe[mod(seed + seat, safe.length)];
    return { kind: 'strike', slot, choiceId: c.id, text: fill(TEXT.strike, { choice: c.text.replace(/[.]$/, '') }), foot };
  }
  const proofs = new Set(SLOTS.flatMap(k => slotOf(story, k).proofs));
  const clues = clueList(story), found = new Set(foundIds);
  const useful = clues.filter(c => proofs.has(c.id) && !found.has(c.id));
  const left = useful.length ? useful : clues.filter(c => !found.has(c.id));
  if (left.length) {
    const c = left[mod(seed + seat, left.length)];
    return { kind: 'pointer', room: c.room, text: fill(TEXT.pointer, { room: ROOM_NAMES[c.room] || c.room }), foot };
  }
  const known = clues.filter(c => proofs.has(c.id)), c = known[mod(seed + seat, known.length)];
  return { kind: 'pointer', clueId: c.id, text: fill(TEXT.pointerDone, { clue: nameOf(c) }), foot };
}

// ---------------------------------------------------------------------------------------------
// The case

/**
 * How well the case is built, 0-8. `score` is SECRET until the ending: it counts valid proofs.
 * `label` is safe to show: it depends only on how many clues are in the case book.
 */
export function caseStrength(foundIds, story) {
  const found = new Set(foundIds), total = clueList(story).length;
  let got = 0, max = 0;
  for (const k of SLOTS) {
    const p = slotOf(story, k).proofs;
    got += Math.min(NUMBERS.proofsCounted, p.filter(id => found.has(id)).length);
    max += Math.min(NUMBERS.proofsCounted, p.length);
  }
  const share = found.size / total;
  const breadth = NUMBERS.breadthAt.filter(x => share >= x).length;
  const label = found.size < NUMBERS.chargeAtClues ? 'Loose threads' : breadth < 2 ? 'Taking shape' : 'Well documented';
  return { score: Math.round(6 * got / max) + breadth, label };
}

/** answers = {who, why, how} choice ids; proofs = {who, why, how} clue ids. A proof holds only under a right answer. */
export function judgeAccusation(answers, proofs, story) {
  const hold = {};
  let a = 0, p = 0;
  for (const k of SLOTS) {
    const s = slotOf(story, k), okA = answers[k] === s.answer;
    const okP = okA && s.proofs.includes(proofs[k]) && !SLOTS.some(j => j !== k && proofs[j] === proofs[k]);
    hold[k] = { answer: okA, proof: okP }; // SECRET until the ending
    a += okA; p += okP;
  }
  return { answersHeld: a, proofsHeld: p, whoRight: hold.who.answer, perfect: a === 3 && p === 3, hold };
}

export function sameCharge(a, b) {
  return SLOTS.every(k => a.answers[k] === b.answers[k] && a.proofs[k] === b.proofs[k]);
}

/**
 * After a charge: {over, text}. `text` never depends on the ledger. charges = all made so far, newest last.
 * It is words only. A count would give the case away: with 5 of 6 parts holding, all three answers must be right.
 * "Most" covers 5 and 4 together, so it can mean a bad proof or a wrong answer, even a wrong killer.
 */
export function afterCharge(charges, story) {
  const j = judgeAccusation(charges.at(-1).answers, charges.at(-1).proofs, story), held = j.answersHeld + j.proofsHeld;
  if (j.perfect || charges.length >= NUMBERS.attempts) return { over: true, text: null };
  const verdict = held >= NUMBERS.verdictAt.most ? TEXT.verdictMost : held >= NUMBERS.verdictAt.some ? TEXT.verdictSome : TEXT.verdictLittle;
  return { over: false, text: fill(TEXT.chargeWrong, { verdict }) };
}

/**
 * Everything the ending needs.
 * game = {ids: [detectiveId], votes: {receipt, confession, ferry}, charges: [{answers, proofs, signer}], found: [clueId], solutionHints}
 */
export function resolveEnding(game, story) {
  const { ids, votes, charges, found, solutionHints = 0 } = game, N = NUMBERS;
  const ledger = resolveLedger(votes, ids);
  const last = judgeAccusation(charges.at(-1).answers, charges.at(-1).proofs, story);
  const base = caseStrength(found, story).score;
  const hintHarm = Math.min(N.maxHintHarm, solutionHints * N.solutionHintHarm);
  const retryHarm = charges.length > 1 ? N.secondAttemptHarm : 0;
  const strength = base - ledger.harm - hintHarm - retryHarm;
  let ending;
  if (last.perfect) ending = strength >= N.confessionStrength ? 'confession' : 'arrest';
  else ending = last.whoRight && last.answersHeld + last.proofsHeld >= N.arrestHolds ? 'arrest' : 'escape';

  const dawn = ids.length === 1 && ending === 'confession' ? N.soloConfession : N.endingMarks[ending];
  const debts = { ...ledger.debts }, signed = Object.fromEntries(ids.map(i => [i, 0]));
  charges.forEach((c, i) => {
    const ok = judgeAccusation(c.answers, c.proofs, story).perfect;
    signed[c.signer] += ok ? (i === 0 ? N.signer.first : N.signer.second) : N.signer.failed;
  });
  for (const id of ids) debts[id] += signed[id] + dawn;
  return { ending, strength: { base, ledgerHarm: ledger.harm, hintHarm, retryHarm, final: strength, needed: N.confessionStrength }, ledger, last, signed, endingMarks: dawn, ...settle(debts, ending) };
}

/** Who walks free. fate = 'together' | 'alone' | 'owned' per detective. */
export function settle(debts, ending) {
  const ids = Object.keys(debts), n = ids.length, target = n * NUMBERS.freeMarksPerPlayer;
  const total = ids.reduce((t, i) => t + debts[i], 0), low = Math.min(...Object.values(debts));
  const lowest = ids.filter(i => debts[i] === low);
  const together = total <= target && (n === 1 || ending !== 'escape');
  const fate = Object.fromEntries(ids.map(i => [i, together ? (n === 1 ? 'alone' : 'together') : n > 1 && lowest.length === 1 && lowest[0] === i ? 'alone' : 'owned']));
  return { debts, total, target, fate };
}

// ---------------------------------------------------------------------------------------------
// The ending reveal: pages in order, each shown on its own. Names are display names.

const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const marks = x => x === 0 ? 'no change' : `${x > 0 ? '+' : '−'}${Math.abs(x)}`;
const owe = x => x > 0 ? `you owe ${x} mark${x === 1 ? '' : 's'}` : x === 0 ? 'you owe nothing' : `the collector owes you ${-x} mark${x === -1 ? '' : 's'}`;
const Owe = x => owe(x)[0].toUpperCase() + owe(x).slice(1);

function roundLine(r, name) {
  const D = list(r.dealers.map(name)), K = list(r.keepers.map(name)), d = r.dealers.length, k = r.keepers.length;
  if (d + k === 1) return {
    receipt: d ? `${D} pocketed the receipt. Nobody saw but the collector.` : `${K} put the receipt back, though nobody was watching.`,
    confession: d ? `${D} signed a crime that never happened.` : `${K} left the page blank.`,
    ferry: d ? `${D} took the ferry. The witness chair stood empty.` : `${K} waited for dawn.`,
  }[r.roundId];
  if (r.roundId === 'receipt') return d === 0 ? 'Everyone put the receipt back. The promise held.'
    : k === 0 ? 'Every one of you pocketed the receipt. Nobody was left to pay for it.'
    : `${D} pocketed the receipt. ${K} put it back, and paid for it.`;
  if (r.roundId === 'confession') return d === 0 ? 'Nobody signed. The collector added a mark to every page.'
    : d === 1 ? `${D} signed alone, and was paid for it. ${K} got the small change.`
    : k === 0 ? 'Every one of you signed. The collector laughed at the pile of names.'
    : `${D} signed the same crime, and the page was worthless. ${K} paid for it too.`;
  return d === 0 ? 'Nobody took the ferry. You waited for dawn together.'
    : d === 1 ? `${D} took the ferry and never looked back. ${K} paid the fare.`
    : k === 0 ? 'Every one of you ran for the ferry. It sank at the quay.'
    : `${D} ran for the same boat. It sank at the quay. ${K} watched from the shore.`;
}

/** names = {detectiveId: 'Ash'}; envelopes = {receipt: {detId: envelope}, confession: {...}} as saved. */
export function revealPages(result, names, envelopes = {}) {
  const name = i => names[i], ids = Object.keys(result.debts), solo = ids.length === 1;
  const pages = [{ kind: 'case', ending: result.ending }]; // text: story.endings[ending]
  let owed = Object.fromEntries(ids.map(i => [i, NUMBERS.startMarks]));
  for (const r of result.ledger.rounds) {
    const env = envelopes[r.roundId] || {};
    pages.push({
      kind: 'vote', roundId: r.roundId, title: VOTES[r.roundId].title, line: roundLine(r, name),
      rows: ids.map(i => ({ id: i, name: name(i), choice: r.votes[i], label: (solo ? VOTES[r.roundId].solo : VOTES[r.roundId])[r.votes[i]].label, from: owed[i], marks: marks(r.delta[i]), to: r.debts[i] })),
      told: ids.filter(i => env[i] && env[i].kind === 'strike').map(i => solo
        ? `You were paid with this: ${env[i].text}`
        : `${name(i)} was told: ${env[i].text} Did ${name(i)} say so?`),
      cost: r.harm ? 'The case against the killer grew weaker.' : 'The case lost nothing.',
    });
    owed = r.debts;
  }
  const s = result.strength;
  const lost = ` Felix never said that he did it. A confession would have cleared ${solo ? `${-NUMBERS.soloConfession} marks from your debt` : `${-NUMBERS.endingMarks.confession} mark from each of you`}.`;
  pages.push({
    kind: 'cost', title: 'What it cost',
    line: result.ending === 'confession' ? 'The case was strong enough. Felix confessed.'
      : result.ending === 'escape' ? 'The charge did not hold. Felix was gone before the tide turned.'
      : !result.last.perfect ? 'You named the right killer, but part of the charge did not hold.' + lost
      : s.final + s.ledgerHarm >= s.needed ? 'Your charge was right. The deals made in the dark weakened the case.' + lost
      : 'Your charge was right, but the case behind it was thin.' + lost,
  });
  const f = result.fate, free = ids.find(i => f[i] === 'alone');
  pages.push({
    kind: 'fate', title: 'The debts',
    rows: ids.map(i => ({ id: i, name: name(i), ledger: result.ledger.debts[i], signed: marks(result.signed[i]), dawn: marks(result.endingMarks), marks: result.debts[i], fate: f[i] })),
    line: solo ? (free ? `${Owe(result.debts[ids[0]])}. The collector closes the book. You walk free.` : `${Owe(result.debts[ids[0]])}. The collector keeps your name.`)
      : f[ids[0]] === 'together' ? `Between you, ${owe(result.total)}. The limit was ${result.target}. You all walk free.`
      : free ? `Between you, ${owe(result.total)}. The limit was ${result.target}. Only ${name(free)} walks free.`
      : `Between you, ${owe(result.total)}. The limit was ${result.target}. The lowest debt is shared, and the collector does not break ties. Nobody walks free.`,
    aloud: solo ? (free ? 'The collector closes the book. You walk free.' : 'The collector keeps your name.')
      : f[ids[0]] === 'together' ? 'You all walk free.' : free ? 'Only one of you walks free.' : 'Nobody walks free.', // the end of it, with no names or numbers
  });
  // The rule that stops a low total from freeing everyone needs its own words, or the numbers look wrong.
  if (!solo && result.total <= result.target && f[ids[0]] !== 'together')
    pages.at(-1).line = `Between you, ${owe(result.total)}, but the killer is free. ${free ? `Only ${name(free)} walks away.` : 'The lowest debt is shared, so nobody walks free.'}`;
  pages.push({ kind: 'truth', title: 'What happened' }); // text: the writer's account, plus clues never found
  return pages;
}

// ---------------------------------------------------------------------------------------------
// Hints. Tiers 1 and 2 are free. Tier 3 weakens the case by 1, at most 2 in total.

export const HINT_TIERS = [
  { tier: 1, button: 'A nudge', cost: 'Free', text: 'There is more to find in the {room}.' },
  { tier: 2, button: 'Where to look', cost: 'Free', text: 'Look for “{clue}” in the {room}.' },
  { tier: 3, button: 'Show me', cost: 'Weakens the case by 1', costPaid: 'Free now', text: 'Go to the {room} and examine “{clue}”. It is marked for you.' },
];
export const HINT_CHARGE = 'You have found everything. Test each proof by asking: could this be true of anyone else?';

/** Clue the hint is about: the first unfound one in story order whose way in is open. Never skips to a locked one if another is open. */
export function hintTarget(foundIds, story, lockedIds = []) {
  const left = clueList(story).filter(c => !foundIds.includes(c.id));
  return left.find(c => !lockedIds.includes(c.id)) || left[0] || null;
}

export function hintText(clue, tier) {
  if (!clue) return HINT_CHARGE;
  return (clue.hints && clue.hints[tier - 1]) || fill(HINT_TIERS[tier - 1].text, { room: ROOM_NAMES[clue.room] || clue.room, clue: nameOf(clue) });
}
