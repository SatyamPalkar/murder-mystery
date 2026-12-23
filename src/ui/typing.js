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
  const step = () => {
    if (!el.isConnected && at > 0) return finish();
    at++;
    shown.textContent = text.slice(0, at);
    rest.textContent = text.slice(at);
    onLetter?.(text[at - 1]);
    if (at >= text.length) return finish();
    const last = text[at - 1], pause = text[at] === ' ' ? PAUSES[last] || 1 : 1;
    timer = setTimeout(step, speed * pause);
  };
  if (speed) { onStart?.(); timer = setTimeout(step, speed); } else finish();
  return { done, finish, get finished() { return at < 0; } };
}
