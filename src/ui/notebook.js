// The shared case book: evidence, what each guest has said, and the way to a charge.
// It closes with what the player wants to do next: {do: 'charge' | 'private' | 'puzzle', puzzle?}.
import { h, button, icon } from './dom.js';
import { ask } from './panels.js';
import { closeup } from './closeup.js';
import { face } from './portrait.js';
import { looseEnds } from './puzzles.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { TEXT } from '../data/rules.js';
import { voice } from '../voice.js';
import { listenButton } from './listen.js';

let lastTab = 'evidence';

export function notebookScreen() {
  audio.play('page');
  return ask({
    label: 'Case book', kind: 'sheet', className: 'notebook',
    build: panel => {
      const page = h('div', { class: 'notebook-page', role: 'tabpanel', tabindex: '0' });
      const tabs = [
        { id: 'evidence', name: 'Evidence', draw: () => evidence(panel) },
        ...game.story.guests.map(g => ({ id: g.id, name: g.name.split(' ')[0], draw: () => statements(g) })),
      ];
      const bar = tabBar(tabs, tabs.find(t => t.id === lastTab) || tabs[0], tab => { lastTab = tab.id; page.replaceChildren(...tab.draw()); page.scrollTop = 0; page.setAttribute('aria-label', tab.name); });
      const locked = game.chargeLockText();
      return [
        h('header', { class: 'notebook-head' }, h('h2', {}, 'Case book'), h('p', { class: 'fine' }, `${count(game.found.size, 'clue')}  ·  ${game.caseLabel}`)),
        bar, page,
        h('footer', { class: 'notebook-foot' },
          h('p', { class: 'fine' }, locked || TEXT.chargeReady),
          h('div', { class: 'row' },
            button('Private pages', () => panel.close({ do: 'private' }), { class: 'button quiet' }),
            button(TEXT.chargeButton, () => panel.close({ do: 'charge' }), { class: 'button primary', disabled: Boolean(locked) }))),
      ];
    },
  });
}

const count = (n, word) => `${n || 'No'} ${word}${n === 1 ? '' : 's'}`;

function tabBar(tabs, first, choose) {
  const buttons = tabs.map(t => h('button', { type: 'button', role: 'tab', class: 'tab', onclick: () => { audio.play('page'); pick(t); } }, t.name));
  function pick(tab) {
    buttons.forEach((b, i) => { const on = tabs[i] === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; b.toggleAttribute('data-focus', on); });
    choose(tab);
  }
  const bar = h('div', { class: 'tabs', role: 'tablist' }, buttons);
  bar.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = (buttons.indexOf(document.activeElement) + step + tabs.length) % tabs.length;
    pick(tabs[next]);
    buttons[next].focus();
  });
  pick(first);
  return bar;
}

function evidence(panel) {
  const loose = looseEnds().map(p => h('button', { type: 'button', class: 'loose', onclick: () => panel.close({ do: 'puzzle', puzzle: p }) }, icon('hint'), h('span', {}, h('b', {}, p.title), ' is still to be worked out.')));
  if (!game.found.size) return [...loose, h('p', { class: 'empty' }, 'Nothing yet. Look closely at the rooms, and at anything out of place.')];
  const items = [...game.found].reverse().map(id => {
    const clue = game.clue(id);
    const full = h('p', { class: 'clue-text', hidden: true }, clue.text);
    const head = h('button', { type: 'button', class: 'entry-head', 'aria-expanded': 'false', onclick: () => {
      full.hidden = !full.hidden;
      head.setAttribute('aria-expanded', !full.hidden);
      if (full.hidden) voice.stop(); else voice.say(clue.text);
    } }, closeup(id), h('span', { class: 'entry-words' }, h('b', {}, clue.title), h('span', { class: 'entry-place' }, game.roomInfo(clue.room).name, game.online && game.state.foundBy[id] && ` · found by ${game.nameOf(game.state.foundBy[id])}`), h('span', {}, clue.shortNote)), icon('down'));
    return h('li', { class: 'entry' }, head, full);
  });
  return [...loose, h('ul', { class: 'entries' }, items)];
}

/** The same words again, as they were spoken. */
const hearAgain = (guest, { seen, lines }) => { const button = listenButton([seen, ...lines.map(text => ({ speaker: guest.id, text }))].filter(Boolean), { begin: false, label: 'Hear it again' }); return button && h('dd', { class: 'hear' }, button); };

function statements(guest) {
  const said = game.statements(guest.id);
  return [
    h('div', { class: 'guest-head' }, face(guest.id), h('div', {}, h('h3', {}, guest.name), h('p', { class: 'fine' }, guest.role), game.isSilent(guest.id) && h('p', { class: 'fine' }, 'Accused. Will say no more.'))),
    said.length ? h('dl', { class: 'said' }, said.map(s => h('div', {}, h('dt', {}, s.about, s.changed && h('span', { class: 'tag' }, 'a new answer')), s.seen && h('dd', { class: 'seen' }, s.seen), s.lines.map(l => h('dd', {}, l)), hearAgain(guest, s)))) : h('p', { class: 'empty' }, `You have not questioned ${guest.name} yet.`),
  ];
}
