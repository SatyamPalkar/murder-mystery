import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as story from '../src/data/story.js';
import * as rules from '../src/data/rules.js';
import { CAST, RIGHT } from './play.mjs';

const { resolveVote, resolveLedger, settle, judgeAccusation, voteDue, dealLetters, envelopeFor, afterCharge } = rules;
const debts = ids => Object.fromEntries(ids.map(i => [i, 6]));

describe('The Black Ledger adds up', () => {
  test('If everyone puts the receipt back, everyone is better off and the case is unharmed', () => {
    const r = resolveVote('receipt', { ash: 'keep', reed: 'keep' }, debts(['ash', 'reed']));
    assert.deepEqual(r.delta, { ash: -2, reed: -2 });
    assert.equal(r.harm, 0);
  });
  test('One betrayal over the receipt helps the thief, costs the others, and harms the case', () => {
    const r = resolveVote('receipt', { ash: 'deal', reed: 'keep' }, debts(['ash', 'reed']));
    assert.deepEqual(r.delta, { ash: -2, reed: 1 });
    assert.equal(r.harm, 1);
  });
  test('Signing the false confession only pays if nobody else signs', () => {
    assert.equal(resolveVote('confession', { ash: 'deal', reed: 'keep' }, debts(['ash', 'reed'])).delta.ash, -3);
    assert.equal(resolveVote('confession', { ash: 'deal', reed: 'deal' }, debts(['ash', 'reed'])).delta.ash, 1);
  });
  test('Taking the ferry alone clears every mark so far', () => {
    assert.equal(resolveVote('ferry', { ash: 'deal', reed: 'keep' }, { ash: 7, reed: 6 }).debts.ash, 0);
  });
  test('Two deals together harm the case more than one', () => {
    assert.equal(resolveVote('receipt', { ash: 'deal', reed: 'deal' }, debts(['ash', 'reed'])).harm, 2);
  });
  test('A vote that is not finished is never counted', () => {
    assert.equal(resolveLedger({ receipt: { ash: 'deal' } }, ['ash', 'reed']).rounds.length, 0);
  });
  test('The table walks free together only when the shared debt is low enough', () => {
    assert.deepEqual(settle({ ash: 2, reed: 2 }, 'arrest').fate, { ash: 'together', reed: 'together' });
    assert.deepEqual(settle({ ash: 1, reed: 6 }, 'arrest').fate, { ash: 'alone', reed: 'owned' });
  });
  test('A tie for the lowest debt frees nobody', () => assert.deepEqual(settle({ ash: 5, reed: 5 }, 'arrest').fate, { ash: 'owned', reed: 'owned' }));
  test('Nobody walks free together if the killer gets away', () => {
    assert.ok(!Object.values(settle({ ash: 0, reed: 1 }, 'escape').fate).includes('together'));
  });
});

describe('Votes, letters and envelopes come at the right time', () => {
  test('The first vote comes at three clues, the second at seven, the last when you go to name the killer', () => {
    assert.equal(voteDue(2, []), null);
    assert.equal(voteDue(3, []), 'receipt');
    assert.equal(voteDue(7, ['receipt']), 'confession');
    assert.equal(voteDue(19, ['receipt', 'confession']), null);
    assert.equal(voteDue(9, ['receipt', 'confession'], true), 'ferry');
  });
  test('Every private letter is dealt, whatever the number of players', () => {
    for (const n of [1, 2, 3, 4]) assert.equal(new Set(dealLetters(n)).size, n);
  });
  test('An envelope never gives away a secret nobody has spoken of yet', () => {
    const told = (round, asked) => new Set(Array.from({ length: 60 }, (_, seed) => envelopeFor(round, 'deal', 0, seed, ['body'], story, asked).text));
    assert.deepEqual([...told('receipt', [])], ['One answer is crossed out: “For the insurance”. That is not the truth.']);
    assert.ok(![...told('receipt', [])].join().includes('secret'));
    assert.ok([...told('receipt', ['q_felix_hand'])].join().includes('secret'), 'once Felix has explained the hand it may be crossed out');
    assert.equal(told('confession', []).size, 1);
  });
  test('Every deal says that the case weakens, and marks are always called debt', () => {
    for (const vote of Object.values(rules.VOTES)) for (const v of [vote, vote.solo]) {
      assert.match(v.deal.note, /[Tt]he case against the killer weakens/);
      for (const choice of [v.keep, v.deal]) { assert.match(choice.note, /debt|owe/); assert.ok(!/\b(lose|gain)\b/.test(choice.note)); }
    }
  });
  test('What the collector tells you is always true', () => {
    for (let seed = 0; seed < 60; seed++) for (const [round, slot] of [['receipt', 'why'], ['confession', 'how']]) {
      assert.notEqual(envelopeFor(round, 'deal', seed % 4, seed, [], story).choiceId, story.accusation[slot].answer);
      const room = envelopeFor(round, 'keep', seed % 4, seed, ['body'], story).room;
      assert.ok(story.clues.some(c => c.room === room));
    }
  });
});

describe('Charges are judged fairly', () => {
  test('Three right answers with three right proofs make a perfect charge', () => {
    assert.ok(judgeAccusation(RIGHT.answers, RIGHT.proofs, story).perfect);
  });
  test('A good proof under a wrong answer does not count', () => {
    const j = judgeAccusation({ ...RIGHT.answers, who: 'vera' }, RIGHT.proofs, story);
    assert.equal(j.answersHeld, 2);
    assert.equal(j.proofsHeld, 2);
  });
  test('A failed charge never lets five right parts be told apart from four', () => {
    const say = (answers, proofs) => afterCharge([{ answers: { ...RIGHT.answers, ...answers }, proofs: { ...RIGHT.proofs, ...proofs } }], story).text;
    assert.equal(say({}, { how: 'invitation' }), say({ who: 'vera' }, {}));
    assert.ok(!/\d/.test(say({ who: 'vera' }, {})));
  });
  test('Alone, refusing every deal and winning a confession clears enough to walk free, even on the second charge', () => {
    const votes = Object.fromEntries(rules.ROUNDS.map(r => [r, { ash: 'keep' }]));
    const failed = { answers: { ...RIGHT.answers, why: 'fame' }, proofs: RIGHT.proofs, signer: 'ash' };
    const { ending, endingMarks, fate } = rules.resolveEnding({ ids: ['ash'], votes, charges: [failed, { ...RIGHT, signer: 'ash' }], found: story.clues.map(c => c.id) }, story);
    assert.deepEqual([ending, endingMarks, fate.ash], ['confession', -4, 'alone']);
  });
  test('The same proof cannot count twice', () => {
    const j = judgeAccusation(RIGHT.answers, { who: 'cloakroom_book', why: 'piano_drawer', how: 'piano_drawer' }, story);
    assert.equal(j.proofsHeld, 1);
  });
  test('Every line of the final reveal can be written for every way of voting', () => {
    for (const ids of [1, 2, 3].map(n => CAST.slice(0, n))) for (let b = 0; b < 8 ** ids.length; b++) {
      const votes = Object.fromEntries(rules.ROUNDS.map((r, k) => [r, Object.fromEntries(ids.map((id, i) => [id, (b >> (3 * i + k)) & 1 ? 'deal' : 'keep']))]));
      const result = rules.resolveEnding({ ids, votes, charges: [{ ...RIGHT, signer: ids[0] }], found: story.clues.map(c => c.id) }, story);
      const pages = rules.revealPages(result, Object.fromEntries(ids.map(i => [i, i])));
      assert.equal(pages.length, 7);
      assert.ok(!JSON.stringify(pages).includes('undefined'));
    }
  });
});
