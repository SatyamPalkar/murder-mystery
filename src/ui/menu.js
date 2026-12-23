// The menu, and the hint card.
import { h, button, icon } from './dom.js';
import { ask } from './panels.js';
import { game } from '../case.js';
import { audio } from '../audio.js';

/** Closes with the id of the chosen item, or undefined to go back to the game. */
export function menuScreen() {
  const items = [['resume', 'Return to the manor'], ['private', 'Private pages'], ['settings', 'Settings'], ['help', 'How to play'], ['title', 'Save and leave']];
  return ask({
    label: 'Menu', className: 'menu',
    build: panel => [
      h('h2', {}, 'Blackmere'), h('nav', { class: 'menu-list' }, items.map(([id, text], i) => button(text, () => panel.close(id), { class: `button ${i ? '' : 'primary'}` }))),
      h('p', { class: 'fine' }, game.canSave ? 'The case is saved as you play.' : 'This browser cannot keep your place. Closing the page ends the case.'),
    ],
  });
}

export function hintScreen() {
  return ask({
    label: 'Hint', className: 'hint-card',
    build: () => {
      const body = h('div', { role: 'status' });
      const draw = () => {
        const { told, next } = game.hint();
        body.replaceChildren(...told.map(t => h('p', { class: 'lead' }, t)),
          ...(next ? [h('div', { class: 'row' }, h('p', { class: 'fine' }, next.cost), button(next.button, () => { game.takeHint(); audio.play('paper'); draw(); body.querySelector('button')?.focus(); }, { class: 'button primary', 'data-focus': true }))] : []));
      };
      draw();
      return [icon('hint'), h('h2', {}, 'A second pair of eyes'), body];
    },
  });
}
