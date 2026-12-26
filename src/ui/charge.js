// Naming the killer: who, why and how, with one proof for each, and a signature that cannot be taken back.
import { h, button, icon } from './dom.js';
import { ask, openPanel, focusFirst } from './panels.js';
import { createStage } from './stage.js';
import { closeup } from './closeup.js';
import { face } from './portrait.js';
import { holdButton, arrowsBetween } from './hold.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { bus } from '../bus.js';
import { voice } from '../voice.js';
import { online } from '../net/online.js';
import { accusation } from '../data/story.js';
import { SLOTS, TEXT, fill } from '../data/rules.js';

const STEP_NAMES = { who: 'Who', why: 'Why', how: 'How', sign: 'Sign' };
const STEPS = [...SLOTS, 'sign'];
let draft = null;

/** The charge as far as it has been drawn up. Kept while the page is open, so players can leave and look again. */
function currentDraft() {
  if (draft?.seed !== game.state.seed) draft = { seed: game.state.seed, answers: {}, proofs: {}, signer: game.ownScreen ? game.active : null };
  return draft;
}

/** Everyone has been called into the hall. Said once, before the first charge is drawn up. */
export async function chargeOpening() {
  const d = currentDraft();
  if (d.opened || game.lastCharge) return;
  d.opened = true;
  const stage = createStage();
  const panel = openPanel({ label: 'Everyone is called to the hall', kind: 'scene', className: 'event', dismissible: false, build: () => stage.el });
  await stage.say({ text: accusation.opening });
  panel.close();
}

/** Resolves true if a charge was signed. */
export function chargeScreen() {
  const d = currentDraft(), charges = game.state.charges.length;
  audio.play('page');
  return askUnless(() => game.phase === 'over' || game.state.charges.length > charges, {
    label: TEXT.chargeButton, kind: 'sheet', className: 'charge',
    build: panel => {
      const page = h('div', { class: 'charge-page' });
      const steps = STEPS.map(s => h('button', { type: 'button', class: 'step', onclick: () => go(s) }, STEP_NAMES[s]));
      const complete = s => Boolean(d.answers[s] && d.proofs[s]);

      function go(step) {
        steps.forEach((b, i) => {
          const s = STEPS[i];
          b.toggleAttribute('aria-current', s === step);
          b.classList.toggle('done', s !== 'sign' && complete(s));
          b.disabled = s === 'sign' && !SLOTS.every(complete);
        });
        page.replaceChildren(...(step === 'sign' ? signature() : question(step)));
        page.scrollTop = 0;
        if (step === 'sign') voice.stop(); else voice.say(accusation[step].question, { pause: 350 });
        return page;
      }

      function question(slot) {
        const part = accusation[slot], next = STEPS[STEPS.indexOf(slot) + 1];
        const onward = button(next === 'sign' ? 'Read the charge' : 'Next', () => focusFirst(go(SLOTS.every(complete) ? 'sign' : SLOTS.find(s => !complete(s)) || next)), { class: 'button primary', disabled: !complete(slot) });
        const option = (kind, id, chosen, ...content) => h('button', { type: 'button', class: `option option-${kind}`, 'aria-pressed': chosen, onclick: e => choose(kind, id, e.currentTarget) }, ...content);

        function choose(kind, id, el) {
          audio.play('click');
          if (kind === 'answer') d.answers[slot] = id;
          else {
            for (const s of SLOTS) if (d.proofs[s] === id) delete d.proofs[s];
            d.proofs[slot] = id;
            drawNote();
          }
          for (const o of el.closest('.options').querySelectorAll('.option')) o.setAttribute('aria-pressed', o === el);
          onward.disabled = !complete(slot);
          steps.forEach((b, i) => { if (i < SLOTS.length) b.classList.toggle('done', complete(SLOTS[i])); });
          steps.at(-1).disabled = !SLOTS.every(complete);
        }
        const note = h('div', { class: 'proof-note', role: 'status' });
        function drawNote() {
          const clue = game.clue(d.proofs[slot]);
          note.replaceChildren(...(clue ? [h('b', {}, clue.title), h('span', {}, clue.shortNote)] : []));
        }
        drawNote();
        const usedFor = id => SLOTS.find(s => s !== slot && d.proofs[s] === id);
        return [
          h('h3', {}, part.question),
          arrowsBetween(h('div', { class: `options answers answers-${slot}` }, part.choices.map(c => option('answer', c.id, d.answers[slot] === c.id, slot === 'who' && face(c.id), h('span', {}, c.text))))),
          h('h3', {}, 'What proves it?'),
          arrowsBetween(h('div', { class: 'options proofs' }, [...game.found].reverse().map(id => option('proof', id, d.proofs[slot] === id, closeup(id), h('span', {}, game.clue(id).title, usedFor(id) && h('small', {}, `Proves “${STEP_NAMES[usedFor(id)]}”`)))))),
          h('div', { class: 'row sticky' }, note, onward),
        ];
      }

      function signature() {
        const lines = SLOTS.map(s => h('li', {}, closeup(d.proofs[s]), h('div', {}, h('span', { class: 'fine' }, accusation[s].question), h('b', {}, accusation[s].choices.find(c => c.id === d.answers[s]).text), h('span', {}, `Proof: ${game.clue(d.proofs[s]).title}`))));
        const place = h('div', { class: 'signing' });
        const problem = () => game.chargeProblem({ ...d, signer: d.signer || game.active });
        function drawSeal() {
          if (problem()) { place.replaceChildren(h('p', { class: 'notice', role: 'alert' }, problem())); return; }
          place.replaceChildren(...[
            game.ownScreen ? h('p', {}, game.solo ? TEXT.chargeSignerSolo : `You sign for all of you. ${TEXT.chargeSignerSolo}`) : [h('p', {}, TEXT.chargeSigner), arrowsBetween(h('div', { class: 'people' }, game.ids.map(id => h('button', { type: 'button', class: 'person', 'aria-pressed': d.signer === id, onclick: () => { d.signer = id; audio.play('click'); drawSeal(); place.querySelector('.hold')?.focus(); } }, face(id), h('span', {}, game.nameOf(id))))))],
            d.signer && holdButton({ label: fill(TEXT.chargeSeal, { name: game.nameOf(d.signer) }), className: 'sign', onSeal: sign }),
          ].flat().filter(Boolean));
        }
        drawSeal();
        return [h('h3', {}, 'The charge'), h('ul', { class: 'charge-lines' }, lines), place];
      }

      /** Online, only the host can open the votes: the charge is sent, and their phone may have gone to sleep. */
      function waitForHost() {
        const place = page.querySelector('.signing'), say = () => place.replaceChildren(h('p', { class: 'lead', role: 'status' }, online.status === 'open' ? 'Signed. Waiting for the verdict.' : `Signed. The device of ${online.people.find(p => p.key === 0)?.name || 'the host'} cannot be reached just now. Keep this page open: the charge is sent as soon as they are back.`));
        for (const b of steps) b.disabled = true;
        say(); bus.on('online', say); panel.closed.then(() => bus.off('online', say));
      }
      async function sign() {
        const answer = game.signCharge({ ...d });
        if (answer instanceof Promise) waitForHost();
        if (!await answer) { if (panel.el.isConnected) go('sign'); return; }
        audio.play('gavel');
        d.signer = game.ownScreen ? game.active : null;
        panel.close(true);
      }

      go(SLOTS.find(s => !complete(s)) || 'sign');
      return [
        h('header', {}, h('h2', {}, TEXT.chargeButton), h('p', { class: 'fine' }, game.chargesLeft > 1 ? TEXT.chargeHead : 'You have one charge left.')),
        h('div', { class: 'steps', role: 'group', 'aria-label': 'Parts of the charge' }, steps), page,
      ];
    },
  });
}

/** Online, somebody else may sign a charge first: then there is nothing left to draw up here. */
async function askUnless(settled, options) {
  let panel;
  const look = () => { if (settled()) panel.close(true); };
  panel = openPanel(options);
  bus.on('online:case', look);
  const value = await panel.closed;
  bus.off('online:case', look);
  return value;
}

/** What came of a first charge that did not hold. */
export async function verdictScreen() {
  audio.play('sting_reveal');
  const { who } = game.lastCharge.answers, { accused } = game.guest(who);
  voice.say([{ speaker: who, text: accused.text }, game.verdict()], { pause: 1500 });
  await ask({
    label: 'The charge does not hold', className: 'verdict', dismissible: false,
    build: panel => [
      face(who, { expr: accused.expr }), h('h2', {}, 'The charge does not hold'),
      game.online && h('p', { class: 'fine' }, `The charge was signed by ${game.nameOf(game.lastCharge.signer)}.`),
      h('blockquote', {}, accused.text, h('footer', {}, game.nameOf(who))),
      h('p', {}, game.verdict()),
      h('div', { class: 'row' }, h('p', { class: 'fine stamp' }, icon('lock'), 'Which parts held, nobody will tell you.'), button('Search on', () => panel.close(), { class: 'button primary', 'data-focus': true })),
    ],
  });
  game.seenVerdict();
}
