// A pretend table of players, used by the tests. It only does what the screens allow: it walks through open doors,
// examines what can be examined, asks what can be asked, and deals with whatever game.next() puts in front of it.
import { Case } from '../src/case.js';
import * as story from '../src/data/story.js';

export const CAST = ['ash', 'reed', 'third', 'fourth'];

/** Browser storage that lives in memory. */
export function memory(initial = {}) {
  const data = { ...initial };
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); } };
}

export const open = (storage, seed = 0.42) => new Case({ storage, random: () => seed });

export function newTable(players, { storage = memory(), seed } = {}) {
  const game = open(storage, seed);
  game.newCase(CAST.slice(0, players).map(id => ({ id })));
  return { game, storage };
}

/** Handles everything that is due. vote(round, id) picks the ballots. */
export function settle(game, vote = () => 'keep') {
  for (let step, guard = 0; (step = game.next()); guard++) {
    if (guard > 60) throw new Error(`Stuck on ${JSON.stringify(step)}`);
    if (step.kind === 'intro') game.finishIntro();
    else if (step.kind === 'letters') game.readLetters(step.seat);
    else if (step.kind === 'rules') { game.finishRules(); game.enterRoom('hall'); }
    else if (step.kind === 'vote') game.castVote(step.round, step.seat, vote(step.round, step.seat));
    else if (step.kind === 'event') game.finishEvent(step.id);
    else if (step.kind === 'handover') game.passLantern();
    else if (step.kind === 'verdict') game.seenVerdict();
    else if (step.kind === 'ending') return;
  }
}

/** Plays until nothing new can be found, or until `stopAt` clues. `puzzles: false` leaves every lock shut. */
export function investigate(game, { vote, stopAt = Infinity, puzzles = true, skip = [] } = {}) {
  settle(game, vote);
  const enough = () => game.found.size >= stopAt;
  for (let round = 0, before = -1; round < 12 && before !== progress(game); round++) {
    before = progress(game);
    for (const room of walk(game)) {
      game.enterRoom(room);
      settle(game, vote);
      for (const clue of story.clues.filter(c => c.room === room && !skip.includes(c.id))) {
        if (enough()) return;
        if (game.canInspect(clue.id) && !game.found.has(clue.id)) examine(game, clue.id, puzzles);
        settle(game, vote);
      }
      for (const guest of story.guests.filter(g => game.guestRoom(g.id) === room)) {
        for (let q; !enough() && (q = game.questionsFor(guest.id).find(x => !x.asked));) {
          const { puzzle } = game.ask(q.id);
          if (puzzle && puzzles && !skip.includes(puzzle.clue)) game.attempt(puzzle.id, puzzle.answer);
          settle(game, vote);
        }
      }
    }
  }
}

/** Does what naming a killer asks for besides clues: sees every room and puts one question to each guest. */
export function meetEveryone(game, vote) {
  for (const room of walk(game)) { game.enterRoom(room); settle(game, vote); }
  for (const guest of story.guests.filter(g => game.chargeGate.guests.includes(g.id))) {
    game.ask(game.questionsFor(guest.id).find(q => !q.asked).id);
    settle(game, vote);
  }
}
const progress = game => game.flags.size + game.visited.size;

function examine(game, id, puzzles) {
  const seen = game.inspect(id);
  if (seen?.kind === 'puzzle' && puzzles) game.attempt(seen.puzzle.id, seen.puzzle.answer);
}

/** Every room that can be reached from here through open doors, in walking order. */
function walk(game) {
  const order = [game.room];
  for (let i = 0; i < order.length; i++) for (const d of game.doors(order[i])) if (d.open && !order.includes(d.to)) order.push(d.to);
  return order;
}

export const RIGHT = {
  answers: { who: 'felix', why: 'fund', how: 'record' },
  proofs: { who: 'cloakroom_book', why: 'torn_envelope', how: 'gramophone' },
};

/** Calls the last vote, then signs. */
export function charge(game, { answers = {}, proofs = {}, signer = game.active, vote } = {}) {
  if (!game.openCharge()) { settle(game, vote); game.openCharge(); }
  return game.signCharge({ answers: { ...RIGHT.answers, ...answers }, proofs: { ...RIGHT.proofs, ...proofs }, signer });
}
