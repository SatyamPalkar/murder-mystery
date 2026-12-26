// Screens meant for one pair of eyes. Everything private is reached through a black "pass the screen" page, and goes
// back behind it if the player switches tab or locks the phone.
import { h, button, icon } from './dom.js';
import { ask, HIDDEN } from './panels.js';
import { listenButton } from './listen.js';
import { face } from './portrait.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { TEXT, fill } from '../data/rules.js';

/** Who was last handed the screen, as far as this page knows. */
let holder = null;

async function passPage(id, message, buttonText) {
  if (game.ownScreen) return;
  audio.play('page');
  await ask({
    label: `Pass the screen to ${game.nameOf(id)}`, kind: 'scene', className: 'pass-screen', dismissible: false,
    build: panel => h('div', { class: 'pass' }, face(id), h('p', {}, message), button(buttonText, () => panel.close(), { class: 'button primary', 'data-focus': true })),
  });
  holder = id;
}

/** Before something private: always shown, and everyone else is asked to look away. */
export function passTo(id, message = fill(TEXT.pass, { name: game.nameOf(id) })) {
  return passPage(id, message, fill(TEXT.passButton, { name: game.nameOf(id) }));
}

/** Before something everyone may see: skipped if that player already has the screen. */
export async function shareWith(id) {
  if (holder !== id) await passPage(id, fill(TEXT.shared, { name: game.nameOf(id) }), TEXT.sharedButton);
}

/** Shows a private panel to one detective, going back to the pass screen as often as the page is hidden. */
export async function privately(id, show, message) {
  for (;;) {
    await passTo(id, message);
    const value = await show();
    if (value !== HIDDEN) return value;
  }
}

export const secretPanel = options => ask({ secret: true, dismissible: false, kind: 'sheet', ...options });

/** Private words are read aloud only to somebody who has a screen of their own. */
const readable = (lines, options) => game.ownScreen && listenButton(lines, options);
const letterPaper = (l, listen) => h('article', { class: 'letter' }, h('h3', {}, l.title), h('p', {}, l.text), listen === true && readable(l.text, { begin: false, label: 'Read it to me' }));

export function lettersScreen(id) {
  return secretPanel({
    label: 'Your private letters', className: 'private letters',
    build: panel => {
      const letters = game.lettersFor(id);
      return [
        h('p', { class: 'eyebrow' }, game.nameOf(id)),
        h('h2', {}, letters.length > 1 ? 'Your private letters' : 'Your private letter'),
        h('p', {}, TEXT.lettersFound), h('p', {}, game.detective(id).stake),
        h('div', { class: 'letter-pile' }, letters.map(l => letterPaper(l))),
        h('div', { class: 'row' }, readable([TEXT.lettersFound, game.detective(id).stake, ...letters.map(l => l.text)], { pause: 500 }), h('p', { class: 'fine' }, game.solo ? 'You can read them again in your private pages.' : 'You can read them again in your private pages. Tell the others as much as you like.'),
          button('Fold them away', () => panel.close(), { class: 'button primary', 'data-focus': true })),
      ];
    },
  });
}

const envelopePaper = e => h('article', { class: 'letter envelope' }, h('p', {}, e.text), h('p', { class: 'fine' }, game.solo ? TEXT.envelopeFootSolo : e.foot));

/** Shows a waiting envelope, if there is one. The caller has already made sure the right person is looking. */
export async function openEnvelope(id) {
  const envelope = game.unreadEnvelope(id);
  if (!envelope) return null;
  const value = await secretPanel({
    label: 'An envelope', kind: 'card', className: 'private envelope-card',
    build: panel => [
      h('p', { class: 'eyebrow' }, game.nameOf(id)), icon('seal'), h('h2', {}, TEXT.envelope), envelopePaper(envelope), readable(envelope.text, { pause: 500 }),
      button('Close', () => panel.close(), { class: 'button primary', 'data-focus': true }),
    ],
  });
  if (value !== HIDDEN) game.readEnvelope(envelope.round, id);
  return value;
}

/** The screen goes back to whoever holds the lantern: privately if an envelope is waiting for them. */
export async function returnLantern() {
  const id = game.active;
  if (game.unreadEnvelope(id)) await privately(id, () => openEnvelope(id));
  else await shareWith(id);
}

/** A detective's own letters, dealings and notes. */
export async function privatePages(id) {
  await privately(id, async () => {
    if (await openEnvelope(id) === HIDDEN) return HIDDEN;
    return pagesPanel(id);
  });
  await returnLantern();
}

function pagesPanel(id) {
  const { letters, choices, envelopes, note } = game.privatePages(id);
  return secretPanel({
    label: 'Private pages', className: 'private pages',
    build: panel => [
      h('p', { class: 'eyebrow' }, game.nameOf(id)),
      h('h2', {}, 'Private pages'),
      h('p', {}, game.solo ? TEXT.ruleSolo : TEXT.marksPrivate),
      h('h3', {}, 'Letters'), h('div', { class: 'letter-pile' }, letters.map(l => letterPaper(l, true))),
      choices.length > 0 && [h('h3', {}, 'Your dealings'), h('ul', { class: 'dealings' }, choices.map(c => h('li', {}, h('span', {}, c.title), h('b', {}, `You: ${c.label}`))))],
      envelopes.length > 0 && [h('h3', {}, 'From the collector'), h('div', { class: 'letter-pile' }, envelopes.map(envelopePaper))],
      h('h3', {}, 'Your notes'),
      h('textarea', { rows: 5, value: note, 'aria-label': 'Your private notes', placeholder: 'Only you can read this.', oninput: e => game.writeNote(id, e.target.value) }),
      h('div', { class: 'row' }, button('Close the pages', () => panel.close(), { class: 'button primary', 'data-focus': true })),
    ].flat(),
  });
}

/** With several players, asks whose private pages to open. */
export function whosePages() {
  if (game.ownScreen) return Promise.resolve(game.active);
  return ask({
    label: 'Private pages', className: 'whose',
    build: panel => [h('h2', {}, 'Whose private pages?'), h('div', { class: 'people' }, game.ids.map(id => h('button', { type: 'button', class: 'person', onclick: () => panel.close(id) }, face(id), h('span', {}, game.nameOf(id)))))],
  });
}
