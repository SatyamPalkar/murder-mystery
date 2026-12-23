import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as story from '../src/data/story.js';
import { SAVE_KEY } from '../src/case.js';
import { CAST, RIGHT, memory, open, settle, investigate, meetEveryone } from './play.mjs';

const WRONG = { ...RIGHT, answers: { ...RIGHT.answers, who: 'iris' } };
/** An online case as the host keeps it. `each(fn)` lets every player act in turn. */
function onlineTable(players, storage = memory()) {
  const game = open(storage), ids = CAST.slice(0, players), saves = [];
  game.newCase(ids.map(id => ({ id, name: `Player ${id}` })), { online: true });
  game.keep = state => saves.push(state);
  const as = (id, fn) => { game.seat = id; return fn(id); };
  const each = fn => ids.forEach(id => as(id, fn));
  return { game, ids, saves, as, each, storage };
}
const begin = table => { table.each(() => settle(table.game)); table.each(() => table.game.enterRoom('hall')); };
/** Everybody deals with what is waiting, until nobody has anything left: one player's vote can open the next one for all. */
const settleAll = table => { for (let pass = 0; pass < 4; pass++) table.each(() => settle(table.game)); };
const solve = table => { table.as('ash', () => { investigate(table.game); meetEveryone(table.game); }); settleAll(table); };
const lastVotes = table => { table.as('ash', () => table.game.openCharge()); settleAll(table); };
/** The same case as one guest's browser has it. */
function copyFor(game, seat) { const copy = open(memory()); copy.adopt(JSON.parse(JSON.stringify(game.pack(seat))), seat); return copy; }

describe('Playing online', () => {
  for (const n of [2, 3, 4]) test(`${n} players on their own screens can solve the case, and all reach the same ending`, () => {
    const table = onlineTable(n), { game } = table;
    begin(table); solve(table); lastVotes(table);
    assert.equal(game.found.size, story.clues.length);
    assert.ok(table.as('reed', () => game.signCharge({ ...RIGHT, signer: 'reed' })));
    assert.equal(game.phase, 'over');
    const endings = table.ids.map(id => JSON.stringify(copyFor(game, id).ending()));
    assert.equal(new Set(endings).size, 1);
  });

  test('Players can be in different rooms, and each opens their own way', () => {
    const table = onlineTable(2), { game } = table;
    begin(table); table.as('reed', () => game.enterRoom('study'));
    assert.equal(game.roomOf('ash'), 'hall'); assert.equal(game.roomOf('reed'), 'study');
    table.as('ash', () => assert.equal(game.room, 'hall'));
  });

  test('Nobody runs out of actions or waits for a turn', () => {
    const table = onlineTable(3), { game } = table;
    begin(table); solve(table);
    table.each(() => assert.notEqual(game.next()?.kind, 'handover'));
  });

  test('A guest’s copy never holds how the others voted, their envelopes or their notes', () => {
    const table = onlineTable(3), { game } = table;
    begin(table); table.each(id => game.writeNote(id, `secret of ${id}`));
    table.as('ash', () => investigate(game, { vote: () => 'deal' }));
    table.each(() => settle(game, () => 'deal'));
    for (const id of table.ids) {
      const sent = game.pack(id), others = table.ids.filter(i => i !== id);
      assert.ok(Object.values(sent.votes).some(v => v[id]));
      for (const other of others) {
        for (const round of Object.values(sent.votes)) assert.ok(!round[other] || round[other] === 'sealed');
        for (const round of Object.values(sent.envelopes)) assert.equal(round[other], undefined);
        assert.ok(!JSON.stringify(sent).includes(`secret of ${other}`));
      }
      assert.equal(sent.notes[id], `secret of ${id}`);
    }
  });

  test('A vote holds up only the charge, and someone who has left can be sealed for', () => {
    const table = onlineTable(2), { game } = table;
    begin(table); solve(table); table.as('ash', () => { game.openCharge(); settle(game); });
    assert.deepEqual(game.unsealed, ['reed']);
    assert.equal(table.as('ash', () => game.next()), null);
    assert.equal(table.as('ash', () => game.openCharge()), false);
    game.sealFor('reed');
    assert.deepEqual(game.unsealed, []);
    assert.equal(game.state.votes.ferry.reed, 'keep');
    assert.equal(table.as('ash', () => game.openCharge()), true);
  });

  test('Every player is shown the verdict on a wrong charge, once', () => {
    const table = onlineTable(2), { game } = table;
    begin(table); solve(table); lastVotes(table);
    assert.ok(table.as('ash', () => game.signCharge({ ...WRONG, signer: 'ash' })));
    table.each(() => { assert.equal(game.next()?.kind, 'verdict'); game.seenVerdict(); assert.notEqual(game.next()?.kind, 'verdict'); });
  });

  test('The host can close the game and take the case up again where it was', () => {
    const table = onlineTable(3), { game } = table;
    begin(table); table.as('reed', () => investigate(game, { stopAt: 6 }));
    const again = open(memory()); again.adopt(JSON.parse(JSON.stringify(table.saves.at(-1))), 'ash');
    assert.deepEqual([...again.found], [...game.found]);
    assert.deepEqual(table.ids.map(id => again.roomOf(id)), table.ids.map(id => game.roomOf(id)));
    assert.deepEqual(again.state.foundBy, game.state.foundBy);
  });

  test('A copy that makes no sense is refused', () => {
    const table = onlineTable(2), good = () => JSON.parse(JSON.stringify(table.game.pack('reed')));
    for (const bad of [null, {}, { ...good(), ids: ['nobody'] }, { ...good(), phase: 'elsewhere' }, { ...good(), online: false }]) assert.throws(() => open(memory()).adopt(bad, 'reed'));
    assert.throws(() => open(memory()).adopt(good(), 'fourth'));
  });

  test('The case this browser had of its own is left alone, and is back afterwards', () => {
    const storage = memory(), before = open(storage); before.newCase([{ id: 'ash' }]); settle(before); investigate(before, { stopAt: 4 });
    const own = JSON.parse(storage.data[SAVE_KEY]).case, table = onlineTable(2, storage);
    begin(table); solve(table);
    assert.deepEqual(JSON.parse(storage.data[SAVE_KEY]).case, own);
    table.game.leaveOnline();
    assert.equal(table.game.online, false); assert.deepEqual([...table.game.found], own.found);
  });
});
