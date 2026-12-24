// The opening scene, which can be skipped, and the rule card that follows the letters.
import { h, button, icon } from './dom.js';
import { ask } from './panels.js';
import { roomBackdrop } from './closeup.js';
import { listenButton } from './listen.js';
import { rain } from './rain.js';
import { typeInto } from './typing.js';
import { game } from '../case.js';
import { intro } from '../data/story.js';
import { TEXT, NUMBERS, fill } from '../data/rules.js';
import { audio } from '../audio.js';
import { voice } from '../voice.js';

export function openingScene() {
  return ask({
    label: 'The evening of 14 November 1932', kind: 'scene', className: 'opening', dismissible: false,
    build: panel => {
      const view = h('div', { class: 'opening-view' });
      const time = h('p', { class: 'opening-time' }), stage = h('p', { class: 'opening-stage' }), text = h('p', { class: 'opening-text', 'aria-live': 'polite' });
      const dots = h('p', { class: 'dots', role: 'img' }, intro.map(() => h('span')));
      const next = button('Continue', () => (typing.finished ? turn() : typing.finish()), { class: 'button primary', 'data-focus': true });
      let at = -1, typing;
      audio.setRecord(false);
      panel.closed.then(() => audio.setRecord(true));

      function turn() {
        at++;
        if (at >= intro.length) { panel.close(); return; }
        const beat = intro[at];
        if (beat.id === 'nocturne') audio.setRecord(true); // until ten past nine nobody has put a record on
        const picture = roomBackdrop(beat.room);
        picture.classList.add('drift');
        view.append(picture);
        if (view.children.length > 2) view.firstChild.remove();
        if (beat.sound) {
          audio.play(beat.sound);
          panel.el.classList.add('flash');
          setTimeout(() => panel.el.classList.remove('flash'), 900);
        }
        time.textContent = beat.time;
        stage.textContent = beat.stage;
        typing = typeInto(text, beat.text);
        voice.say(beat.text, { pause: beat.sound ? 1300 : 500 });
        voice.ready(intro[at + 1]?.text);
        [...dots.children].forEach((d, i) => d.classList.toggle('on', i <= at));
        dots.setAttribute('aria-label', `Part ${at + 1} of ${intro.length}`);
        if (at === intro.length - 1) next.textContent = 'Take up the lantern';
      }
      turn();
      return [
        view, rain(90),
        h('div', { class: 'opening-words', onclick: e => { if (!e.target.closest('button')) next.click(); } }, time, stage, text, h('div', { class: 'row' }, dots, next)),
        button('Skip', () => panel.close(), { class: 'button quiet skip' }),
      ];
    },
  });
}

export function ruleCard() {
  const rule = game.solo ? TEXT.ruleSolo : fill(TEXT.rule, { target: NUMBERS.freeMarksPerPlayer * game.ids.length });
  return ask({
    label: 'The Black Ledger', className: 'rule-card ledger-look', dismissible: false,
    build: panel => [
      icon('seal'), h('h2', {}, 'The Black Ledger'),
      h('p', {}, rule), h('p', {}, TEXT.harmRule), listenButton([rule, TEXT.harmRule], { pause: 500 }),
      button(game.ownScreen ? 'Begin' : `${game.nameOf(game.active)} takes the lantern`, () => panel.close(), { class: 'button primary', 'data-focus': true }),
    ],
  });
}
