// Decides what comes next. One thing happens at a time: while a screen is open the manor waits, and when it closes the
// director deals with whatever the case says is due before anyone walks on.
import { game } from '../case.js';
import { world } from '../world/index.js';
import { audio } from '../audio.js';
import { wait } from './dom.js';
import { openPanel, confirm } from './panels.js';
import { createStage, playBeats } from './stage.js';
import { titleScreen, helpScreen } from './title.js';
import { opening, ruleCard } from './opening.js';
import { lettersScreen, privately, privatePages, whosePages, shareWith, returnLantern } from './privacy.js';
import { voteScreens, handOver } from './ledger.js';
import { chargeOpening, chargeScreen, verdictScreen } from './charge.js';
import { endingScreens } from './ending.js';
import { clueCard, lockedCard } from './clue.js';
import { puzzleScreen } from './puzzles.js';
import { talkScreen } from './talk.js';
import { notebookScreen } from './notebook.js';
import { mapScreen } from './map.js';
import { menuScreen, hintScreen } from './menu.js';
import { settingsScreen } from './settings.js';
import { TEXT, fill } from '../data/rules.js';
import { voice } from '../voice.js';
import { online } from '../net/online.js';
import { chatScreen, waitForVotes } from './online.js';

const STAGE_LIMIT_MS = 12000;

/** Waits for something in the manor, but not for ever: the words must come even if the scene cannot play. */
const inTime = scene => Promise.race([Promise.resolve(scene).catch(() => {}), wait(STAGE_LIMIT_MS)]);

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
      if (walking) { sync(); hud.settled(); world.resume(); }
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
      if (step.kind === 'intro') await begin();
      else if (step.kind === 'ending') { await finale(); return; }
      else {
        await enterManor();
        await INTERRUPTIONS[step.kind](step);
      }
    }
    if (game.phase === 'play') await enterManor();
  }

  /** The opening is played in the manor itself. If it is skipped, the investigation begins at the front door. */
  async function begin() {
    hud.show(true);
    const played = await opening(hud);
    game.finishIntro();
    if (!played) return;
    game.enterRoom('study');
    world.play(null);
    walking = true;
    hud.say(game.roomInfo('study').first);
  }

  const INTERRUPTIONS = {
    letters: ({ seat }) => letters(seat),
    rules: async () => { await shareWith(game.active); await ruleCard(); game.finishRules(); },
    verdict: verdictScreen,
    vote: async ({ round }) => {
      await voteScreens(round);
      if (!game.solo && game.next()?.kind !== 'handover') await returnLantern();
    },
    event: ({ id, elsewhere }) => playEvent(id, elsewhere),
    handover: passLantern,
  };

  async function passLantern() {
    await handOver(fill(TEXT.handOver, { name: game.nameOf(game.active), next: game.nameOf(game.nextDetective) }));
    world.setDetective(game.active);
  }

  async function letters(id) {
    await privately(id, () => lettersScreen(id));
    game.readLetters(id);
    if (!game.solo && game.next()?.kind !== 'letters') await shareWith(game.active);
  }

  /** `elsewhere`: online, it happened to a friend in another room, so there are only the words. */
  async function playEvent(id, elsewhere = false) {
    const event = game.event(id), stage = createStage();
    const staged = elsewhere ? Promise.resolve() : world.stage(id).catch(() => {});
    // A scene that outlasts the words puts the controls back as it found them, switched off, so switch them on again.
    staged.then(() => { if (walking && !busy) world.resume(); });
    await inTime(staged);
    const panel = openPanel({ label: event.title, kind: 'scene', className: 'event', dismissible: false, build: () => stage.el });
    await playBeats(stage, event.beats);
    panel.close();
    game.finishEvent(id);
  }

  async function finale() {
    walking = false;
    hud.show(false);
    // After a reload they are still coming in while the title of the ending shows; the later pages hide the hall.
    const gathering = game.endingPage ? null : inTime(world.gather?.());
    const choice = await endingScreens();
    await gathering;
    if (game.online && choice === 'new') { online.again(); await title({ table: true }); } else await title({ newCase: choice === 'new' });
  }

  /** The title screen, and whatever is chosen there. `newCase` goes straight to choosing detectives. */
  async function title({ newCase = false, table = false } = {}) {
    walking = false;
    hud.show(false);
    if (online.active && !table) online.leave();
    await titleScreen({ newCase, table });
    await settle();
  }

  const inspect = async id => {
    const seen = game.inspect(id);
    if (!seen) return;
    sync();
    await world.closeUp(id);
    if (seen.kind === 'clue') await clueCard(seen.clue, seen);
    else if (seen.kind === 'locked') await lockedCard(seen);
    else {
      for (let due; (due = game.next())?.kind === 'letters';) await letters(due.seat); // the first lock sends them to their pockets
      await puzzleScreen(seen.puzzle, { letters: readPrivate });
    }
    world.closeUp(null);
  };

  const talk = async id => {
    world.closeUp(id);
    await talkScreen(id);
    world.closeUp(null);
  };

  const callLastVote = () => {
    const text = game.solo ? TEXT.lastVoteSolo : TEXT.lastVote;
    voice.say(text, { pause: 250 });
    return confirm({ title: TEXT.lastVoteHead, text, yes: TEXT.lastVoteYes, no: TEXT.lastVoteNo });
  };

  async function nameKiller() {
    if (!game.hasEnoughToCharge) return;
    if (!game.state.ferryCalled && !await callLastVote()) return;
    while (!game.openCharge()) {
      await settle();
      if (game.phase !== 'play') return;
      if (game.unsealed.length && !(game.online && await waitForVotes())) return;
    }
    hud.el.classList.add('aside'); // nobody is walking about now, and the room is not the one it names
    await inTime(world.gather?.());
    await chargeOpening();
    await chargeScreen();
    if (game.phase === 'over') { hud.el.classList.remove('aside'); return; } // they stay for the ending
    await settle();
    await inTime(world.disperse?.());
    hud.el.classList.remove('aside');
  }

  async function notebook() {
    const choice = await notebookScreen();
    if (choice?.do === 'charge') await nameKiller();
    else if (choice?.do === 'private') await readPrivate();
    else if (choice?.do === 'puzzle') await puzzleScreen(choice.puzzle, { letters: readPrivate });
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
    let choice;
    while (['private', 'settings', 'help', undefined].includes(choice)) {
      choice = await menuScreen() || 'resume';
      if (choice === 'private') await readPrivate();
      else if (choice === 'settings') await settingsScreen();
      else if (choice === 'help') await helpScreen();
    }
    if (choice === 'title') await title();
  }

  /** Online: something was done on another screen. */
  function remote() {
    if (busy || !walking || world.moving) return; // it is looked at when this is over, or on arriving
    sync();
    if (game.next()) run(); else hud.settled();
  }

  return {
    remote,
    chat: () => run(chatScreen),
    get idle() { return walking && !busy; },
    begin: () => run(() => title()),
    inspect: id => run(() => inspect(id)),
    talk: id => run(() => talk(id)),
    /** Called on arriving in a room: something may be waiting to happen there. */
    arrive: () => { sync(); if (game.next()) run(); else if (!busy) hud.settled(); },
    notebook: () => run(notebook),
    map: () => run(map),
    menu: () => run(menu),
    hint: () => run(hintScreen),
    charge: () => run(nameKiller),
    endTurn: () => run(passLantern),
  };
}
