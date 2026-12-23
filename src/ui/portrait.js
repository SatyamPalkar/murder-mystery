// A face that blinks, talks and changes its mood. Pictures come from art/portraits; if one is missing, the same face is
// painted on the spot by figures/figures.js.
import { h } from './dom.js';
import { game } from '../case.js';

const REST = 0, MOUTH_OPEN = 1, BLINK = 2;
const painted = new Map();
let figures;

const load = src => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(src);
  img.onerror = reject;
  img.src = src;
});

function loadFigures() {
  figures ??= new Promise((resolve, reject) => {
    const script = h('script', { src: 'figures/figures.js', onload: () => resolve(BlackmereFigures), onerror: reject });
    document.head.append(script);
  });
  return figures;
}

async function paint(id, expr, frame) {
  const maker = await loadFigures();
  const svg = maker.portrait(id, { expr, talk: frame === MOUTH_OPEN ? 1 : 0, blink: frame === BLINK ? 1 : 0 });
  return URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480" width="600" height="720">${svg}</svg>`], { type: 'image/svg+xml' }));
}

/** The address of one frame, ready to show. */
function frameSource(id, expr, frame) {
  const key = `${id}-${expr}-${frame}`;
  if (!painted.has(key)) painted.set(key, load(`art/portraits/${key}.webp`).catch(() => paint(id, expr, frame)).catch(() => ''));
  return painted.get(key);
}

export function preloadPortraits(id, moods = ['calm', 'guarded', 'shaken', 'angry']) {
  for (const expr of moods) for (const frame of [REST, MOUTH_OPEN, BLINK]) frameSource(id, expr, frame);
}

/** One still face, for cards and lists. */
export function face(id, { expr = 'calm', label } = {}) {
  const img = h('img', { class: 'face', alt: label || '', draggable: 'false' });
  frameSource(id, expr, REST).then(src => { if (src) img.src = src; });
  return img;
}

/** A living portrait: {el, mood(expr), talk(on)}. It stops by itself once it leaves the page. */
export function portrait(id, expr = 'calm') {
  const el = h('div', { class: 'portrait', 'aria-hidden': 'true' });
  let faces = [], current = null, talking = false, blinkAt = performance.now() + 1500;

  const show = frame => faces.forEach((img, i) => { img.style.visibility = i === frame ? 'visible' : 'hidden'; });

  async function mood(next) {
    if (next === current) return;
    current = next;
    const sources = await Promise.all([REST, MOUTH_OPEN, BLINK].map(f => frameSource(id, next, f)));
    if (current !== next) return;
    const old = el.querySelectorAll('.portrait-mood');
    faces = sources.map(src => h('img', { src, alt: '', draggable: 'false' }));
    show(REST);
    el.append(h('div', { class: 'portrait-mood' }, faces));
    for (const layer of old) { layer.classList.add('gone'); setTimeout(() => layer.remove(), 400); }
  }

  function live() {
    if (!el.isConnected && faces.length) return;
    const now = performance.now();
    let next = 90;
    if (!game.settings.reducedMotion) {
      if (now > blinkAt) { show(BLINK); blinkAt = now + 2200 + Math.random() * 4200; next = 130; }
      else show(talking && Math.random() < 0.6 ? MOUTH_OPEN : REST);
    }
    setTimeout(live, next);
  }
  mood(expr);
  setTimeout(live, 200);
  return { el, id, mood, talk(on) { talking = on; } };
}
