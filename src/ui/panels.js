// Every screen that sits over the manor is a panel. Only the top one can be used: the rest of the page is inert,
// Tab stays inside it, Escape closes it if it may be closed, and focus goes back where it came from.
import { h, icon } from './dom.js';
import { game } from '../case.js';
import { voice } from '../voice.js';

const LEAVE_MS = 220;
const SETTLE_MS = 400; // the second press of a double click must not shut what the first one opened
/** What a private panel closes with when the player switches tab or locks the phone. */
export const HIDDEN = Symbol('hidden');

const stack = [];
let root, behind = [];

export function mountPanels(host, others) {
  root = host;
  behind = others;
  addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || game.ownScreen) return;
    for (const panel of [...stack].reverse()) if (panel.secret) panel.close(HIDDEN);
  });
}

export const anyPanel = () => stack.length > 0;

/**
 * Opens a panel. `build(panel)` returns its contents. Await `panel.closed` for the value given to panel.close().
 * kind: 'card' (centred), 'sheet' (tall, for books and lists) or 'scene' (fills the screen).
 * outside: whether a press beside the panel closes it. What is being read aloud stops with the panel, unless `keepsVoice`.
 */
export function openPanel({ label, kind = 'card', className = '', dismissible = true, outside = dismissible, secret = false, keepsVoice = false, build }) {
  const previous = document.activeElement, byKeys = previous?.matches?.(':focus-visible'), since = performance.now();
  let settle;
  const panel = {
    dismissible, secret,
    closed: new Promise(resolve => { settle = resolve; }),
    close(value) {
      if (!stack.includes(panel)) return;
      stack.splice(stack.indexOf(panel), 1);
      if (!keepsVoice) voice.stop();
      panel.layer.inert = true;
      panel.layer.classList.add('leaving');
      setTimeout(() => panel.layer.remove(), secret || game.settings.reducedMotion ? 0 : LEAVE_MS);
      refreshInert();
      // Back in the manor the keys belong to the detective again, unless the button was reached with the keys.
      if (previous?.isConnected && !previous.closest('[inert]') && (stack.length || byKeys)) previous.focus({ preventScroll: true }); else document.activeElement?.blur();
      settle(value);
    },
  };
  panel.el = h('section', { class: `panel panel-${kind} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' });
  panel.layer = h('div', { class: `layer layer-${kind}` }, panel.el);
  if (outside) { // on the click, not the press, or the rest of a tap would land on the room below
    let pressed = false;
    panel.layer.addEventListener('pointerdown', e => { pressed = e.target === panel.layer && performance.now() - since > SETTLE_MS; });
    panel.layer.addEventListener('click', e => { if (pressed && e.target === panel.layer) panel.close(); });
  }
  stack.push(panel);
  panel.el.append(...[build(panel)].flat().filter(Boolean));
  if (dismissible) panel.el.append(h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => panel.close() }, icon('close')));
  root.append(panel.layer);
  refreshInert();
  focusFirst(panel.el);
  return panel;
}

/** Shows a panel and waits for it. */
export const ask = options => openPanel(options).closed;

export function focusFirst(el) {
  (el.querySelector('[data-focus]') || el.querySelector('button:not([disabled]):not(.close)') || el).focus({ preventScroll: true });
}

function refreshInert() {
  for (const el of behind) el.inert = stack.length > 0;
  stack.forEach((p, i) => { p.layer.inert = i < stack.length - 1; });
}

function onKey(e) {
  const top = stack.at(-1);
  if (!top) return;
  if (e.key === 'Escape' && top.dismissible) {
    e.preventDefault();
    e.stopImmediatePropagation();
    top.close();
  } else if (e.key === 'Tab') {
    const all = [...top.el.querySelectorAll('button, input, textarea, select, [tabindex="0"]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent && !x.closest('[inert]'));
    if (!all.length) { e.preventDefault(); return; }
    const at = all.indexOf(document.activeElement), step = e.shiftKey ? -1 : 1;
    if (at < 0 || at + step < 0 || at + step >= all.length) {
      e.preventDefault();
      all.at(at + step >= all.length || (at < 0 && !e.shiftKey) ? 0 : -1).focus();
    }
  }
}

/** A question with two answers. Resolves true only for the first; the second has the focus, and Escape means the same. */
export const confirm = ({ title, text, yes, no }) => ask({
  label: title, className: 'confirm',
  build: panel => [
    h('h2', {}, title), text && h('p', {}, text),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'button', onclick: () => panel.close(true) }, yes),
      h('button', { type: 'button', class: 'button primary', 'data-focus': true, onclick: () => panel.close(false) }, no)),
  ],
});
