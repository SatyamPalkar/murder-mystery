import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as story from '../src/data/story.js';
import { ROUNDS, NUMBERS, TEXT } from '../src/data/rules.js';
import { SAVE_KEY } from '../src/case.js';
import { readFileSync } from 'node:fs';
import { CAST, RIGHT, memory, open, newTable, settle, investigate, meetEveryone, charge } from './play.mjs';

const deal = () => 'deal';
const WRONG = { who: 'vera', why: 'fame', how: 'partner' };
/** Everything about a case that a reload could lose. */
const snapshot = game => JSON.stringify({
  next: game.next(), flags: [...game.flags].toSorted(), visited: [...game.visited], active: game.active, left: game.actionsLeft, room: game.room,
  charges: game.state.charges, votes: game.state.votes, pages: game.ids.map(i => game.privatePages(i)), ending: game.ending(), names: game.state.names, page: game.endingPage,
});
const assertSurvivesReload = (game, storage, when) => assert.equal(snapshot(open(storage)), snapshot(game), when);

describe('The case can be solved from a new game', () => {
  for (const n of [1, 2, 3, 4]) test(`${n} player${n > 1 ? 's' : ''} can find all ${story.clues.length} clues, ask every question and win a confession`, () => {
    const { game } = newTable(n);
    investigate(game);
    assert.equal(game.found.size, story.clues.length);
    assert.ok(story.guests.every(g => g.questions.every(q => game.flags.has(q.id))), 'every question');
    assert.ok(story.events.every(e => game.flags.has(e.id)), 'every staged moment');
    assert.ok(charge(game));
    assert.equal(game.ending().result.ending, 'confession');
  });

  test('You can reach the point of naming a killer without opening a single lock', () => {
    const { game } = newTable(2);
    investigate(game, { puzzles: false });
    assert.ok(game.hasEnoughToCharge);
    assert.ok(charge(game));
  });

  test('Missing any one clue never makes the case impossible to win', () => {
    for (const missing of story.clues) {
      const { game } = newTable(1);
      investigate(game, { skip: [missing.id] });
      const used = new Set(), proofs = {};
      for (const k of ['why', 'how', 'who']) {
        proofs[k] = story.accusation[k].proofs.find(p => game.found.has(p) && !used.has(p));
        used.add(proofs[k]);
      }
      assert.ok(charge(game, { proofs }), `without ${missing.id}`);
      assert.notEqual(game.ending().result.ending, 'escape', `without ${missing.id}`);
    }
  });

  test('The hints alone lead to every clue', () => {
    const { game } = newTable(1);
    settle(game);
    for (let i = 0; i < 60 && game.found.size < story.clues.length; i++) {
      const { clue } = game.hint();
      game.takeHint();
      if (!game.done(clue.requires)) { investigate(game, { stopAt: game.found.size + 1 }); continue; }
      game.enterRoom(clue.room);
      if (clue.puzzle) game.attempt(clue.puzzle, game.puzzle(clue.puzzle).answer); else game.inspect(clue.id);
      settle(game);
    }
    assert.equal(game.found.size, story.clues.length);
  });
});

describe('Every ending can be reached', () => {
  const play = (n, vote, ...charges) => {
    const { game } = newTable(n);
    investigate(game, { vote });
    for (const c of charges) { charge(game, { ...c, vote }); if (game.phase !== 'over') settle(game, vote); }
    return game.ending();
  };
  test('Confession: a perfect charge with a strong case', () => assert.equal(play(2, undefined, {}).scene, story.endings.confession));
  test('Confession: nobody looks at the scrap of silk if it was never found', () => {
    const { game } = newTable(2);
    investigate(game, { skip: ['torn_silk'] }); assert.ok(charge(game));
    assert.doesNotMatch(game.ending().scene.beats[0].text, /silk/);
  });
  test('Arrest: a perfect charge weakened by deals with the collector', () => assert.equal(play(2, deal, {}).scene, story.endings.arrest));
  test('Arrest: the right killer but part of the charge fails twice', () => {
    assert.equal(play(1, undefined, { answers: { why: 'fame' } }, { answers: { why: 'old_love' } }).scene, story.endings.arrest);
  });
  test('Escape: the right killer with almost no proof', () => {
    const bad = { why: 'fame', how: 'partner' };
    assert.equal(play(1, undefined, { answers: bad }, { answers: { ...bad, why: 'old_love' } }).scene, story.endings.escape);
  });
  test('Accusing Vera twice lets the killer go and tells Vera’s ending', () => {
    assert.equal(play(3, undefined, { answers: WRONG }, { answers: { ...WRONG, why: 'inheritance' } }).scene, story.endings.wrong_vera);
  });
  test('Accusing Iris last lets the killer go and tells Iris’s ending', () => {
    assert.equal(play(2, undefined, { answers: WRONG }, { answers: { ...WRONG, who: 'iris' } }).scene, story.endings.wrong_iris);
  });
  test('The ending reads out all three votes and lists the clues you missed', () => {
    const { game } = newTable(2);
    investigate(game, { stopAt: 9 });
    meetEveryone(game);
    const [who, why, how] = game.found;
    for (const answers of [WRONG, { ...WRONG, who: 'iris' }]) assert.ok(charge(game, { answers, proofs: { who, why, how } }));
    assert.deepEqual(game.ending().pages.filter(p => p.kind === 'vote').map(p => p.roundId), ROUNDS);
    assert.equal(game.ending().missed.length, story.clues.length - 9);
  });
});

describe('Naming the wrong person has a price', () => {
  const ready = n => { const t = newTable(n); investigate(t.game); return t; };

  test('You cannot name anyone before nine clues', () => {
    const { game } = newTable(1);
    investigate(game, { stopAt: 8 });
    meetEveryone(game);
    assert.equal(game.openCharge(), false);
    assert.equal(game.chargeLockText(), 'Before you can name anyone, you must find 1 more clue.');
    assert.equal(charge(game), false);
  });
  test('Nine clues are not enough until you have seen five rooms and questioned every guest', () => {
    const { game } = newTable(1);
    settle(game);
    for (const id of ['hall_clock', 'invitation', 'body', 'torn_silk', 'open_window', 'torn_envelope', 'deeds_letter', 'gramophone', 'programme']) { game.inspect(id); settle(game); }
    assert.equal(game.found.size, 9);
    for (const id of ['study', 'music', 'garden']) game.enterRoom(id);
    settle(game);
    game.ask('q_felix_where');
    assert.equal(game.chargeLockText(), 'Before you can name anyone, you must see 1 more room, and question Vera Vale and Iris Bell.');
    assert.equal(game.openCharge(), false);
    assert.equal(game.state.ferryCalled, false, 'the last vote is not called by asking too early');
    game.enterRoom('gallery');
    game.showEvidence('body', 'vera');
    assert.deepEqual(game.chargeGate.guests, ['vera', 'iris'], 'showing evidence is not a question');
    game.ask('q_vera_where');
    game.ask('q_iris_saw');
    assert.equal(game.chargeLockText(), null);
    assert.ok(game.hasEnoughToCharge);
  });
  test('Once a charge has been made you can always make the second', () => {
    const { game } = newTable(1);
    investigate(game);
    charge(game, { answers: WRONG });
    game.state.asked.clear();
    assert.ok(game.hasEnoughToCharge);
  });
  test('A failed first charge says in words how well it holds, but not which part or how many', () => {
    const { game } = ready(2);
    charge(game, { answers: { who: 'vera' } });
    assert.ok(game.verdict().startsWith(TEXT.verdictMost));
    assert.ok(!/Vera|Felix|Iris|\d/.test(game.verdict()));
  });
  test('The person you accused will not answer again, but their old answers stay in the notebook', () => {
    const { game } = ready(1);
    charge(game, { answers: { who: 'vera' } });
    assert.ok(game.isSilent('vera'));
    assert.equal(game.showEvidence('body', 'vera'), null);
    assert.ok(game.questionsFor('vera').every(q => q.asked));
    assert.ok(game.statements('vera').length > 0);
  });
  test('The case book holds only what a guest really said to you', () => {
    const felix = story.guests.find(g => g.id === 'felix'), q = felix.questions.find(x => x.id === 'q_felix_record'), texts = answer => answer.map(a => a.text);
    const book = game => game.statements('felix').filter(s => s.about === q.text).map(s => s.lines);
    const admit = game => { for (const id of ['q_vera_cough', 'q_felix_where', 'q_felix_cough']) game.state.asked.add(id); };
    const late = newTable(1).game; settle(late); late.state.found.add('gramophone'); admit(late);
    assert.deepEqual(late.ask(q.id).lines.map(l => l.text), texts(q.after.answer));
    assert.deepEqual(book(late), [texts(q.after.answer)], 'asked only after he owned up: the old lie was never told');
    const { game, storage } = newTable(1); settle(game); game.state.found.add('gramophone');
    game.ask(q.id); assert.deepEqual(book(game), [texts(q.answer)]);
    admit(game); assert.deepEqual(book(game), [texts(q.answer)], 'nothing changes until he is asked again');
    game.ask(q.id); assert.deepEqual(book(game), [texts(q.answer), texts(q.after.answer)]);
    assert.deepEqual(book(open(storage)), [texts(q.answer), texts(q.after.answer)], 'and it is still so after a reload');
  });
  test('What guests mutter changes once the music has stopped, and an accused guest mutters nothing', () => {
    const { game } = ready(1);
    game.state.played.delete('ev_silence'); assert.deepEqual(game.mutterings('iris'), story.barks.iris.early);
    game.state.played.add('ev_silence'); assert.deepEqual(game.mutterings('iris'), story.barks.iris.late);
    charge(game, { answers: { who: 'iris' } }); assert.deepEqual(game.mutterings('iris'), []);
  });
  test('Making the same charge twice is refused and costs nothing', () => {
    const { game } = ready(1);
    charge(game, { answers: { who: 'vera' } });
    assert.equal(charge(game, { answers: { who: 'vera' } }), false);
    assert.equal(game.chargesLeft, 1);
  });
  test('There is never a third charge', () => {
    const { game } = ready(1);
    charge(game, { answers: WRONG });
    charge(game, { answers: { ...WRONG, who: 'iris' } });
    assert.equal(game.phase, 'over');
    assert.equal(charge(game), false);
  });
  test('A charge needs three answers, three different proofs you have found, and a signature', () => {
    const { game } = newTable(2);
    investigate(game, { stopAt: 9 });
    const proofs = [...game.found].slice(0, 3), draft = { answers: RIGHT.answers, proofs: { who: proofs[0], why: proofs[1], how: proofs[2] }, signer: 'ash' };
    assert.equal(game.chargeProblem(draft), null);
    assert.ok(game.chargeProblem({ ...draft, answers: { who: 'felix' } }));
    assert.ok(game.chargeProblem({ ...draft, proofs: { ...draft.proofs, how: proofs[0] } }));
    assert.ok(game.chargeProblem({ ...draft, proofs: { ...draft.proofs, how: story.clues.find(c => !game.found.has(c.id)).id } }));
    assert.ok(game.chargeProblem({ ...draft, signer: 'fourth' }));
  });
});

describe('Votes stay secret until the ending', () => {
  /** Everything the screens can show to one detective while the case is open. */
  const seenBy = (game, id) => JSON.stringify({
    pages: game.privatePages(id), envelope: game.unreadEnvelope(id), next: game.next(), flags: [...game.flags], label: game.caseLabel,
    hint: game.hint(), ending: game.ending(), verdict: game.verdict(), active: game.active, left: game.actionsLeft,
  });
  for (const n of [2, 3, 4]) test(`With ${n} players, nothing on screen changes when somebody else betrays you`, () => {
    const views = ['keep', 'deal'].map(others => {
      const { game } = newTable(n);
      investigate(game, { vote: (_, id) => (id === 'ash' ? 'keep' : others) });
      charge(game, { answers: { who: 'vera' }, vote: (_, id) => (id === 'ash' ? 'keep' : others) });
      return seenBy(game, 'ash');
    });
    assert.equal(views[0], views[1]);
  });
  test('Nobody can read the ending early', () => {
    const { game } = newTable(2);
    investigate(game);
    assert.equal(game.ending(), null);
  });
  test('Private pages never show another player’s letters, choices or envelope', () => {
    const { game } = newTable(2);
    game.writeNote('reed', 'I took it.');
    investigate(game, { vote: (_, id) => (id === 'reed' ? 'deal' : 'keep') });
    const ash = JSON.stringify(game.privatePages('ash'));
    assert.ok(!ash.includes('I took it.') && !ash.includes('Pocket it') && !ash.includes('crossed out'));
    for (const l of game.lettersFor('reed')) assert.ok(!ash.includes(l.text));
  });
  test('Everyone gets an envelope after a vote, so having one gives nothing away', () => {
    const { game } = newTable(4);
    investigate(game, { stopAt: 3, vote: (_, id) => (id === 'ash' ? 'deal' : 'keep') });
    settle(game, (_, id) => (id === 'ash' ? 'deal' : 'keep'));
    for (const id of CAST) assert.ok(game.unreadEnvelope(id), id);
  });
  test('A sealed vote cannot be changed, even after reloading', () => {
    const { game, storage } = newTable(2);
    settle(game);
    for (const id of ['hall_clock', 'invitation', 'body']) game.inspect(id);
    game.finishRules();
    assert.deepEqual(game.castVote('receipt', 'ash', 'deal'), { complete: false });
    const again = open(storage);
    assert.equal(again.castVote('receipt', 'ash', 'keep'), null);
    assert.deepEqual(again.next(), { kind: 'vote', round: 'receipt', seat: 'reed' });
    assert.equal(again.state.votes.receipt.ash, 'deal');
  });
});

describe('Turns are shared out fairly', () => {
  test('After three discoveries the lantern moves to the next player', () => {
    const { game } = newTable(2);
    settle(game);
    for (const id of ['hall_clock', 'invitation']) game.inspect(id);
    assert.equal(game.next(), null);
    game.ask('q_vera_where');
    assert.deepEqual(game.next(), { kind: 'handover' });
    assert.equal(game.ask('q_vera_heard'), null, 'no fourth action');
    game.passLantern();
    assert.equal(game.active, 'reed');
    assert.equal(game.actionsLeft, 3);
  });
  test('Looking again, failing a puzzle, showing evidence and taking a hint cost nothing', () => {
    const { game } = newTable(3);
    settle(game);
    game.inspect('hall_clock');
    game.inspect('hall_clock');
    game.attempt('box', [0, 0, 0]);
    game.showEvidence('hall_clock', 'vera');
    game.takeHint();
    assert.equal(game.actionsLeft, 2);
  });
  test('A player on their own never runs out of turns', () => {
    const { game } = newTable(1);
    investigate(game);
    assert.equal(game.actionsLeft, Infinity);
  });
  test('A vote that is due comes before the lantern is passed', () => {
    const { game } = newTable(2);
    settle(game);
    for (const id of ['hall_clock', 'invitation', 'body']) game.inspect(id);
    assert.equal(game.next().kind, 'rules', 'the first time, the rules are explained first');
    game.finishRules();
    assert.equal(game.next().kind, 'vote');
  });
});

describe('Puzzles accept the right answer and nothing else', () => {
  const accounts = ['q_felix_where', 'q_iris_saw']; // both must have spoken before the pollen means anything
  const unlock = { box: [], piano: ['piano_keys'], plates: ['hall_clock', 'programme'], cough_time: [] };
  const wrong = { box: [[6, 4, 7], [8, 4, 6]], piano: [['E', 'G', 'D', 'C'], ['E']], plates: ['plate_7', 'plate_1'], cough_time: ['9:21', '9:19'] };
  const names = { box: 'The red box', piano: 'The piano', plates: 'The camera plates', cough_time: 'The cough' };
  for (const p of story.puzzles) test(`${names[p.id]}: wrong answers fail for free, the right one gives its clue`, () => {
    const { game } = newTable(1);
    settle(game);
    if (p.id === 'piano') for (const q of accounts) game.ask(q);
    for (const id of unlock[p.id]) game.inspect(id);
    if (p.id === 'cough_time') game.ask('q_vera_heard');
    for (const answer of wrong[p.id]) assert.equal(game.attempt(p.id, answer).ok, false);
    assert.ok(!game.found.has(p.clue));
    assert.equal(game.attempt(p.id, p.answer).ok, true);
    assert.ok(game.found.has(p.clue));
    assert.equal(game.attempt(p.id, p.answer), null, 'a solved puzzle stays solved');
  });
  test('The camera explains itself before you know the times, and the cough waits for Vera', () => {
    const { game } = newTable(1);
    settle(game);
    assert.equal(game.inspect('plate_camera').kind, 'locked');
    assert.equal(game.attempt('cough_time', '9:20'), null);
  });
  test('The piano shows its keys first, and only then asks for the tune', () => {
    const { game } = newTable(1);
    settle(game);
    for (const q of accounts) {
      assert.equal(game.canInspect('piano_keys'), false, 'nothing to see before Felix and Iris have both spoken');
      game.ask(q);
    }
    assert.equal(game.inspect('piano_drawer').clue.id, 'piano_keys');
    assert.equal(game.inspect('piano_drawer').puzzle.id, 'piano');
    assert.equal(game.inspect('piano_keys').puzzle.id, 'piano');
  });
  test('The terrace door stays hidden until the study window has been examined', () => {
    const { game } = newTable(1);
    settle(game);
    const terrace = () => game.doors('study').find(d => d.to === 'garden').open && game.doors('garden').find(d => d.to === 'study').open;
    assert.equal(terrace(), false);
    game.inspect('open_window');
    assert.equal(terrace(), true);
  });
});

describe('Hints help without spoiling', () => {
  test('The first two hints are free and the third says what it costs before you take it', () => {
    const { game } = newTable(1);
    settle(game);
    assert.equal(game.hint().next.cost, 'Free');
    game.takeHint(); game.takeHint();
    assert.match(game.hint().next.cost, /Weakens the case/);
    assert.equal(game.state.solutionHints, 0);
    game.takeHint();
    assert.equal(game.state.solutionHints, 1);
    assert.ok([...game.flags].some(f => f.startsWith('mark_')));
  });
  test('No hint ever names the killer', () => {
    for (const c of story.clues) assert.ok(!/Felix|killer/.test((c.hints || []).join(' ')), c.id);
  });
});

describe('Closing the page never loses the case', () => {
  for (const n of [1, 2, 4]) test(`Reloading at every step of a ${n}-player case brings back exactly the same moment`, () => {
    const { game, storage } = newTable(n);
    const vote = (r, id) => { assertSurvivesReload(game, storage, `voting ${r}`); return id === 'ash' ? 'deal' : 'keep'; };
    assertSurvivesReload(game, storage, 'opening');
    for (const act of story.prologue.acts.keys()) { game.openAct(act); assert.equal(open(storage).act, act); assertSurvivesReload(game, storage, `step ${act} of the opening`); }
    game.rescue('papers'); assertSurvivesReload(game, storage, 'something saved from the storm');
    game.finishIntro();
    game.enterRoom('study'); game.inspect('dispatch_box');
    for (const id of game.ids) { assert.deepEqual(game.next(), { kind: 'letters', seat: id }); assertSurvivesReload(game, storage, 'letters'); game.readLetters(id); }
    assert.equal(game.next(), null);
    for (const stopAt of [1, 2, 3, 5, 7, 9, 14, Infinity]) {
      investigate(game, { stopAt, vote });
      assertSurvivesReload(game, storage, `${stopAt} clues`);
    }
    charge(game, { answers: { who: 'iris' }, vote });
    assert.equal(open(storage).next().kind, 'verdict', 'the result is shown again');
    assert.equal(open(storage).chargesLeft, 1, 'the charge is not given back');
    game.seenVerdict();
    charge(game);
    game.turnEndingPage(3);
    assertSurvivesReload(game, storage, 'ending');
  });
  test('An older or damaged save shows a message instead of a blank game', () => {
    for (const bad of ['', '{', 'null', '[]', '42', '{"v":99,"case":{}}', '{"v":1,"case":{"phase":"play"}}', '{"v":1,"case":{"phase":"play","ids":["nobody"]}}', '{"v":1,"case":7}']) {
      const game = open(memory({ [SAVE_KEY]: bad }));
      assert.equal(game.phase, 'none', bad);
      assert.equal(game.saveStatus, bad ? 'unreadable' : 'none', bad);
      game.newCase([{ id: 'ash' }]);
      assert.equal(game.saveStatus, 'ok');
    }
  });
  test('A case saved by the earlier version of this game can be continued and finished', () => {
    const game = open(memory({ [SAVE_KEY]: readFileSync(new URL('old-save.json', import.meta.url), 'utf8') }));
    assert.equal(game.saveStatus, 'ok');
    assert.equal(game.found.size, 9);
    assert.equal(game.privatePages('ash').note, 'From the old version.');
    assert.match(game.unreadEnvelope('ash').text, /crossed out/, 'an envelope sealed under the old rules can still be read');
    assert.match(game.chargeLockText(), /see 1 more room, and question/, 'it had nine clues, but now needs more');
    meetEveryone(game);
    assert.ok(charge(game, { answers: WRONG, proofs: { who: 'body', why: 'invitation', how: 'cough' } }));
    settle(game);
    investigate(game);
    assert.ok(charge(game));
    assert.ok(game.ending().pages.length);
  });
  test('A save with nonsense in it is repaired and can still be played to the end', () => {
    const { game, storage } = newTable(2);
    investigate(game, { stopAt: 5 });
    const good = JSON.parse(storage.data[SAVE_KEY]).case;
    const junk = [null, 7, 'x', ['nothing', null, 3], { ash: 5 }];
    for (const field of Object.keys(good).filter(f => !['ids', 'phase'].includes(f))) for (const value of junk) {
      const broken = open(memory({ [SAVE_KEY]: JSON.stringify({ v: 1, settings: value, case: { ...good, [field]: value } }) }));
      assert.equal(broken.saveStatus, 'ok', field);
      investigate(broken);
      assert.ok(charge(broken), `${field} = ${JSON.stringify(value)}`);
      assert.ok(broken.ending().pages.length);
    }
  });
  test('The game still plays when the browser refuses to save', () => {
    const refuse = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    for (const storage of [refuse, null]) {
      const { game } = newTable(2, { storage });
      investigate(game);
      assert.ok(charge(game));
      assert.equal(game.canSave, false);
    }
  });
  test('The original game’s save is never touched', () => {
    const { game, storage } = newTable(1, { storage: memory({ 'blackmere32-v1': 'old case' }) });
    investigate(game);
    charge(game);
    assert.equal(storage.data['blackmere32-v1'], 'old case');
    assert.deepEqual(Object.keys(storage.data).toSorted(), [SAVE_KEY, 'blackmere32-v1'].toSorted());
  });
  test('Settings are kept, and a silly setting falls back to normal', () => {
    const storage = memory(), game = open(storage);
    game.setSettings({ textSpeed: 'fast', sound: 0 });
    assert.equal(open(storage).settings.textSpeed, 'fast');
    game.setSettings({ textSpeed: 'warp', sound: 9 });
    assert.equal(open(storage).settings.textSpeed, 'normal');
    assert.ok(open(storage).settings.sound <= 1);
  });
});

describe('The opening', () => {
  const { prologue } = story, clueThings = prologue.things.filter(t => t.clue);
  test('What is saved from the storm goes into the case book without costing a turn, and nothing else does', () => {
    const { game } = newTable(2), left = game.actionsLeft;
    for (const t of prologue.things) game.rescue(t.id);
    assert.deepEqual([...game.found].sort(), clueThings.map(t => t.clue).sort());
    assert.equal(game.actionsLeft, left);
    game.rescue('a goldfish'); assert.equal(game.state.saved.size, prologue.things.length);
    game.finishIntro(); game.enterRoom('study');
    assert.equal(game.next(), null, 'the collector lets them look round first');
  });
  test('Whatever the storm takes can still be found the ordinary way, and so can everything after skipping', () => {
    const { game } = newTable(1);
    game.finishIntro(); game.enterRoom('study');
    for (const t of clueThings) assert.ok(game.inspect(t.clue).isNew, t.id);
  });
  test('The first offer waits a little longer for those who saved clues, and comes in good time all the same', () => {
    for (const saved of [0, 1, 3]) {
      const { game } = newTable(1);
      for (const t of clueThings.slice(0, saved)) game.rescue(t.id);
      game.finishIntro(); game.enterRoom('hall');
      for (const id of ['hall_clock', 'invitation', 'body', 'torn_silk', 'gramophone']) { if (game.next()) break; game.inspect(id); }
      assert.equal(game.next().kind, 'rules'); assert.equal(game.found.size, 3 + Math.min(saved, 2));
    }
  });
  test('The whole case can be solved after playing the opening to the end', () => {
    const { game } = newTable(2);
    for (const t of prologue.things) game.rescue(t.id);
    investigate(game); meetEveryone(game); assert.ok(charge(game)); assert.equal(game.ending().result.ending, 'confession');
  });
  test('Private letters are handed over once somebody has looked at the red box, and only then', () => {
    const { game } = newTable(2);
    settle(game); game.enterRoom('study'); assert.equal(game.next(), null); assert.equal(game.state.lettersRead.size, 0);
    assert.equal(game.inspect('dispatch_box').kind, 'puzzle'); assert.deepEqual(game.next(), { kind: 'letters', seat: 'ash' });
    game.readLetters('ash'); assert.deepEqual(game.next(), { kind: 'letters', seat: 'reed' }); game.readLetters('reed'); assert.equal(game.next(), null);
  });
  test('A case that was saved at its letters or its rules, before the opening was played, goes on from there', () => {
    const { game, storage } = newTable(2), before = JSON.parse(storage.data[SAVE_KEY]);
    for (const key of ['act', 'saved', 'given', 'dealt', 'ruled']) delete before.case[key];
    const from = patch => open(memory({ [SAVE_KEY]: JSON.stringify({ ...before, case: { ...before.case, ...patch } }) }));
    assert.deepEqual(from({ phase: 'letters', lettersRead: ['ash'] }).next(), { kind: 'letters', seat: 'reed' });
    assert.equal(from({ phase: 'rules', lettersRead: ['ash', 'reed'] }).next(), null);
    const later = from({ phase: 'play', lettersRead: ['ash', 'reed'], found: ['hall_clock', 'invitation', 'body'] }); assert.equal(later.next().kind, 'vote', 'they have read the rules before');
    assert.equal(game.phase, 'intro');
  });
});

describe('Players and names', () => {
  test('Names can be changed, are kept short, and two players never end up with the same one', () => {
    const game = open(memory());
    game.newCase([{ id: 'reed', name: '  Ada   Lovelace the Third ' }, { id: 'ash', name: 'Bob' }, { id: 'third', name: 'bob' }, { id: 'fourth', name: '' }]);
    assert.deepEqual(game.ids.map(i => game.nameOf(i)), ['Ada Lovelace t', 'Bob', 'bob 2', 'Wren']);
  });
  test('Seats follow the order in which detectives were picked', () => {
    const game = open(memory());
    game.newCase([{ id: 'fourth' }, { id: 'ash' }]);
    assert.equal(game.active, 'fourth');
  });
  test('Between them the players always hold all four letters', () => {
    for (const n of [1, 2, 3, 4]) {
      const { game } = newTable(n);
      assert.equal(game.ids.flatMap(i => game.lettersFor(i)).length, 4);
      assert.ok(game.ids.every(i => game.lettersFor(i).length));
    }
  });
  test('A new case starts clean', () => {
    const { game } = newTable(2);
    investigate(game);
    game.newCase([{ id: 'ash' }]);
    assert.equal(game.found.size + game.visited.size + game.flags.size, 0);
    assert.equal(game.actionsLeft, Infinity);
    assert.equal(NUMBERS.attempts, game.chargesLeft);
  });
});
