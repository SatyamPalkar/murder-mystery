import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as story from '../src/data/story.js';
import { checkStory, SLOTS, ROOM_NAMES } from '../src/data/rules.js';

const root = new URL('../', import.meta.url);
const questions = story.guests.flatMap(g => g.questions);
const everyId = [...story.clues, ...story.puzzles, ...questions, ...story.events].map(x => x.id);
const rooms = story.rooms.map(r => r.id);

describe('The story fits together', () => {
  test('The rules find nothing wrong with the story', () => assert.deepEqual(checkStory(story), []));

  test('No two clues, questions, puzzles or events share a name tag', () => assert.equal(new Set(everyId).size, everyId.length));

  test('Everything a clue, question, puzzle or event waits for really exists', () => {
    const waits = [...story.clues, ...story.puzzles, ...questions].flatMap(x => x.requires.map(r => [x.id, r]))
      .concat(story.events.flatMap(e => e.trigger.all.map(r => [e.id, r])))
      .concat(Object.values(story.confront).flatMap(g => Object.entries(g).flatMap(([id, l]) => (l.after?.requires || []).map(r => [id, r]))));
    for (const [id, needed] of waits) assert.ok(everyId.includes(needed), `${id} waits for ${needed}`);
  });

  test('Every clue, puzzle, guest and event is in a real room', () => {
    for (const x of [...story.clues, ...story.puzzles]) assert.ok(rooms.includes(x.room), x.id);
    for (const g of story.guests) assert.ok(rooms.includes(g.start.room), g.id);
    for (const e of story.events) for (const m of e.effects.moves || []) assert.ok(rooms.includes(m.room), e.id);
    assert.deepEqual(rooms.toSorted(), Object.keys(ROOM_NAMES).toSorted());
  });

  test('Every locked clue has a puzzle, and every puzzle gives a clue', () => {
    for (const c of story.clues.filter(c => c.puzzle)) assert.equal(story.puzzles.find(p => p.id === c.puzzle)?.clue, c.id);
    for (const p of story.puzzles) assert.equal(story.clues.find(c => c.id === p.clue)?.puzzle, p.id);
  });

  test('Every guest has something to say about every clue, even if it is only a polite refusal', () => {
    for (const c of story.clues) for (const g of story.guests) assert.ok(story.confront[c.id]?.[g.id]?.text || g.default.length === 2, `${g.id} on ${c.id}`);
  });

  test('The private letters really do hold the numbers for the red box', () => {
    const text = story.letters.map(l => l.text).join(' ');
    assert.match(text, /flower.*anchor.*rings/s);
    assert.match(text, /anchor beside the number 4/);
    assert.match(text, /bell as 8/);
    assert.match(text, /rose stands for 6/);
    assert.deepEqual(story.puzzles.find(p => p.id === 'box').answer, [6, 4, 8]);
  });

  test('The four marks around the house spell out the piano tune', () => {
    const marks = story.clues.filter(c => c.note).toSorted((a, b) => a.note.order - b.note.order);
    assert.deepEqual(marks.map(c => c.note.pitch), story.puzzles.find(p => p.id === 'piano').answer);
    for (const c of marks) assert.ok(c.text.includes(`${c.note.mark} · ${c.note.pitch}`), `${c.id} shows its mark`);
  });

  test('The right photograph really is seven minutes after the first', () => {
    const plates = story.puzzles.find(p => p.id === 'plates');
    assert.equal(plates.options.findIndex(o => o.id === plates.answer), 17 - 10);
  });

  test('No guest or clue mentions Felix’s cuffs before the valet’s book is found', () => {
    const early = story.clues.filter(c => c.id !== 'cloakroom_book' && !c.requires.includes('cloakroom_book')).map(c => c.text).join(' ');
    assert.ok(!/chevron|cuffs?\b/i.test(early));
  });

  test('The pollen on the keys waits for Felix’s alibi and for Iris’s account', () => {
    assert.deepEqual(story.clues.find(c => c.id === 'piano_keys').requires.toSorted(), ['q_felix_where', 'q_iris_saw']);
  });

  test('Each part of the solution can be proved in more than one way', () => {
    for (const k of SLOTS) assert.ok(story.accusation[k].proofs.length >= 2, k);
  });

  test('Every mood in the script is one the portraits can show', () => {
    const moods = ['calm', 'guarded', 'shaken', 'angry'], used = [];
    JSON.stringify(story, (k, v) => { if (k === 'expr') used.push(v); return v; });
    for (const m of used) assert.ok(moods.includes(m), m);
  });

  test('Every room picture is in the game folder', () => {
    for (const r of rooms) assert.ok(existsSync(new URL(`art/rooms/${r}.jpg`, root)), r);
  });
});
