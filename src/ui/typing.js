// Text that types itself out. The whole line is laid out from the start, so nothing jumps, and screen readers get it at once.
import { h } from './dom.js';
import { game } from '../case.js';

const PER_LETTER = { slow: 48, normal: 26, fast: 12, instant: 0 };
const PAUSES = { ',': 5, ';': 7, ':': 7, '.': 11, '?': 11, '!': 11, '…': 14 };

/** Types `text` into `el`. Returns {done, finish}: a promise, and a way to show the rest at once. */
export function typeInto(el, text, { onStart, onStop, onLetter } = {}) {
  const speed = game.settings.reducedMotion ? 0 : PER_LETTER[game.settings.textSpeed];
  const shown = h('span'), rest = h('span', { class: 'untyped' }, text);
  el.replaceChildren(h('span', { class: 'sr-only' }, text), h('span', { 'aria-hidden': 'true' }, shown, rest));
  let timer, at = 0, resolve;
  const done = new Promise(r => { resolve = r; });
  const finish = () => {
    if (at < 0) return;
    clearTimeout(timer);
    at = -1;
    shown.textContent = text;
    rest.textContent = '';
    onStop?.();
    resolve();
  };
  let due = 0; // when the next letter should come. A busy moment is caught up with, a few letters at a time
  const step = () => {
    if (!el.isConnected && at > 0) return finish();
    const now = performance.now(), letters = []; if (now - due > 400) due = now;
    do {
      const last = text[at++]; letters.push(last);
      due += speed * (text[at] === ' ' ? PAUSES[last] || 1 : 1);
    } while (at < text.length && due <= now && letters.length < 6);
    shown.textContent = text.slice(0, at);
    rest.textContent = text.slice(at);
    for (const c of letters) onLetter?.(c);
    if (at >= text.length) return finish();
    timer = setTimeout(step, Math.max(0, due - now));
  };
  if (speed) { onStart?.(); due = performance.now() + speed; timer = setTimeout(step, speed); } else finish();
  return { done, finish, get finished() { return at < 0; } };
}
