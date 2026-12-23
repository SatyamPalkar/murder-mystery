// What stays on screen while people walk about: where you are, what to try, who holds the lantern, and the main buttons.
import { h, button, icon, announce } from './dom.js';
import { face } from './portrait.js';
import { game } from '../case.js';
import { NUMBERS, TEXT } from '../data/rules.js';

const CAPTION_MS = 6500;

/** actions = {interact, hint, map, notebook, menu, endTurn, charge} */
export function createHud(actions) {
  const place = h('p', { class: 'hud-room' }), nudge = h('p', { class: 'hud-nudge' });
  const tool = (name, label, key, run) => h('button', { type: 'button', class: `tool tool-${name}`, 'aria-label': `${label} (${key})`, title: `${label} (${key})`, onclick: run }, icon(name), h('span', { class: 'tool-label', 'aria-hidden': 'true' }, label));
  const hint = tool('hint', 'Hint', 'H', actions.hint);
  const prompt = h('button', { type: 'button', class: 'prompt', hidden: true, onclick: actions.interact });
  const charge = button(TEXT.chargeReady, actions.charge, { class: 'button primary hud-charge', hidden: true });
  const lantern = h('div', { class: 'hud-lantern' });
  const caption = h('p', { class: 'caption', hidden: true });
  let lastFind = Date.now(), lastCount = 0, captionTimer;

  const el = h('div', { class: 'hud', hidden: true },
    h('header', { class: 'hud-top' }, h('div', { class: 'hud-place' }, place, nudge),
      h('nav', { class: 'tools', 'aria-label': 'Case tools' }, hint, tool('map', 'Map', 'M', actions.map), tool('book', 'Case book', 'N', actions.notebook), tool('menu', 'Menu', 'Esc', actions.menu))),
    caption, h('footer', { class: 'hud-foot' }, lantern, h('div', { class: 'hud-centre' }, prompt, charge)));

  function drawLantern() {
    const left = game.actionsLeft;
    lantern.replaceChildren(
      h('div', { class: 'holder' }, face(game.active), h('div', {}, h('b', {}, game.nameOf(game.active)),
        !game.solo && h('span', { class: 'pips', role: 'img', 'aria-label': `${left} of ${NUMBERS.actionsPerTurn} discoveries left this turn` }, Array.from({ length: NUMBERS.actionsPerTurn }, (_, i) => h('i', { class: i < left ? 'lit' : '' }))))),
      ...(game.solo ? [] : [h('button', { type: 'button', class: 'button quiet pass-lantern', onclick: actions.endTurn }, icon('lantern'), 'Pass the lantern')]));
  }

  function say(text) {
    clearTimeout(captionTimer);
    caption.textContent = text;
    caption.hidden = false;
    caption.classList.remove('fresh');
    void caption.offsetWidth; // restarts the fade
    caption.classList.add('fresh');
    captionTimer = setTimeout(() => { caption.hidden = true; }, CAPTION_MS);
    announce(text);
  }

  setInterval(() => hint.classList.toggle('glow', !el.hidden && Date.now() - lastFind > NUMBERS.hintOfferMs), 5000);

  return {
    el, say,
    show(on) { el.hidden = !on; lastFind = Date.now(); lastCount = game.found.size; },
    near(thing) {
      prompt.hidden = !thing;
      if (thing) prompt.replaceChildren(h('kbd', { 'aria-hidden': 'true' }, 'E'), h('span', {}, promptText(thing)));
    },
    update() {
      if (!game.ids.length) return;
      if (game.found.size !== lastCount) {
        if (lastCount < NUMBERS.chargeAtClues && game.hasEnoughToCharge) say(`Far off, the sea turns over on the sand. ${TEXT.chargeReady}`);
        lastCount = game.found.size;
        lastFind = Date.now();
        hint.classList.remove('glow');
      }
      place.textContent = game.roomInfo(game.room).name;
      nudge.textContent = objective();
      charge.hidden = !game.hasEnoughToCharge;
      drawLantern();
    },
  };
}

const promptText = ({ kind, id, label }) => ({
  clue: () => `Examine: ${label || game.clue(id).object}`,
  guest: () => `Talk to ${game.guest(id).name}`,
  door: () => `Go to the ${game.roomInfo(id)?.name.toLowerCase() || label}`,
})[kind]();

/** A nudge about what to do next. It depends only on where the party has been and how much it knows, never on what matters. */
function objective() {
  const unseen = game.story.rooms.filter(r => !game.visited.has(r.id));
  const strangers = game.story.guests.filter(g => !game.statements(g.id).length);
  if (!game.visited.has('study')) return 'The shot came from the study. Start there.';
  if (game.found.size < 3) return 'Look closely at the rooms. Something is out of place.';
  if (strangers.length === 3) return 'Three guests remain. Ask them where they were.';
  if (unseen.length) return `You have not yet seen the ${unseen[0].name.toLowerCase()}.`;
  if (strangers.length) return `You have not yet spoken to ${strangers[0].name}.`;
  return game.chargeLockText() || 'Search on, or name the killer.';
}
