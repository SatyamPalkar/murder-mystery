// Decides what comes next. One thing happens at a time: while a screen is open the manor waits, and when it closes the
// director deals with whatever the case says is due before anyone walks on.
import { game } from '../case.js';
import { world } from '../world/index.js';
import { audio } from '../audio.js';
import { openPanel } from './panels.js';
import { createStage, playBeats } from './stage.js';
import { titleScreen, helpScreen } from './title.js';
import { openingScene, ruleCard } from './opening.js';
import { lettersScreen, privately, privatePages, whosePages, passTo } from './privacy.js';
import { voteScreens, returnLantern, handOver } from './ledger.js';
import { chargeScreen, verdictScreen } from './charge.js';
import { endingScreens } from './ending.js';
import { clueCard, lockedCard } from './clue.js';
import { puzzleScreen } from './puzzles.js';
import { talkScreen } from './talk.js';
import { notebookScreen } from './notebook.js';
import { mapScreen } from './map.js';
import { menuScreen, hintScreen } from './menu.js';
import { settingsScreen } from './settings.js';
import { TEXT, fill } from '../data/rules.js';

const STAGE_LIMIT_MS = 12000;

export function createDirector(hud) {
  let busy = false, walking = false;

  /** Runs one thing the players asked for, then everything that follows from it. */
  async function run(action) {
    if (busy) return;
    busy = true;
    world.pause();
    try {
      await action?.();
      await settle();
    } finally {
      busy = false;
      if (walking) { sync(); world.resume(); }
    }
  }

  function sync() {
    hud.update();
    world.refresh();
  }

  async function enterManor() {
    if (walking) return;
    walking = true;
    hud.show(true);
    hud.update();
    await world.start(game.room, game.active);
    world.pause();
  }

  /** Deals with everything that is due, in the order the case gives it. */
  async function settle() {
    for (let step; (step = game.next()); sync()) {
      if (step.kind === 'intro') { await openingScene(); game.finishIntro(); }
      else if (step.kind === 'letters') await letters(step.seat);
      else if (step.kind === 'rules') { await ruleCard(); game.finishRules(); }
      else if (step.kind === 'ending') { await finale(); return; }
      else {
        await enterManor();
        await INTERRUPTIONS[step.kind](step);
      }
    }
    if (game.phase === 'play') await enterManor();
  }

  const INTERRUPTIONS = {
    verdict: verdictScreen,
    vote: async ({ round }) => {
      await voteScreens(round);
      if (!game.solo && game.next()?.kind !== 'handover') await returnLantern();
    },
    event: ({ id }) => playEvent(id),
    handover: passLantern,
  };

  async function passLantern() {
    await handOver(fill(TEXT.handOver, { name: game.nameOf(game.active), next: game.nameOf(game.nextDetective) }));
    world.setDetective(game.active);
  }

  async function letters(id) {
    await privately(id, () => lettersScreen(id));
    game.readLetters(id);
    if (game.phase === 'rules') await passTo(game.active);
  }

  async function playEvent(id) {
    const event = game.event(id), stage = createStage();
    const limit = new Promise(resolve => setTimeout(resolve, STAGE_LIMIT_MS));
    const staged = world.stage(id).catch(() => {});
    // A scene that outlasts the words puts the controls back as it found them, switched off, so switch them on again.
    staged.then(() => { if (walking && !busy) world.resume(); });
    await Promise.race([staged, limit]); // the words must come even if the scene cannot play
    const panel = openPanel({ label: event.title, kind: 'scene', className: 'event', dismissible: false, build: () => stage.el });
    await playBeats(stage, event.beats);
    panel.close();
    game.finishEvent(id);
  }

  async function finale() {
    walking = false;
    hud.show(false);
    await title({ newCase: await endingScreens() === 'new' });
  }

  /** The title screen, and whatever is chosen there. `newCase` goes straight to choosing detectives. */
  async function title({ newCase = false } = {}) {
    walking = false;
    hud.show(false);
    await titleScreen({ newCase });
    await settle();
  }

  const inspect = async id => {
    const seen = game.inspect(id);
    if (!seen) return;
    sync();
    await world.closeUp(id);
    if (seen.kind === 'clue') await clueCard(seen.clue, seen);
    else if (seen.kind === 'locked') await lockedCard(seen);
    else await puzzleScreen(seen.puzzle);
    world.closeUp(null);
  };

  const talk = async id => {
    world.closeUp(id);
    await talkScreen(id);
    world.closeUp(null);
  };

  async function nameKiller() {
    if (!game.openCharge()) {
      await settle();
      if (!game.openCharge()) return;
    }
    await chargeScreen();
  }

  async function notebook() {
    const choice = await notebookScreen();
    if (choice?.do === 'charge') await nameKiller();
    else if (choice?.do === 'private') await readPrivate();
    else if (choice?.do === 'puzzle') await puzzleScreen(choice.puzzle);
  }

  async function readPrivate() {
    const id = await whosePages();
    if (id) await privatePages(id);
  }

  async function map() {
    const room = await mapScreen();
    if (room) await world.goTo(room);
  }

  async function menu() {
    const choice = await menuScreen();
    if (choice === 'private') await readPrivate();
    else if (choice === 'settings') await settingsScreen();
    else if (choice === 'help') await helpScreen();
    else if (choice === 'title') await title();
  }

  return {
    get idle() { return walking && !busy; },
    begin: () => run(() => title()),
    inspect: id => run(() => inspect(id)),
    talk: id => run(() => talk(id)),
    /** Called on arriving in a room: something may be waiting to happen there. */
    arrive: () => { sync(); if (game.next()) run(); },
    notebook: () => run(notebook),
    map: () => run(map),
    menu: () => run(menu),
    hint: () => run(hintScreen),
    charge: () => run(nameKiller),
    endTurn: () => run(passLantern),
  };
}
