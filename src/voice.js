// The narrator, and the guests' own voices. Every line was recorded beforehand (tools/voice), and is found by who says it
// and its exact words, so a line that was never recorded is simply not heard.
import { audio } from './audio.js';
import { recorded } from './data/recorded.js';

/** The name of a recording: a short number made from the speaker and the words. */
export function idOf(who, text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of `${who}|${text}`) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const KEPT = 12, GAP_MS = 260;
const files = new Map(); // id -> promise of sound, the latest few
let turn = 0, busy = false, current = null, last = [], saying = Promise.resolve();

const sleep = ms => new Promise(r => setTimeout(r, ms));
const lineOf = line => (typeof line === 'string' ? { who: 'narrator', text: line } : { who: line.speaker || 'narrator', text: line.text });
const has = ({ who, text }) => Boolean(text) && idOf(who, text) in recorded;

function fetched(id) {
  if (!files.has(id)) files.set(id, audio.decode(`art/voice/${id}.mp3`).catch(() => { files.delete(id); return null; }));
  const file = files.get(id);
  files.delete(id); files.set(id, file); // the latest last
  while (files.size > KEPT) files.delete(files.keys().next().value);
  return file;
}

export const voice = {
  /** True if speaking now would be heard. */
  get on() { return audio.canSpeak; },
  get speaking() { return Boolean(current); },
  /** True from the moment something is asked for until it has been said. */
  get busy() { return busy; },
  /** True if all of these were recorded. */
  has: (...lines) => lines.flat().filter(Boolean).map(lineOf).every(has),
  seconds: (...lines) => lines.flat().filter(Boolean).map(lineOf).reduce((sum, l) => sum + (recorded[idOf(l.who, l.text)] || 0), 0),
  /** Fetches lines that are about to be needed. */
  ready(...lines) { if (audio.canSpeak) for (const l of lines.flat().filter(Boolean).map(lineOf)) if (has(l)) fetched(idOf(l.who, l.text)); },
  /**
   * Says lines one after another, in place of whatever was being said. A line is words for the narrator, or
   * {speaker, text}. `pause`: milliseconds of quiet first. `queue`: let whoever is speaking finish.
   * `level`: 1 for somebody who speaks to the player, less for somebody further off.
   * onLine(who, level, time) is called as each begins; level() is how loud it is just then, 0 to 1, and time() how many
   * seconds of it have been heard.
   * Resolves when the last is over, or with false if they were cut short.
   */
  say(lines, options = {}) { return (saying = options.queue ? this.after(saying, lines, options) : this.start(lines, options)); },
  async after(others, lines, options) { const before = turn; await others; return turn === before && this.start(lines, options); },
  async start(lines, { pause = 0, level = 1, onLine, onEnd } = {}) {
    this.stop();
    const mine = ++turn, all = [lines].flat().filter(Boolean).map(lineOf).filter(has);
    last = all;
    if (!all.length || !audio.canSpeak) { onEnd?.(); return true; }
    busy = true;
    let done = true;
    fetched(idOf(all[0].who, all[0].text));
    if (pause) await sleep(pause);
    for (const [i, l] of all.entries()) {
      if (mine !== turn) { done = false; break; }
      const sound = await fetched(idOf(l.who, l.text));
      if (mine !== turn) { done = false; break; }
      if (!sound) continue;
      const playing = audio.speak(sound, { narrator: l.who === 'narrator', level });
      if (!playing) break;
      current = playing;
      onLine?.(l.who, playing.level, playing.time);
      if (all[i + 1]) fetched(idOf(all[i + 1].who, all[i + 1].text));
      await playing.over;
      if (mine !== turn) { done = false; break; }
      if (all[i + 1]) await sleep(GAP_MS);
      if (mine !== turn) { done = false; break; }
    }
    if (mine === turn) { current = null; busy = false; audio.hush(false); }
    onEnd?.();
    return done;
  },
  /** Stops at once, with a short fade. */
  stop() { turn++; busy = false; if (current) { current.stop(); current = null; audio.hush(false); } },
  /** For tests: what was last asked for. */
  get said() { return last.map(l => `${l.who}: ${l.text}`); },
};
