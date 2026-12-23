// A button for things that cannot be undone. Hold it to seal. From the keyboard, or with "Tap twice" switched on, press it twice.
import { h, announce } from './dom.js';
import { game } from '../case.js';
import { NUMBERS } from '../data/rules.js';

export function holdButton({ label, note, className = '', onSeal, ...props }) {
  let timer, armed = false, sealed = false;
  const again = h('span', { class: 'hold-again', hidden: true }, 'Press again to seal');
  const el = h('button', { type: 'button', class: `hold ${className}`, ...props },
    h('span', { class: 'hold-fill', 'aria-hidden': 'true', style: { '--hold': `${NUMBERS.sealHoldMs}ms` } }),
    h('span', { class: 'hold-label' }, label), note && h('span', { class: 'hold-note' }, note), again);

  const seal = () => { if (!sealed) { sealed = true; onSeal(); } };
  const arm = on => { armed = on; again.hidden = !on; el.classList.toggle('armed', on); };
  const letGo = () => { clearTimeout(timer); el.classList.remove('holding'); };

  el.addEventListener('pointerdown', e => {
    if (game.settings.tapToSeal || el.disabled || e.button) return;
    el.setPointerCapture(e.pointerId);
    el.classList.add('holding');
    timer = setTimeout(seal, NUMBERS.sealHoldMs);
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(end, letGo);
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('click', e => {
    if (e.detail > 0 && !game.settings.tapToSeal) return;
    if (armed) seal(); else { arm(true); announce(`${label}. Press again to seal.`); }
  });
  el.addEventListener('blur', () => arm(false));
  return el;
}

/** Lets the arrow keys move between a group of buttons. */
export function arrowsBetween(group) {
  group.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    const all = [...group.querySelectorAll('button:not([disabled])')], at = all.indexOf(document.activeElement);
    e.preventDefault();
    all[(at + step + all.length) % all.length]?.focus();
  });
  return group;
}
