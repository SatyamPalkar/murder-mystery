// Small helpers for building screens. Text always goes in as text, so a player's name can never become markup.
import { ICONS } from './icons.js';

/** h('button', {class: 'plain', onclick: fn, 'aria-label': 'Close'}, 'Close') */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'style') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (['value', 'disabled', 'checked'].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

/** A drawing from icons.js. Decorative unless it is given a label. */
export function icon(name, label) {
  const el = h('span', { class: `icon icon-${name}`, ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) });
  el.innerHTML = ICONS[name];
  return el;
}

export const button = (label, onclick, props = {}) => h('button', { type: 'button', class: 'button', onclick, ...props }, label);

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Speaks a line to screen readers without showing it. */
export function announce(text) {
  const live = document.getElementById('ui-live');
  if (!live) return;
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = text; });
}
