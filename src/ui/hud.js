// What stays on screen while people walk about: where you are, what to try, who holds the lantern, and the main buttons.
import { h, button, icon, announce } from './dom.js';
import { face } from './portrait.js';
import { game } from '../case.js';
import { NUMBERS, TEXT } from '../data/rules.js';
import { online } from '../net/online.js';
import { voice } from '../voice.js';

const CAPTION_MS = 6500;

/** actions = {interact, hint, map, notebook, menu, endTurn, charge} */
export function createHud(actions) {
  const place = h('p', { class: 'hud-room' }), nudge = h('p', { class: 'hud-nudge' });
  const tool = (name, label, key, run) => h('button', { type: 'button', class: `tool tool-${name}`, 'aria-label': `${label} (${key})`, title: `${label} (${key})`, onclick: run }, icon(name), h('span', { class: 'tool-label', 'aria-hidden': 'true' }, label));
  const hint = tool('hint', 'Hint', 'H', actions.hint);
  const prompt = h('button', { type: 'button', class: 'prompt', hidden: true, onclick: actions.interact });
  const charge = button(TEXT.chargeButton, actions.charge, { class: 'button primary hud-charge', hidden: true });
  const lantern = h('div', { class: 'hud-lantern' });
  const passOn = h('button', { type: 'button', class: 'button pass-lantern', onclick: actions.endTurn }, icon('lantern'), 'Pass the lantern');
  const friends = h('div', { class: 'hud-friends', role: 'group', 'aria-label': 'The others' });
  const chat = h('button', { type: 'button', class: 'button pass-lantern hud-chat', hidden: true, onclick: actions.chat, title: 'Talk (T)' }, icon('chat'), 'Talk');
  const caption = h('p', { class: 'caption', hidden: true });
  let lastFind = Date.now(), lastCount = 0, gateWasOpen = false, captionTimer, waiting = null;

  const el = h('div', { class: 'hud', hidden: true },
    h('header', { class: 'hud-top' }, h('div', { class: 'hud-place' }, place, nudge),
      h('nav', { class: 'tools', 'aria-label': 'Case tools' }, hint, tool('map', 'Map', 'M', actions.map), tool('book', 'Case book', 'N', actions.notebook), tool('menu', 'Menu', 'Esc', actions.menu), charge)),
    caption, h('footer', { class: 'hud-foot' }, h('div', { class: 'hud-party' }, friends, lantern), h('div', { class: 'hud-centre' }, prompt), passOn, chat));

  function drawLantern() {
    const left = game.actionsLeft;
    lantern.replaceChildren(
      h('div', { class: 'holder' }, face(game.active), h('div', {}, h('b', {}, game.nameOf(game.active)),
        !game.ownScreen && h('span', { class: 'pips', role: 'img', 'aria-label': `${left} of ${NUMBERS.actionsPerTurn} discoveries left this turn` }, Array.from({ length: NUMBERS.actionsPerTurn }, (_, i) => h('i', { class: i < left ? 'lit' : '' }))))),
    );
    passOn.hidden = game.ownScreen;
    chat.hidden = !game.online;
    friends.replaceChildren(...(game.online ? game.ids.filter(id => id !== game.active) : []).map(id => {
      const away = !online.here(id), where = away ? 'away' : game.roomInfo(game.roomOf(id)).name;
      return h('div', { class: `friend ${away ? 'away' : game.roomOf(id) !== game.room ? 'elsewhere' : ''}` }, face(id), h('span', {}, h('b', {}, game.nameOf(id)), h('small', {}, where)));
    }));
  }

  /** `aloud`: the same words as they were recorded, or nothing to stay quiet. A line with no recording interrupts nobody. */
  function say(text, aloud = [text]) {
    const heard = voice.on && aloud.length > 0 && voice.has(aloud), ms = Math.max(CAPTION_MS, heard ? voice.seconds(aloud) * 1000 + 1200 : 0);
    if (heard) voice.say(aloud, { pause: 250 });
    clearTimeout(captionTimer);
    caption.textContent = text;
    caption.hidden = false;
    caption.classList.remove('fresh');
    caption.style.animationDuration = `${ms}ms`;
    void caption.offsetWidth; // restarts the fade
    caption.classList.add('fresh');
    captionTimer = setTimeout(() => {
      caption.hidden = true;
      if (waiting) { say(...waiting); waiting = null; }
    }, ms);
    announce(text);
  }

  /** Says a line now, or as soon as the one on screen has been read. */
  function sayNext(text, aloud) { if (caption.hidden) say(text, aloud); else waiting = [text, aloud]; }

  setInterval(() => hint.classList.toggle('glow', !el.hidden && Date.now() - lastFind > NUMBERS.hintOfferMs), 5000);

  return {
    el, say,
    show(on) { el.hidden = !on; lastFind = Date.now(); lastCount = game.found.size; gateWasOpen = on && game.hasEnoughToCharge; waiting = null; },
    near(thing) {
      prompt.hidden = !thing;
      if (thing) prompt.replaceChildren(h('kbd', { 'aria-hidden': 'true' }, 'E'), h('span', {}, promptText(thing)));
    },
    update() {
      if (!game.ids.length) return;
      if (game.found.size !== lastCount) {
        lastCount = game.found.size;
        lastFind = Date.now();
        hint.classList.remove('glow');
      }
      place.textContent = game.roomInfo(game.room).name;
      nudge.textContent = objective();
      charge.hidden = !game.hasEnoughToCharge;
      drawLantern();
    },
    /** Called when the table is free to walk on: the tide turns the first time a killer can be named. */
    settled() {
      if (gateWasOpen || !game.hasEnoughToCharge) return;
      gateWasOpen = true;
      sayNext(`${TEXT.tide} ${TEXT.chargeReady}`, [TEXT.tide, TEXT.chargeReady]);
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
  const strangers = game.chargeGate.guests;
  if (!game.visited.has('study')) return 'The shot came from the study. Start there.';
  if (game.found.size < 3) return 'Look closely at the rooms. Something is out of place.';
  if (strangers.length === 3) return 'Three guests remain. Ask them where they were.';
  if (unseen.length) return `You have not yet seen the ${unseen[0].name.toLowerCase()}.`;
  if (strangers.length) return `You have not yet questioned ${game.guest(strangers[0]).name}.`;
  return game.chargeLockText() || 'Search on, or name the killer.';
}
