// The title screen, choosing detectives, and how to play.
import { h, button, icon } from './dom.js';
import { ask, confirm, openPanel } from './panels.js';
import { face, preloadPortraits } from './portrait.js';
import { roomBackdrop } from './closeup.js';
import { rain } from './rain.js';
import { settingsScreen } from './settings.js';
import { game } from '../case.js';
import { title, detectives } from '../data/story.js';
import { TEXT } from '../data/rules.js';
import { audio } from '../audio.js';
import { voice } from '../voice.js';
import { online } from '../net/online.js';
import { onlineScreen, resumeScreen, invitedTo } from './online.js';

/** Resolves once there is a case to play. */
export async function titleScreen({ newCase, table }) {
  const panel = openPanel({
    label: title.name, kind: 'scene', className: 'title-screen', dismissible: false,
    build: self => {
      const start = async () => {
        audio.unlock();
        if (game.inProgress && game.phase !== 'over' && !await confirm({ title: 'Start again? The case in progress will be lost.', yes: 'Start again', no: 'Keep my case' })) return;
        const players = await setupScreen();
        if (!players) return;
        game.newCase(players);
        self.close();
      };
      const carryOn = () => { audio.unlock(); self.close(); };
      // The online case takes the place of this browser's own until the table is left.
      const together = async screen => { audio.unlock(); if (await screen()) self.close(); };
      const canContinue = game.inProgress && !game.online, waiting = !online.active && online.waiting;
      if (newCase) queueMicrotask(start);
      if (table || invitedTo()) queueMicrotask(() => together(onlineScreen));
      else if (online.interrupted) queueMicrotask(() => together(resumeScreen)); // the phone reloaded the page behind their back
      return [
        roomBackdrop('hall'), rain(),
        h('div', { class: 'title-words' },
          h('p', { class: 'eyebrow' }, `Nightfall Mysteries  ·  ${title.case}`),
          h('h1', {}, title.name),
          h('p', { class: 'tagline' }, title.tagline),
          saveNotice(),
          h('nav', { class: 'title-menu', 'aria-label': 'Main menu' },
            canContinue && button('Continue', carryOn, { class: 'button primary', 'data-focus': true }),
            button('New case', start, { class: `button ${canContinue ? '' : 'primary'}`, 'data-focus': !canContinue }),
            waiting && button(`Go back to ${waiting.started ? 'online case' : 'table'} ${waiting.code}`, () => together(resumeScreen)),
            button('Play online with friends', () => together(onlineScreen)),
            button('How to play', () => helpScreen()),
            button('Settings', () => settingsScreen())),
          h('p', { class: 'fine' }, title.date)),
      ];
    },
  });
  await panel.closed;
}

function saveNotice() {
  if (!game.canSave) return h('p', { class: 'notice', role: 'status' }, 'This browser will not let the game keep your place. You can still play, but keep the page open.');
  if (game.saveStatus === 'unreadable') return h('p', { class: 'notice', role: 'status' }, 'The saved case could not be read, so it cannot be continued. Please start a new one.');
  return null;
}

const SEATS = ['First', 'Second', 'Third', 'Fourth'];

/** Resolves with [{id, name}] in seat order, or undefined if the player goes back. */
function setupScreen() {
  for (const d of detectives) preloadPortraits(d.id, ['calm']);
  voice.say(title.tagline, { pause: 600 });
  return ask({
    label: 'Choose your detectives', kind: 'scene', className: 'setup-screen',
    build: panel => {
      const picked = [], names = Object.fromEntries(detectives.map(d => [d.id, d.name]));
      const begin = button('', () => panel.close(picked.map(id => ({ id, name: names[id] }))), { class: 'button primary begin' });
      const cards = detectives.map(d => {
        const seat = h('span', { class: 'seat' });
        const pick = h('button', { type: 'button', class: 'pick', onclick: () => toggle(d.id) },
          h('span', { class: 'pick-frame' }, face(d.id)), h('span', { class: 'pick-name' }, d.name), h('span', { class: 'pick-about' }, d.background), seat);
        const name = h('input', { type: 'text', value: d.name, maxlength: 14, autocomplete: 'off', spellcheck: 'false', 'aria-label': `Name for the detective ${d.name}`, oninput: e => { names[d.id] = e.target.value; } });
        return { id: d.id, pick, seat, field: h('label', { class: 'name-field' }, h('span', {}, 'Played by'), name), el: h('li', { class: 'detective' }) };
      });
      for (const c of cards) c.el.append(c.pick, c.field);

      function toggle(id) {
        if (picked.includes(id)) picked.splice(picked.indexOf(id), 1); else picked.push(id);
        audio.play('click');
        if (picked.includes(id)) voice.say(detectives.find(d => d.id === id).background, { pause: 150 });
        update();
      }
      function update() {
        for (const c of cards) {
          const at = picked.indexOf(c.id);
          c.pick.setAttribute('aria-pressed', at >= 0);
          c.el.classList.toggle('chosen', at >= 0);
          c.field.classList.toggle('waiting', at < 0);
          c.field.querySelector('input').disabled = at < 0;
          c.seat.textContent = at < 0 ? 'Tap to choose' : picked.length === 1 ? 'Investigating alone' : `${SEATS[at]} to play`;
        }
        begin.disabled = !picked.length;
        begin.textContent = !picked.length ? 'Choose a detective' : picked.length === 1 ? 'Begin alone' : `Begin with ${picked.length} players`;
      }
      update();
      return [
        roomBackdrop('cloakroom'),
        h('div', { class: 'setup' },
          h('header', {}, h('h2', {}, 'Who was at dinner?'), h('p', {}, 'Choose one detective to investigate alone, or up to four to share this screen and take turns with the lantern.')),
          h('ul', { class: 'detectives' }, cards.map(c => c.el)),
          h('div', { class: 'row' }, button('Back', () => panel.close()), begin)),
      ];
    },
  });
}

export function helpScreen() {
  const touch = matchMedia('(pointer: coarse)').matches, item = (name, head, text) => h('li', {}, icon(name), h('div', {}, h('h3', {}, head), h('p', {}, text)));
  return ask({
    label: 'How to play', kind: 'sheet', className: 'help',
    build: () => [
      h('h2', {}, 'How to play'),
      h('ul', { class: 'help-list' },
        item('lantern', 'Walk and look', touch ? 'Tap where you want to go, or hold a finger down and walk after it. Tap the same place twice to hurry. Tap an object, a person or a door to use it. Zoom with two fingers.'
          : 'Click where you want to go, or use the arrow keys or W A S D, with Shift to hurry. Near an object, a person or a door, press E or click the button at the foot of the screen. Zoom with the mouse wheel, or + and −.'),
        item('book', 'Keep a case book', `Evidence and statements are written down for you. ${touch ? 'Tap the open book to read them, and the folded map to go to a room you have seen' : 'Press N to read them, and M for the map'}.`),
        item('hint', 'Ask for help', `${touch ? 'Tap the lamp' : 'Press H'} for a hint. The first two about each clue are free. The third weakens your case, and says so first.`),
        item('seal', 'The Black Ledger', 'Three times tonight a collector will offer each of you a private deal. Every deal weakens the case, and nobody’s vote is read out until the end.'),
        item('lock', 'Name the killer', `${TEXT.chargeHelp} ${TEXT.chargeHead}`)),
      h('p', { class: 'fine' }, 'With friends, three discoveries on one shared screen end a turn. Online, everyone walks and searches at once. The case saves itself as you play. The narrator’s voice can be turned down or off in the settings.'),
    ],
  });
}
