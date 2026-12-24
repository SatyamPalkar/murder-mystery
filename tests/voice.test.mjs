// Every line the game says aloud has a recording, and nothing is kept that no line uses.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { all, spoken } from '../tools/voice/lines.mjs';
import { recorded } from '../src/data/recorded.js';
import { rooms } from '../src/data/story.js';

describe('The spoken lines', () => {
  const lines = all(), files = readdir(new URL('../art/voice/', import.meta.url));
  test('Every line has been recorded in the words the game now uses', async () => {
    const here = new Set(await files);
    assert.deepEqual(lines.filter(l => !(l.id in recorded) || !here.has(`${l.id}.mp3`)).map(l => l.text), []);
  });
  test('No recording is left over from a line that has changed', async () => {
    const known = new Set(lines.map(l => l.id));
    assert.deepEqual((await files).filter(f => !known.has(f.replace('.mp3', ''))), []);
    assert.deepEqual(Object.keys(recorded).filter(id => !known.has(id)), []);
  });
  test('Every recording is about as long as its words take to say', () => {
    const wrong = lines.filter(l => { const pace = l.say.split(/[\s-]+/).length / recorded[l.id]; return pace > 4.6 || pace < .9; });
    assert.deepEqual(wrong.map(l => `${recorded[l.id]} s: ${l.text}`), []);
  });
  test('Times, money and marks are written out for the reader', () => {
    assert.equal(spoken('At 9:17 he owed £800.'), 'At nine seventeen he owed eight hundred pounds.');
    assert.equal(spoken('II · G'), 'two, G');
    assert.equal(spoken('9:05'), 'nine oh five');
  });
  test('Every room has something new to say on the second and third return', () => {
    for (const r of rooms) assert.equal(new Set([r.first, r.later, ...r.again]).size, 4, r.id);
  });
});
