// The living guests: every line they speak has lips, and is played in a way a body can follow.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { all } from '../tools/voice/lines.mjs';
import { recorded } from '../src/data/recorded.js';
import { unpack, timing, direct, SCENES } from '../src/live/direct.js';
import { VISEME, LETTERS } from '../src/live/perform.js';

const GUESTS = ['vera', 'felix', 'iris'], MOODS = ['calm', 'guarded', 'shaken', 'angry'];
const file = name => new URL(`../art/live/${name}`, import.meta.url);
const lips = Object.fromEntries(GUESTS.map(g => [g, JSON.parse(readFileSync(file(`${g}.lips.json`), 'utf8'))]));
const figure = Object.fromEntries(GUESTS.map(g => { const b = gunzipSync(readFileSync(file(`${g}.fig`))); return [g, JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString())]; }));
const lines = all().filter(l => GUESTS.includes(l.who));

describe('The living guests', () => {
  test('Every line a guest speaks has lips, and no lips are left over', () => {
    for (const g of GUESTS) assert.deepEqual(Object.keys(lips[g]).sort(), lines.filter(l => l.who === g).map(l => l.id).sort());
  });
  test('The lips last as long as the recording, but for the quiet at its end, and move in it', () => {
    const wrong = lines.filter(l => { const { dur, shapes } = unpack(lips[l.who][l.id]); return dur > recorded[l.id] + .1 || recorded[l.id] - dur > 1 || shapes.length < 2 || shapes.some(([a, b, v]) => !(b > a) || !v); });
    assert.deepEqual(wrong.map(l => `${unpack(lips[l.who][l.id]).dur} of ${recorded[l.id]} s: ${l.text}`), []);
  });
  test('Every shape that lips can take is one that the guest’s face has', () => {
    for (const g of GUESTS) {
      const has = new Set(figure[g].morphs.map(([name]) => name)), used = new Set([...Object.values(lips[g]).flatMap(l => unpack(l).shapes.map(s => s[2])), ...Object.values(LETTERS), ...Object.keys(VISEME)]);
      assert.deepEqual([...used].filter(v => !has.has(`V_${v}`) || !(VISEME[v] > 0)), [], g);
    }
  });
  test('Letters fall in order between the beginning and the end of a line', () => {
    for (const l of lines) {
      const { rests, dur } = unpack(lips[l.who][l.id]), when = timing(l.text, rests, dur); let last = 0;
      for (let i = 0; i <= l.text.length; i++) { const t = when(i); assert.ok(t >= last - 1e-6 && t <= dur + 1e-6, `${l.text} at ${i}: ${t} after ${last}`); last = t; }
    }
  });
  test('Every line in every mood is played in order, inside its time, with movements the guest knows', () => {
    for (const l of lines) for (const expr of MOODS) for (const silent of [false, true]) {
      const heard = silent ? { rests: [], dur: Math.max(1, l.text.length * .06) } : unpack(lips[l.who][l.id]), cues = direct(l.who, { text: l.text, expr }, heard); let last = -Infinity;
      for (const [t, c] of cues) {
        assert.ok(Number.isFinite(t) && t >= last && t > -1.2 && t < heard.dur + 3, `${l.text}: a cue at ${t}`); last = t;
        const clip = c.hands || c.move?.[0]; if (clip) assert.ok(figure[l.who].clips[clip], `${l.who} has no ${clip}`);
        if (c.move) assert.ok(figure[l.who].clips[c.move[0]].from.length, `${c.move[0]} begins nowhere`);
      }
    }
  });
  test('Every line played by hand is still in the story, with the words its cues wait for', () => {
    for (const s of SCENES) {
      const line = lines.find(l => l.who === s.who && l.text.startsWith(s.says)); assert.ok(line, `${s.who}: ${s.says}`);
      for (const [on] of s.cues) if (typeof on === 'string') assert.ok(line.text.includes(on.replace(/^[<>]/, '')), `“${on}” in ${s.says}`);
    }
  });
});
