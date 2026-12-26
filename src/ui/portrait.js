// A face that blinks, talks and changes its mood. Pictures come from art/portraits; if one cannot be loaded, a plain
// silhouette stands in for it. A guest comes to life over the pictures (src/live) once their figure has arrived, where the
// device can do it.
import { h } from './dom.js';
import { game } from '../case.js';
import { world } from '../world/index.js';

const REST = 0, MOUTH_OPEN = 1, BLINK = 2;
const SILHOUETTE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480"><g fill="#2b3348"><ellipse cx="200" cy="185" rx="78" ry="102"/><path d="M165 250h70v70c70 14 125 50 140 160H25c15-110 70-146 140-160z"/></g></svg>')}`;
const MOUTH_MS = 85; // a mouth that changes faster than this only flickers
const LOUD = .085; // about the middle of a spoken syllable
const LIVING = new Set(['vera', 'felix', 'iris']);
const frames = new Map();
let live = null; // src/live, once it is wanted

/** Resolves with the address once the picture is ready to show, or null if it cannot be loaded. */
const load = src => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(src);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** One frame, or null if it is missing. A missing frame is asked for again the next time it is needed. */
function frameSource(id, expr, frame) {
  const key = `${id}-${expr}-${frame}`;
  if (!frames.has(key)) {
    frames.set(key, load(`art/portraits/${key}.webp`).then(src => {
      if (!src) frames.delete(key);
      return src;
    }));
  }
  return frames.get(key);
}

/** True if this guest may be drawn as a living person here. */
function mayLive(id) {
  if (!LIVING.has(id) || !game.settings.living || game.settings.reducedMotion || window.BLACKMERE_STILL || navigator.connection?.saveData) return false;
  return typeof DecompressionStream !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined';
}
const living = () => (live ||= import('../live/index.js').catch(() => { live = null; return null; }));
/** Fetches the living figure of a guest who may soon be talked to. */
export function expectGuest(id) { if (mayLive(id)) living().then(l => l?.prepare(id)); }

export function preloadPortraits(id, moods = ['calm', 'guarded', 'shaken', 'angry']) {
  for (const expr of moods) for (const frame of [REST, MOUTH_OPEN, BLINK]) frameSource(id, expr, frame);
}

/** One still face, for cards and lists. */
export function face(id, { expr = 'calm', label } = {}) {
  const img = h('img', { class: 'face', alt: label || '', draggable: 'false' });
  frameSource(id, expr, REST).then(src => { img.src = src || SILHOUETTE; });
  return img;
}

/** A living portrait: {el, mood(expr), talk(on, line), letter(c), listen(level, clock, line)}. The mouth follows the letters as they are typed: open on a vowel, shut in a pause. While a recorded voice is heard, it follows how loud that is instead. It stops by itself once it leaves the page. */
export function portrait(id, expr = 'calm') {
  const el = h('div', { class: 'portrait', 'aria-hidden': 'true' });
  let faces = [], current = null, person = null, saying = null, talking = false, open = false, loudness = null, movedAt = 0, blinkAt = performance.now() + 1500;

  const show = frame => faces.forEach((img, i) => { img.style.visibility = i === frame ? 'visible' : 'hidden'; });

  async function mood(next) {
    if (next === current) return;
    current = next;
    person?.mood(next);
    const [rest, ...moving] = await Promise.all([REST, MOUTH_OPEN, BLINK].map(f => frameSource(id, next, f)));
    if (current !== next) return;
    const old = el.querySelectorAll('.portrait-mood');
    faces = [rest, ...moving].map(src => h('img', { src: src || rest || SILHOUETTE, alt: '', draggable: 'false' }));
    show(REST);
    el.append(h('div', { class: 'portrait-mood' }, faces));
    for (const layer of old) { layer.classList.add('gone'); setTimeout(() => layer.remove(), 400); }
  }

  function blink() {
    if (!el.isConnected && faces.length) return;
    if (el.classList.contains('alive')) { setTimeout(blink, 500); return; }
    const now = performance.now();
    let next = loudness ? 70 : 90;
    if (!game.settings.reducedMotion) {
      if (now > blinkAt) { show(BLINK); blinkAt = now + 2200 + Math.random() * 4200; next = 130; }
      else show((loudness ? loudness() > LOUD : talking && open) ? MOUTH_OPEN : REST);
    }
    setTimeout(blink, next);
  }
  mood(expr);
  setTimeout(blink, 200);

  /** The living guest takes over from the pictures, in the middle of a line if need be. */
  async function comeAlive() {
    const l = await living(); if (!l) return;
    person = await l.appear(el, id, current, {
      arrived() { el.classList.add('alive'); world.ease(true); },
      leave() { el.classList.remove('alive'); el.querySelector('.portrait-live')?.remove(); person = null; world.ease(false); },
    });
    if (person && saying) say();
  }
  const say = () => { const { line, clock, level } = saying; if (clock) person?.speak(line, { clock, level }); else person?.mime(line); };
  if (mayLive(id)) comeAlive();

  return { el, id, mood,
    listen(level, clock, line) { loudness = level; saying = level && { line, clock, level }; if (saying) say(); else person?.hush(); },
    talk(on, line) { talking = on; open = false; if (on) { saying = { line }; say(); } else if (!saying?.clock) { saying = null; person?.hush(); } },
    letter(c) { person?.letter(c); const now = performance.now(), wide = /[aeiouy]/i.test(c); if (wide === open || (now - movedAt < MOUTH_MS && /[a-z]/i.test(c))) return; open = wide; movedAt = now; } };
}
