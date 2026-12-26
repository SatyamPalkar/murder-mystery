// Guests talk to themselves now and then as somebody walks past. It is never answered, and never written down.
import { announce } from './dom.js';
import { game } from '../case.js';
import { world } from '../world/index.js';
import { voice } from '../voice.js';

const APART_MS = 16000, SAME_GUEST_MS = 45000, FIRST_MS = 6000;
const READ_S = 2.4, AFTER_S = 1;
const LEVEL = .6;

/** What to do when somebody passes a guest. `quiet()` is true while nothing else is going on. */
export function mutterer(quiet) {
  const next = {}, last = {};
  let latest = Date.now() - APART_MS + FIRST_MS;
  return ({ id }) => {
    const now = Date.now(), lines = game.mutterings(id);
    if (!lines.length || !quiet() || voice.busy || now - latest < APART_MS || now - (last[id] || 0) < SAME_GUEST_MS) return;
    next[id] ??= Math.floor(Math.random() * lines.length);
    const text = lines[next[id]++ % lines.length], line = { speaker: id, text };
    latest = last[id] = now;
    world.mutter(id, text, Math.max(READ_S, voice.on ? voice.seconds(line) : 0) + AFTER_S);
    voice.say(line, { level: LEVEL });
    announce(`${game.nameOf(id)} mutters: ${text}`);
  };
}
