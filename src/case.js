// The whole state of one case: who is playing, what is known, what is private, and what has been sealed.
// No DOM and no Phaser. Every change goes through a method here, and every method saves before it returns,
// so nothing the screens show can be undone by reloading the page.
import * as storyData from './data/story.js';
import * as rulesData from './data/rules.js';

export const SAVE_KEY = 'blackmere-remake-v1';
const SAVE_VERSION = 1;
const NOTE_LIMIT = 4000;
const NAME_LIMIT = 14;

export const DEFAULT_SETTINGS = { sound: 0.8, music: 0.6, voice: 0.9, textSpeed: 'normal', zoom: 1, reducedMotion: false, tapToSeal: false, noHurry: false, living: true };
export const TEXT_SPEEDS = ['slow', 'normal', 'fast', 'instant'];

/** Doors of the manor. `needs` is a clue that must be found before the way is open. */
const DOORS = {
  hall: [{ to: 'gallery', side: 'top' }, { to: 'music', side: 'left' }, { to: 'study', side: 'right' }, { to: 'cloakroom', side: 'bottom' }],
  music: [{ to: 'hall', side: 'right' }, { to: 'garden', side: 'bottom' }],
  study: [{ to: 'hall', side: 'left' }, { to: 'garden', side: 'top', needs: 'open_window' }],
  garden: [{ to: 'music', side: 'top' }, { to: 'study', side: 'right', needs: 'open_window' }],
  gallery: [{ to: 'hall', side: 'bottom' }],
  cloakroom: [{ to: 'hall', side: 'top' }],
};

/**
 * Online, everybody has their own screen and walks where they like, so what belongs to one detective is kept by id:
 * how far through the opening they are, where they stand, and what they have already been shown.
 */
const blankSeat = () => ({ step: 'intro', act: 0, room: 'hall', been: [], heard: [], ruled: false, verdicts: 0, page: 0 });
const SEALED = 'sealed'; // stands in for a vote that this browser may not know

const SET_FIELDS = ['visited', 'found', 'asked', 'heard', 'solved', 'played', 'shown', 'lettersRead', 'saved'];
const LATER = '|after'; // marks an answer given once the first story no longer stood

const blankState = () => ({
  phase: 'none', // none, intro, play, over
  act: 0, saved: new Set(), given: 0, // the opening: how far it is, what was kept from the storm, and how many of those are clues
  dealt: false, ruled: false, // the private letters are handed over at the first lock, and the rules of the Black Ledger at the first vote
  seed: 0, ids: [], names: {}, activeSeat: 0, actionsLeft: 0, room: 'hall',
  visited: new Set(), found: new Set(), asked: new Set(), heard: new Set(), solved: new Set(), played: new Set(), shown: new Set(), lettersRead: new Set(),
  ferryCalled: false, votes: { receipt: {}, confession: {}, ferry: {} }, envelopes: { receipt: {}, confession: {} },
  charges: [], chargesSeen: 0, hintTiers: {}, solutionHints: 0, marked: null, notes: {}, endingPage: 0,
  online: false, seats: {}, foundBy: {},
});

function browserStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class Case {
  constructor({ storage = browserStorage(), story = storyData, rules = rulesData, random = Math.random } = {}) {
    this.story = story;
    this.rules = rules;
    this.storage = storage;
    this.random = random;
    this.settings = { ...DEFAULT_SETTINGS };
    /** False once storage has refused a write: the screens then warn that this case cannot be kept. */
    this.canSave = true;
    /** 'none', 'ok' or 'unreadable'. */
    this.saveStatus = 'none';
    /** True until something has been saved in this browser. */
    this.firstVisit = true;
    this.state = blankState();
    /** Online: whose screen this is, and for whom something is being done just now. */
    this.seat = null;
    this.acting = null;
    /** Online: called with the whole case instead of saving it as this browser's own. */
    this.keep = null;
    this.wrongTries = {};
    this.index = {
      clues: new Map(story.clues.map(c => [c.id, c])),
      puzzles: new Map(story.puzzles.map(p => [p.id, p])),
      guests: new Map(story.guests.map(g => [g.id, g])),
      questions: new Map(story.guests.flatMap(g => g.questions.map(q => [q.id, { ...q, guest: g.id }]))),
      rooms: new Map(story.rooms.map(r => [r.id, r])),
      events: new Map(story.events.map(e => [e.id, e])),
      detectives: new Map(story.detectives.map(d => [d.id, d])),
    };
    this.#load();
  }

  // ------------------------------------------------------------------------------------------- reading

  get online() { return this.state.online; }
  /** Online: the detective this is about, which is this screen's own unless somebody else's move is being carried out. */
  get me() { return this.acting || this.seat; }
  get #mine() { return this.state.seats[this.me] ||= blankSeat(); }
  /** One pair of eyes at this screen: nobody has to look away. */
  get ownScreen() { return this.solo || this.online; }
  get phase() { return this.online && this.state.phase === 'play' ? this.#mine.step : this.state.phase; }
  get inProgress() { return this.state.phase !== 'none'; }
  get ids() { return this.state.ids; }
  get solo() { return this.state.ids.length === 1; }
  get found() { return this.state.found; }
  get visited() { return this.state.visited; }
  get room() { return this.online ? this.#mine.room : this.state.room; }
  /** Online: the room somebody is in. */
  roomOf(id) { return this.state.seats[id]?.room || 'hall'; }
  /** Has whoever sits here been in this room before? */
  beenTo(room) { return this.online ? this.#mine.been.includes(room) : this.state.visited.has(room); }
  get active() { return this.online ? this.me : this.state.ids[this.state.activeSeat]; }
  get actionsLeft() { return this.ownScreen ? Infinity : this.state.actionsLeft; }
  /** What still stands between the table and a charge: {open, clues, rooms, guests, text}. */
  get chargeGate() {
    const { found, visited, asked, charges } = this.state;
    return this.rules.chargeGate({ found, visited, asked, charges: charges.length }, this.story);
  }
  get hasEnoughToCharge() { return this.chargeGate.open; }

  /** Everything done so far, for the world: clue, question, puzzle and event ids, finished votes, and the object a hint has marked. */
  get flags() {
    const s = this.state;
    const flags = new Set([...s.found, ...s.asked, ...s.solved, ...s.played]);
    for (const r of this.#votesDone()) flags.add(`vote_${r}`);
    if (s.marked && !s.found.has(s.marked)) flags.add(`mark_${s.marked}`);
    if (this.hasEnoughToCharge) flags.add('charge_ready');
    return flags;
  }

  clue(id) { return this.index.clues.get(id); }
  puzzle(id) { return this.index.puzzles.get(id); }
  guest(id) { return this.index.guests.get(id); }
  roomInfo(id) { return this.index.rooms.get(id); }
  event(id) { return this.index.events.get(id); }
  detective(id) { return this.index.detectives.get(id); }
  nameOf(id) { return this.state.names[id] || this.detective(id)?.name || this.guest(id)?.name || id; }

  /** Has all of this been done? Ids may be clues, questions, puzzles or events. */
  done(ids) {
    const s = this.state;
    return ids.every(id => s.found.has(id) || s.asked.has(id) || s.solved.has(id) || s.played.has(id));
  }

  doors(roomId) {
    return DOORS[roomId].map(({ to, side, needs }) => ({ to, side, label: this.roomInfo(to).name, open: !needs || this.state.found.has(needs) }));
  }

  /** Can this object be examined at all right now? A locked puzzle can, because it explains itself. */
  canInspect(clueId) {
    const clue = this.clue(clueId);
    if (!clue || !clue.object) return false;
    return this.done(clue.requires) || Boolean(clue.puzzle && this.puzzle(clue.puzzle).locked);
  }

  #place(guestId) {
    let place = this.guest(guestId).start;
    for (const event of this.story.events) {
      if (!this.state.played.has(event.id)) continue;
      place = event.effects.moves?.find(m => m.guest === guestId) || place;
    }
    return place;
  }
  guestRoom(guestId) { return this.#place(guestId).room; }
  guestSpot(guestId) { const { x, y } = this.#place(guestId); return { x, y, view: 'front' }; }

  // ------------------------------------------------------------------------------------------- starting

  /** players = [{id, name}] in seat order. */
  newCase(players, { online = false } = {}) {
    const known = players.filter(p => this.detective(p.id));
    if (!known.length || new Set(known.map(p => p.id)).size !== players.length) throw new Error('A case needs one to four different detectives.');
    this.state = blankState();
    this.wrongTries = {};
    Object.assign(this.state, {
      phase: 'intro', seed: Math.floor(this.random() * 1e6), ids: known.map(p => p.id),
      names: this.#cleanNames(known), actionsLeft: this.rules.NUMBERS.actionsPerTurn,
    });
    if (online) Object.assign(this.state, { online: true, phase: 'play', seats: Object.fromEntries(known.map(p => [p.id, blankSeat()])) });
    this.#save();
  }

  #cleanNames(players) {
    const names = {}, used = new Set();
    for (const { id, name } of players) {
      const base = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT).trim() || this.detective(id).name;
      let unique = base;
      for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${base} ${n}`;
      used.add(unique.toLowerCase());
      names[id] = unique;
    }
    return names;
  }

  // The opening is played in steps, so that a reload comes back to the step it left.
  get act() { return this.online ? this.#mine.act : this.state.act; }
  /** Online: how far somebody else is, or Infinity once they are walking about. */
  actOf(id) { const seat = this.state.seats[id]; return !seat || seat.step === 'intro' ? seat?.act ?? 0 : Infinity; }
  openAct(act) {
    if (this.phase !== 'intro' || !this.story.prologue.acts[act]) return;
    if (this.online) this.#mine.act = act; else this.state.act = act;
    this.#save();
  }
  /** Something is kept from the storm. What is also a clue goes straight into the case book, and costs nobody a turn. */
  rescue(thingId) {
    const thing = this.story.prologue.things.find(t => t.id === thingId);
    if (!thing || this.phase !== 'intro') return;
    this.state.saved.add(thingId);
    if (thing.clue && !this.state.found.has(thing.clue)) {
      this.state.found.add(thing.clue);
      this.state.given++;
      if (this.online) this.state.foundBy[thing.clue] ||= this.me;
    }
    this.#save();
  }
  finishIntro() {
    if (this.phase !== 'intro') return;
    if (this.online) this.#mine.step = 'play'; else this.state.phase = 'play';
    this.#save();
  }
  finishRules() {
    if (this.online) this.#mine.ruled = true; else this.state.ruled = true;
    this.#save();
  }

  lettersFor(id) {
    const deal = this.rules.dealLetters(this.ids.length, this.story.letters.length);
    return this.story.letters.filter((_, i) => deal[i] === this.ids.indexOf(id));
  }
  readLetters(id) {
    if (!this.ids.includes(id)) return;
    this.state.lettersRead.add(id);
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- what happens next

  /**
   * The next thing the table must deal with before anyone walks on, or null.
   * Worked out from saved state alone, so a reload always comes back to the same place.
   */
  next() {
    const s = this.state;
    if (this.online) return this.#nextOnline();
    if (s.phase === 'none') return null;
    if (s.phase === 'intro') return { kind: 'intro' };
    if (s.phase === 'over') return { kind: 'ending' };
    if (s.charges.length > s.chargesSeen) return { kind: 'verdict' };
    const unread = s.dealt && this.ids.find(i => !s.lettersRead.has(i));
    if (unread) return { kind: 'letters', seat: unread };
    const round = this.#roundDue();
    if (round) return s.ruled ? { kind: 'vote', round, seat: this.ids.find(i => !s.votes[round][i]) } : { kind: 'rules' };
    const event = this.story.events.find(e => this.#eventReady(e));
    if (event) return { kind: 'event', id: event.id };
    if (this.actionsLeft <= 0) return { kind: 'handover' };
    return null;
  }

  /** Online, each screen deals with its own part. A vote never holds up the others: only a charge waits for every ballot. */
  #nextOnline() {
    const s = this.state, { phase, me } = this;
    if (phase === 'intro') return { kind: 'intro' };
    if (phase === 'over') return { kind: 'ending' };
    if (s.charges.length > this.#mine.verdicts) return { kind: 'verdict' };
    if (s.dealt && !s.lettersRead.has(me)) return { kind: 'letters', seat: me };
    const round = this.#roundDue();
    if (round && !s.votes[round][me]) return this.#mine.ruled ? { kind: 'vote', round, seat: me } : { kind: 'rules' };
    const event = this.story.events.find(e => this.#eventReady(e));
    return event ? { kind: 'event', id: event.id, elsewhere: Boolean(event.trigger.room) && event.trigger.room !== this.room } : null;
  }

  #eventReady({ id, trigger }) {
    const s = this.state;
    if (this.online && s.played.has(id)) return !this.#mine.heard.includes(id); // it happened to somebody else, and word gets round
    return !s.played.has(id) && this.done(trigger.all) && s.found.size >= trigger.minClues && (!trigger.room || trigger.room === this.room);
  }
  finishEvent(id) {
    if (!this.event(id)) return;
    this.state.played.add(id);
    if (this.online && !this.#mine.heard.includes(id)) this.#mine.heard.push(id);
    this.#save();
  }

  enterRoom(id) {
    if (!this.roomInfo(id)) return;
    if (this.online) {
      this.#mine.room = id;
      if (!this.#mine.been.includes(id)) this.#mine.been.push(id);
    } else this.state.room = id;
    this.state.visited.add(id);
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- turns

  get nextDetective() { return this.ids[(this.state.activeSeat + 1) % this.ids.length]; }

  #spendAction() {
    if (!this.ownScreen) this.state.actionsLeft = Math.max(0, this.state.actionsLeft - 1);
  }
  passLantern() {
    if (this.ownScreen || this.phase !== 'play') return;
    this.state.activeSeat = (this.state.activeSeat + 1) % this.ids.length;
    this.state.actionsLeft = this.rules.NUMBERS.actionsPerTurn;
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- clues and puzzles

  /** Examine an object. Returns {kind: 'clue', clue, isNew}, {kind: 'puzzle', puzzle}, {kind: 'locked', clue, text} or null. */
  inspect(id) {
    const clue = this.clue(id);
    if (!clue || this.phase !== 'play') return null;
    if (this.state.found.has(id)) {
      const behind = this.story.clues.find(c => c.puzzle && c.object && c.room === clue.room && c.requires.includes(id) && !this.state.found.has(c.id));
      return behind && this.done(behind.requires) ? { kind: 'puzzle', puzzle: this.puzzle(behind.puzzle) } : { kind: 'clue', clue, isNew: false };
    }
    if (!this.done(clue.requires)) {
      const locked = clue.puzzle && this.puzzle(clue.puzzle).locked;
      if (locked) return { kind: 'locked', clue, text: locked };
      const first = clue.requires.map(r => this.clue(r)).find(c => c && c.room === clue.room && !this.state.found.has(c.id));
      return first ? this.inspect(first.id) : null;
    }
    if (clue.puzzle) {
      const puzzle = this.puzzle(clue.puzzle);
      if (puzzle.letters && !this.state.dealt) { this.state.dealt = true; this.#save(); }
      return { kind: 'puzzle', puzzle };
    }
    this.#find(clue);
    this.#save();
    return { kind: 'clue', clue, isNew: true };
  }

  #find(clue) {
    this.state.found.add(clue.id);
    if (this.online) this.state.foundBy[clue.id] ||= this.me;
    if (this.state.marked === clue.id) this.state.marked = null;
    this.#spendAction();
  }

  puzzleOpen(id) {
    const puzzle = this.puzzle(id);
    return this.phase === 'play' && !this.state.solved.has(id) && this.done(puzzle.requires);
  }

  /** Try an answer. Failing is free. Returns {ok, text, clue?}, or null when the puzzle cannot be tried. */
  attempt(id, answer) {
    if (!this.puzzle(id) || !this.puzzleOpen(id)) return null;
    const puzzle = this.puzzle(id);
    if (String(answer) !== String(puzzle.answer)) {
      const tries = this.wrongTries[id] = (this.wrongTries[id] ?? -1) + 1;
      return { ok: false, text: puzzle.wrong[tries % puzzle.wrong.length] };
    }
    const clue = this.clue(puzzle.clue);
    this.state.solved.add(id);
    this.#find(clue);
    this.#save();
    return { ok: true, text: puzzle.solved, clue };
  }

  // ------------------------------------------------------------------------------------------- guests

  /** A guest who has been charged says no more. */
  isSilent(guestId) { return this.state.charges.some(c => c.answers.who === guestId); }

  /** Questions that can be put to this guest, new ones first. */
  questionsFor(guestId) {
    const all = this.guest(guestId).questions.map(q => ({ id: q.id, text: q.text, asked: this.state.asked.has(q.id), open: this.done(q.requires) }));
    const fresh = this.isSilent(guestId) ? [] : all.filter(q => q.open && !q.asked);
    return [...fresh, ...all.filter(q => q.asked)].map(({ id, text, asked }) => ({ id, text, asked }));
  }

  /** Returns {lines, isNew, puzzle?}, or null if it cannot be asked now. */
  ask(questionId) {
    const q = this.index.questions.get(questionId);
    if (!q || this.phase !== 'play') return null;
    const isNew = !this.state.asked.has(questionId);
    if (isNew) {
      if (!this.done(q.requires) || this.isSilent(q.guest) || this.actionsLeft <= 0) return null;
      this.state.asked.add(questionId);
      this.#spendAction();
    }
    const heard = questionId + (this.#changed(q) ? LATER : ''), before = this.state.heard.size;
    this.state.heard.add(heard);
    if (isNew || this.state.heard.size > before) this.#save();
    const puzzle = this.story.puzzles.find(p => p.requires.includes(questionId) && this.puzzleOpen(p.id));
    return { lines: this.#answerLines(q, isNew), isNew, puzzle };
  }
  #changed(q) { return Boolean(q.after) && this.done(q.after.requires); }
  /** `first`: what they do before they answer is seen only the first time. */
  #answerLines(q, first) {
    if (this.#changed(q)) return q.after.answer.map(a => ({ ...a, speaker: q.guest })); // the old story no longer stands
    return [...(q.once && first ? [{ expr: q.answer[0].expr, text: q.once, of: q.guest }] : []), ...q.answer.map(a => ({ ...a, speaker: q.guest }))];
  }

  /** What a guest may mutter as somebody passes. It changes once the music has stopped. */
  mutterings(guestId) {
    const { early, late } = this.story.barks[guestId];
    return this.isSilent(guestId) ? [] : this.state.played.has('ev_silence') ? late : early;
  }

  /** Show a found clue to a guest. Always free. */
  showEvidence(clueId, guestId) {
    if (!this.state.found.has(clueId) || this.isSilent(guestId) || this.phase !== 'play') return null;
    const { line, key } = this.#reaction(clueId, guestId);
    this.state.shown.add(key);
    this.#save();
    return { ...line, speaker: guestId };
  }
  #reaction(clueId, guestId) {
    const entry = this.story.confront[clueId]?.[guestId];
    const key = `${clueId}|${guestId}`;
    if (!entry) return { line: this.guest(guestId).default[clueId.length % 2], key };
    if (entry.after && this.done(entry.after.requires)) return { line: { expr: entry.after.expr, text: entry.after.text }, key: `${key}|after` };
    return { line: { expr: entry.expr, text: entry.text }, key };
  }

  greeting(guestId) {
    const guest = this.guest(guestId);
    if (this.isSilent(guestId)) return { ...guest.accused, speaker: guestId };
    const asked = guest.questions.filter(q => this.state.asked.has(q.id));
    const expr = asked.length ? asked.at(-1).answer.at(-1).expr : 'calm';
    return { expr, text: guest.greeting[expr], speaker: guestId };
  }

  /** The shared record of what a guest has said to the table, and nothing else: answers, then remarks on evidence. */
  statements(guestId) {
    const guest = this.guest(guestId);
    const { asked, heard, shown } = this.state, words = answer => answer.map(a => a.text);
    const answers = guest.questions.filter(q => asked.has(q.id)).flatMap(q => {
      const later = heard.has(q.id + LATER), first = heard.has(q.id) || !later;
      return [
        first && { about: q.text, seen: q.once, lines: words(q.answer) },
        later && { about: q.text, changed: first, lines: words(q.after.answer) },
      ].filter(Boolean);
    });
    const remarks = [...shown].map(k => k.split('|')).filter(k => k[1] === guestId).map(([clueId, , after]) => {
      const entry = this.story.confront[clueId]?.[guestId];
      const line = entry ? (after ? entry.after : entry) : guest.default[clueId.length % 2];
      return { about: `Shown: ${this.clue(clueId).title}`, lines: [line.text] };
    });
    return [...answers, ...remarks];
  }

  // ------------------------------------------------------------------------------------------- the Black Ledger

  #votesDone() { return this.rules.ROUNDS.filter(r => this.ids.length && this.ids.every(i => this.state.votes[r][i])); }
  #roundDue() { return this.rules.voteDue(this.state.found.size, this.#votesDone(), this.state.ferryCalled, this.state.given); }

  /** What the ballot shows to one detective. */
  ballot(round, id) {
    const vote = this.rules.VOTES[round], words = this.solo ? vote.solo : vote;
    return {
      title: vote.title, intro: words.intro, stands: this.solo ? this.rules.TEXT.standsSolo : this.rules.TEXT.stands,
      choices: this.rules.voteOrder(round, this.ids.indexOf(id), this.state.seed).map(key => ({ key, ...words[key] })),
    };
  }

  /** Seals a vote for good. Returns {complete}: whether the whole table has now voted. */
  castVote(round, id, choice) {
    const s = this.state;
    if (this.#roundDue() !== round || !s.ids.includes(id) || s.votes[round][id] || !['keep', 'deal'].includes(choice)) return null;
    s.votes[round][id] = choice;
    const envelope = this.rules.envelopeFor(round, choice, s.ids.indexOf(id), s.seed, [...s.found], this.story, [...s.asked]);
    if (envelope) s.envelopes[round][id] = { ...envelope, read: false };
    this.#save();
    return { complete: s.ids.every(i => s.votes[round][i]) };
  }

  /** Online: whose ballots the table is waiting for. */
  get unsealed() {
    const round = this.#roundDue();
    return round ? this.ids.filter(i => !this.state.votes[round][i]) : [];
  }
  /** Online: refuses the collector on behalf of somebody who has gone, in every vote that is due. */
  sealFor(id) {
    for (let round; (round = this.#roundDue()) && this.ids.includes(id) && !this.state.votes[round][id];) this.castVote(round, id, 'keep');
  }

  unreadEnvelope(id) {
    const round = Object.keys(this.state.envelopes).find(r => this.state.envelopes[r][id] && !this.state.envelopes[r][id].read);
    return round ? { round, ...this.state.envelopes[round][id] } : null;
  }
  readEnvelope(round, id) {
    const envelope = this.state.envelopes[round]?.[id];
    if (!envelope) return;
    envelope.read = true;
    this.#save();
  }

  /** What one detective may see of their own dealings. Never anything about anyone else, and never a running debt. */
  privatePages(id) {
    const { VOTES, ROUNDS } = this.rules, s = this.state;
    return {
      letters: this.lettersFor(id),
      choices: ROUNDS.filter(r => s.votes[r][id]).map(r => ({ title: VOTES[r].title, label: (this.solo ? VOTES[r].solo : VOTES[r])[s.votes[r][id]].label })),
      envelopes: Object.values(s.envelopes).map(e => e[id]).filter(e => e?.read).map(({ text, foot }) => ({ text, foot })),
      note: s.notes[id] || '',
    };
  }
  writeNote(id, text) {
    if (!this.ids.includes(id)) return;
    this.state.notes[id] = String(text).slice(0, NOTE_LIMIT);
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- the charge

  /** Safe to show: depends only on how many clues are in the case book. */
  get caseLabel() { return this.rules.caseStrength([...this.state.found], this.story).label; }

  /** What is still missing before anyone can be named, or null. */
  chargeLockText() { return this.chargeGate.text; }

  /** Calls the last vote if it has not been called. The screens ask the table first. Returns whether the charge can be drawn up now. */
  openCharge() {
    if (this.phase !== 'play' || !this.hasEnoughToCharge) return false;
    if (!this.state.ferryCalled) {
      this.state.ferryCalled = true;
      this.#save();
    }
    return !this.#roundDue();
  }

  get chargesLeft() { return this.rules.NUMBERS.attempts - this.state.charges.length; }
  get lastCharge() { return this.state.charges.at(-1) || null; }

  /** What is wrong with a draft charge, in words for the player, or null when it can be signed. */
  chargeProblem({ answers, proofs, signer }) {
    const { SLOTS, TEXT, sameCharge } = this.rules;
    if (!SLOTS.every(k => this.story.accusation[k].choices.some(c => c.id === answers[k]))) return 'Answer all three questions first.';
    if (!SLOTS.every(k => this.state.found.has(proofs[k]))) return 'Each answer needs a proof from the case book.';
    if (new Set(SLOTS.map(k => proofs[k])).size < SLOTS.length) return 'Each proof can be used only once.';
    if (this.state.charges.some(c => sameCharge(c, { answers, proofs }))) return TEXT.chargeSame;
    if (!this.ids.includes(signer)) return 'Somebody has to sign the charge.';
    return null;
  }

  /** Signs a charge. It is saved, and the case closed if it must be, before anything is shown. */
  signCharge({ answers, proofs, signer }) {
    if (this.phase !== 'play' || !this.openCharge() || this.chargesLeft < 1 || this.chargeProblem({ answers, proofs, signer })) return false;
    const pick = from => Object.fromEntries(this.rules.SLOTS.map(k => [k, from[k]]));
    this.state.charges.push({ answers: pick(answers), proofs: pick(proofs), signer });
    if (this.rules.afterCharge(this.state.charges, this.story).over) this.state.phase = 'over';
    this.#save();
    return true;
  }

  /** The result of a failed first charge, in words that do not say which part failed. */
  verdict() { return this.lastCharge && this.phase === 'play' ? this.rules.afterCharge(this.state.charges, this.story).text : null; }
  seenVerdict() {
    if (this.online) this.#mine.verdicts = this.state.charges.length;
    else this.state.chargesSeen = this.state.charges.length;
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- the ending

  /** Everything the ending shows, or null while the case is open. Nothing else may read the sealed votes. */
  ending() {
    if (this.phase !== 'over') return null;
    const s = this.state;
    const result = this.rules.resolveEnding({ ids: s.ids, votes: s.votes, charges: s.charges, found: [...s.found], solutionHints: s.solutionHints }, this.story);
    const accused = this.lastCharge.answers.who;
    const wrong = result.ending === 'escape' && this.story.endings[`wrong_${accused}`];
    return {
      result,
      pages: this.rules.revealPages(result, s.names, s.envelopes),
      scene: this.#asFound(wrong || this.story.endings[result.ending]),
      missed: this.story.clues.filter(c => !s.found.has(c.id)).map(({ id, title, shortNote, room }) => ({ id, title, shortNote, room })),
    };
  }
  /** A line that speaks of a clue nobody found is put another way. */
  #asFound(scene) {
const missing = b => b.without && !this.state.found.has(b.without.clue);
    return scene.beats.some(missing) ? { ...scene, beats: scene.beats.map(b => (missing(b) ? { ...b, text: b.without.text } : b)) } : scene;
  }
  get endingPage() { return this.online ? this.#mine.page : this.state.endingPage; }
  turnEndingPage(page) {
    if (this.online) this.#mine.page = page; else this.state.endingPage = page;
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- hints

  /** The hint on offer: which tier comes next, what it costs, and anything already told about the same clue. */
  hint() {
    const { HINT_TIERS, NUMBERS, hintTarget, hintText } = this.rules, s = this.state;
    const locked = this.story.clues.filter(c => !this.done(c.requires)).map(c => c.id);
    const clue = hintTarget([...s.found], this.story, locked);
    if (!clue) return { clue: null, told: [hintText(null)], next: null };
    const tier = s.hintTiers[clue.id] || 0, next = HINT_TIERS[tier];
    const paid = s.solutionHints * NUMBERS.solutionHintHarm >= NUMBERS.maxHintHarm;
    return {
      clue,
      told: HINT_TIERS.slice(0, tier).map(t => hintText(clue, t.tier)),
      next: next ? { button: next.button, cost: next.costPaid && paid ? next.costPaid : next.cost } : null,
    };
  }
  /** `expected` is how many hints about `clueId` the player had seen: two people asking at once pay once. */
  takeHint(clueId, expected) {
    const { clue, next } = this.hint();
    if (!clue || !next || this.phase !== 'play') return;
    if (clueId && (clue.id !== clueId || (this.state.hintTiers[clue.id] || 0) !== expected)) return;
    const tier = this.state.hintTiers[clue.id] = (this.state.hintTiers[clue.id] || 0) + 1;
    if (tier === this.rules.HINT_TIERS.length) {
      this.state.solutionHints++;
      this.state.marked = clue.id;
    }
    this.#save();
  }

  // ------------------------------------------------------------------------------------------- settings and saving

  setSettings(patch) {
    this.settings = cleanSettings({ ...this.settings, ...patch });
    this.#save();
  }

  /** The case as plain data. With `seat`, only what that detective may know: what others wrote and sealed stays out until the end. */
  pack(seat = null) {
    const state = { ...this.state };
    for (const f of SET_FIELDS) state[f] = [...state[f]];
    if (!seat) return state;
    const own = o => (seat in o ? { [seat]: o[seat] } : {});
    state.notes = own(state.notes);
    if (state.phase !== 'over') {
      state.votes = mapValues(state.votes, round => mapValues(round, (v, id) => (id === seat ? v : SEALED)));
      state.envelopes = mapValues(state.envelopes, own);
    }
    return state;
  }

  /** Online: takes over a case kept elsewhere, seen from `seat`. Throws if it makes no sense. */
  adopt(raw, seat) {
    const state = this.#cleanState(raw);
    if (!state.online || !state.ids.includes(seat)) throw new Error('No online case here.');
    this.state = state;
    this.seat = seat;
  }

  /** Puts the online case down and picks this browser's own case up again. */
  leaveOnline() {
    this.keep = null;
    this.seat = null;
    this.state = blankState();
    this.wrongTries = {};
    this.saveStatus = 'none';
    this.#load();
  }

  /** The settings belong to the browser. The case it had of its own waits beside them. */
  #saveOnline() {
    try {
      let old = null;
      try { old = JSON.parse(this.storage.getItem(SAVE_KEY)); } catch { /* unreadable: nothing worth keeping */ }
      this.storage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, case: null, ...old, settings: this.settings }));
      this.canSave = true;
    } catch {
      this.canSave = false;
    }
    this.keep?.(this.pack());
  }

  #save() {
    if (this.online) { this.#saveOnline(); return; }
    const state = this.pack();
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, settings: this.settings, case: this.inProgress ? state : null }));
      this.canSave = true;
      this.saveStatus = this.inProgress ? 'ok' : 'none';
    } catch {
      this.canSave = false;
    }
  }

  #load() {
    let text;
    try { text = this.storage.getItem(SAVE_KEY); } catch { this.canSave = false; return; }
    if (!text) return;
    this.firstVisit = false;
    try {
      const saved = JSON.parse(text);
      this.settings = cleanSettings(saved.settings);
      if (saved.v !== SAVE_VERSION) throw new Error('Saved by a different version.');
      if (saved.case) {
        this.state = this.#cleanState(saved.case);
        this.saveStatus = 'ok';
      }
    } catch {
      this.saveStatus = 'unreadable';
    }
  }

  /** Rebuilds a state from a save, dropping anything the story no longer knows. Throws if there is no case to rescue. */
  #cleanState(raw) {
    const { ROUNDS, SLOTS, NUMBERS } = this.rules, clean = blankState();
    const ids = [...new Set(list(raw.ids))].filter(i => this.index.detectives.has(i));
    if (!ids.length || !['intro', 'letters', 'rules', 'play', 'over'].includes(raw.phase)) throw new Error('No case in this save.');
    const byDetective = (value, ok) => Object.fromEntries(ids.filter(i => ok(value?.[i])).map(i => [i, value[i]]));

    // Older cases dealt the letters and the rules before anybody walked about.
    const before = raw.dealt === undefined, begun = before && raw.phase !== 'intro';
    Object.assign(clean, {
      phase: ['letters', 'rules'].includes(raw.phase) ? 'play' : raw.phase, ids,
      act: whole(raw.act, 0, this.story.prologue.acts.length - 1), saved: known(raw.saved, new Map(this.story.prologue.things.map(t => [t.id, t]))), given: whole(raw.given, 0, 9),
      dealt: raw.dealt === true || begun, ruled: raw.ruled === true || (before && ['play', 'over'].includes(raw.phase)), seed: whole(raw.seed, 0, 1e6),
      names: this.#cleanNames(ids.map(id => ({ id, name: raw.names?.[id] }))),
      activeSeat: whole(raw.activeSeat, 0, ids.length - 1), actionsLeft: whole(raw.actionsLeft, 0, NUMBERS.actionsPerTurn, NUMBERS.actionsPerTurn),
      room: this.index.rooms.has(raw.room) ? raw.room : 'hall',
      visited: known(raw.visited, this.index.rooms), found: known(raw.found, this.index.clues), asked: known(raw.asked, this.index.questions),
      heard: new Set(list(raw.heard).filter(k => typeof k === 'string' && this.#knownAnswer(k))),
      played: known(raw.played, this.index.events), lettersRead: new Set(list(raw.lettersRead).filter(i => ids.includes(i))),
      shown: new Set(list(raw.shown).filter(k => typeof k === 'string' && this.#knownRemark(k))),
      ferryCalled: raw.ferryCalled === true, solutionHints: whole(raw.solutionHints, 0, 99), endingPage: whole(raw.endingPage, 0, 20),
      marked: this.index.clues.has(raw.marked) ? raw.marked : null,
      notes: byDetective(raw.notes, t => typeof t === 'string'),
    });
    if (raw.online === true && ids.length > 1) {
      clean.online = true;
      for (const id of ids) clean.seats[id] = this.#cleanSeat(raw.seats?.[id], before);
      for (const c of clean.found) if (ids.includes(raw.foundBy?.[c])) clean.foundBy[c] = raw.foundBy[c];
    }
    clean.solved = new Set(this.story.puzzles.filter(p => clean.found.has(p.clue)).map(p => p.id));
    for (const r of ROUNDS) clean.votes[r] = byDetective(raw.votes?.[r], v => v === 'keep' || v === 'deal' || (clean.online && v === SEALED));
    for (const r of Object.keys(clean.envelopes)) clean.envelopes[r] = byDetective(raw.envelopes?.[r], e => typeof e?.text === 'string');
    for (const c of this.story.clues) if (raw.hintTiers?.[c.id]) clean.hintTiers[c.id] = whole(raw.hintTiers[c.id], 0, this.rules.HINT_TIERS.length);
    clean.charges = list(raw.charges).slice(0, NUMBERS.attempts).filter(c => c && ids.includes(c.signer)
      && SLOTS.every(k => this.story.accusation[k].choices.some(x => x.id === c.answers?.[k]) && this.index.clues.has(c.proofs?.[k])));
    clean.chargesSeen = whole(raw.chargesSeen, 0, clean.charges.length);
    const settled = clean.charges.length > 0 && this.rules.afterCharge(clean.charges, this.story).over;
    if (settled) clean.phase = 'over';
    else if (clean.phase === 'over') clean.phase = 'play';
    return clean;
  }

  #cleanSeat(raw, before) {
    const step = ['letters', 'rules', 'play'].includes(raw?.step) ? 'play' : 'intro';
    return {
      step, act: whole(raw?.act, 0, this.story.prologue.acts.length - 1), ruled: raw?.ruled === true || (before && raw?.step === 'play'),
      room: this.index.rooms.has(raw?.room) ? raw.room : 'hall',
      been: [...known(raw?.been, this.index.rooms)], heard: [...known(raw?.heard, this.index.events)],
      verdicts: whole(raw?.verdicts, 0, this.rules.NUMBERS.attempts), page: whole(raw?.page, 0, 20),
    };
  }

  #knownAnswer(key) {
    const [id, after] = key.split('|'), q = this.index.questions.get(id);
    return Boolean(q) && (!after || Boolean(q.after));
  }
  #knownRemark(key) {
    const [clueId, guestId, after] = key.split('|');
    return this.index.clues.has(clueId) && this.index.guests.has(guestId) && (!after || Boolean(this.story.confront[clueId]?.[guestId]?.after));
  }
}

const mapValues = (o, fn) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(v, k)]));
const list = value => (Array.isArray(value) ? value : []);
const known = (value, index) => new Set(list(value).filter(id => index.has(id)));
const whole = (value, min, max, fallback = min) => (Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback);

function cleanSettings(raw) {
  const volume = (value, fallback) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback);
  return {
    sound: volume(raw?.sound, DEFAULT_SETTINGS.sound),
    music: volume(raw?.music, DEFAULT_SETTINGS.music),
    voice: volume(raw?.voice, DEFAULT_SETTINGS.voice),
    textSpeed: TEXT_SPEEDS.includes(raw?.textSpeed) ? raw.textSpeed : DEFAULT_SETTINGS.textSpeed,
    zoom: typeof raw?.zoom === 'number' && raw.zoom >= .2 && raw.zoom <= 5 ? raw.zoom : DEFAULT_SETTINGS.zoom,
    reducedMotion: raw?.reducedMotion === true,
    tapToSeal: raw?.tapToSeal === true,
    noHurry: raw?.noHurry === true,
    living: raw?.living !== false,
  };
}

export const game = new Case();
