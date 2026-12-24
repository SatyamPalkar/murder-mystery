// A staged conversation: a large portrait, the guest's words, the questions that are open, and evidence to put in front of them.
import { h, button } from './dom.js';
import { openPanel, focusFirst } from './panels.js';
import { createStage } from './stage.js';
import { preloadPortraits } from './portrait.js';
import { closeup } from './closeup.js';
import { puzzleScreen } from './puzzles.js';
import { game } from '../case.js';
import { audio } from '../audio.js';

export async function talkScreen(guestId) {
  const guest = game.guest(guestId), stage = createStage();
  preloadPortraits(guestId);
  const asked = h('p', { class: 'talk-asked' });
  const menu = h('div', { class: 'talk-menu' });
  let puzzle = null;
  audio.duck(true);
  const panel = openPanel({
    label: `Talking to ${guest.name}`, kind: 'scene', className: 'talk',
    build: () => [h('p', { class: 'talk-role' }, guest.role), stage.el, asked, menu],
  });
  let open = true;
  panel.closed.then(() => { open = false; });

  /** `before`: what the narrator reads first. */
  async function speak(lines, about = '', before = []) {
    menu.replaceChildren();
    menu.hidden = true;
    asked.textContent = about;
    for (const [i, line] of lines.entries()) {
      if (!open) return;
      await stage.say(line, { hold: i === lines.length - 1, before: i ? [] : before });
    }
    if (open) questions();
  }

  function show(...content) {
    menu.replaceChildren(...content.filter(Boolean));
    menu.hidden = false;
    menu.scrollTop = 0;
    focusFirst(menu);
  }

  function questions() {
    const list = game.questionsFor(guestId), tired = game.actionsLeft <= 0, silent = game.isSilent(guestId);
    const row = q => h('li', {}, h('button', { type: 'button', class: `question ${q.asked ? 'asked' : ''}`, disabled: tired && !q.asked, onclick: () => put(q) }, q.text, q.asked && h('span', { class: 'tag' }, 'asked')));
    const fresh = list.filter(q => !q.asked), old = list.filter(q => q.asked);
    show(
      puzzle && game.puzzleOpen(puzzle.id) && button('Work out the times', solve, { class: 'button primary wide', 'data-focus': true }),
      tired && h('p', { class: 'fine' }, `${game.nameOf(game.active)} has asked enough for now.`),
      fresh.length > 0 && h('ul', { class: 'questions' }, fresh.map(row)),
      h('div', { class: 'talk-actions' },
        !silent && button('Show evidence', evidence, { disabled: !game.found.size }),
        button('Leave', () => panel.close(), { class: 'button quiet' })),
      old.length > 0 && h('ul', { class: 'questions old', 'aria-label': 'Already asked' }, old.map(row)));
  }

  function put(q) {
    const answer = game.ask(q.id);
    if (!answer) return;
    audio.play(answer.isNew ? 'page' : 'click');
    puzzle = answer.puzzle || puzzle;
    speak(answer.lines, q.text);
  }

  function evidence() {
    const clues = [...game.found].map(id => game.clue(id)).reverse();
    show(
      h('div', { class: 'talk-actions' }, h('h3', {}, `What will you show ${guest.name}?`), button('Back', questions, { class: 'button quiet' })),
      h('ul', { class: 'evidence-grid' }, clues.map(clue => h('li', {}, h('button', { type: 'button', class: 'evidence', onclick: () => present(clue) }, closeup(clue.id), h('span', {}, clue.title))))));
  }

  function present(clue) {
    const line = game.showEvidence(clue.id, guestId);
    if (!line) return;
    audio.play('paper');
    speak([line], clue.shown, clue.shown);
  }

  async function solve() {
    await puzzleScreen(puzzle);
    if (open) questions();
  }

  const strangers = game.questionsFor(guestId).every(q => !q.asked);
  speak([game.greeting(guestId)], '', strangers ? guest.role : []);
  await panel.closed;
  audio.duck(false);
}
