// The Black Ledger. A vote is sealed and saved the moment the button is held long enough. Nothing shown here, before or
// after, tells anyone how anyone else voted.
import { h, wait, icon, button } from './dom.js';
import { ask, openPanel, HIDDEN } from './panels.js';
import { privately, passTo, openEnvelope, returnLantern, secretPanel } from './privacy.js';
import { holdButton, arrowsBetween } from './hold.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { voice } from '../voice.js';
import { world } from '../world/index.js';
import { TEXT, fill } from '../data/rules.js';

/** Runs one vote from wherever it stands until the whole table has sealed. */
export async function voteScreens(round) {
  await interrupt();
  let sealed = false;
  for (let step; (step = game.next())?.kind === 'vote' && step.round === round; sealed = true) {
    const id = step.seat;
    await privately(id, async () => {
      if (await openEnvelope(id) === HIDDEN) return HIDDEN;
      return ballot(round, id);
    }, sealed ? `${TEXT.sealed} ${fill(TEXT.pass, { name: game.nameOf(id) })}` : undefined);
  }
  await closing();
  if (game.ownScreen) await openEnvelope(game.active);
}

async function interrupt() {
  audio.play('thunder');
  world.stage('interrupt');
  voice.say(TEXT.interrupt, { pause: 400 });
  const panel = openPanel({ label: 'The Black Ledger', kind: 'scene', className: 'interrupt', dismissible: false, keepsVoice: true, build: () => [icon('seal'), h('p', { role: 'status', tabindex: '-1', 'data-focus': true }, TEXT.interrupt)] });
  await wait(game.settings.reducedMotion ? 1400 : 2200);
  panel.close();
}

function ballot(round, id) {
  const { title, intro, stands, choices } = game.ballot(round, id);
  audio.play('heartbeat');
  if (game.ownScreen) voice.say(intro, { queue: true });
  return secretPanel({
    label: title, className: 'ballot ledger-look',
    build: panel => {
      const seal = key => {
        game.castVote(round, id, key);
        audio.play('seal');
        panel.close();
      };
      return [
        h('p', { class: 'eyebrow' }, game.nameOf(id)),
        h('h2', {}, title), h('p', { class: 'ballot-intro' }, intro),
        arrowsBetween(h('div', { class: 'ballot-choices' }, choices.map((c, i) => holdButton({ label: c.label, note: c.note, onSeal: () => seal(c.key), 'data-focus': i === 0 })))),
        h('p', { class: 'fine' }, stands),
        h('p', { class: 'fine' }, game.settings.tapToSeal ? 'Tap twice to seal. This cannot be undone.' : TEXT.hold),
      ];
    },
  });
}

const stillWriting = () => game.unsealed.length > 0 && game.online && h('p', { class: 'fine' }, `${names(game.unsealed)} ${game.unsealed.length > 1 ? 'are' : 'is'} still choosing. You need not wait.`);
const names = ids => ids.map(id => game.nameOf(id)).join(', ').replace(/, ([^,]*)$/, ' and $1');

const closing = () => {
  const said = game.unsealed.length ? [TEXT.sealed] : game.ownScreen ? [TEXT.sealed, TEXT.allSealed] : [TEXT.allSealed];
  voice.say(said, { pause: 500 });
  return ask({
    label: 'The Black Ledger', className: 'ledger-look closing', dismissible: false,
    build: panel => [icon('seal'), h('p', { class: 'lead' }, said.join(' ')), stillWriting(), button('Continue', () => panel.close(), { class: 'button primary', 'data-focus': true })],
  });
};

/** The end of a turn. */
export async function handOver(message) {
  const next = game.nextDetective;
  await passTo(next, message);
  game.passLantern();
  if (await openEnvelope(next) === HIDDEN) await returnLantern();
}
