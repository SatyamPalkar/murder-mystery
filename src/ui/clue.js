// The card that comes up when something is examined.
import { h, button, icon } from './dom.js';
import { ask } from './panels.js';
import { listenButton } from './listen.js';
import { closeup } from './closeup.js';
import { game } from '../case.js';
import { audio } from '../audio.js';

export function clueCard(clue, { isNew = false } = {}) {
  audio.play(isNew ? 'clue' : 'paper');
  return ask({
    label: clue.title, className: `clue-card ${isNew ? 'new' : ''}`,
    build: panel => [
      h('div', { class: 'clue-picture' }, closeup(clue.id)),
      h('div', { class: 'clue-words' },
        h('p', { class: 'eyebrow' }, clue.object || game.roomInfo(clue.room).name),
        h('h2', {}, clue.title),
        h('p', { class: 'clue-text' }, clue.text),
        h('div', { class: 'row' },
          h('p', { class: 'fine stamp' }, icon('book'), isNew ? 'Written in the case book' : 'In the case book'),
          listenButton(clue.text, { pause: isNew ? 700 : 250 }),
          button('Close', () => panel.close(), { class: 'button primary', 'data-focus': true }))),
    ],
  });
}

/** A locked thing that explains what it needs. */
export function lockedCard({ clue, text }) {
  audio.play('click');
  return ask({
    label: clue.object, className: 'clue-card',
    build: panel => [
      h('div', { class: 'clue-picture' }, closeup(clue.id)),
      h('div', { class: 'clue-words' },
        h('p', { class: 'eyebrow' }, game.roomInfo(clue.room).name),
        h('h2', {}, clue.object),
        h('p', { class: 'clue-text' }, text),
        h('div', { class: 'row' }, h('p', { class: 'fine stamp' }, icon('lock'), 'Not yet'), listenButton(text, { pause: 250 }), button('Leave it', () => panel.close(), { class: 'button primary', 'data-focus': true }))),
    ],
  });
}
