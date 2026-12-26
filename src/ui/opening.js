// The opening, played: the clock, the study door, the storm, the first lie and the note. Each step is saved as it begins, so a
// reload comes back to it, and each has a way to skip to the investigation. Then the rule card of the Black Ledger.
import { h, button, icon, wait, announce } from './dom.js';
import { ask, openPanel, focusFirst } from './panels.js';
import { createStage, playBeats } from './stage.js';
import { roomBackdrop, closeup } from './closeup.js';
import { clueCard } from './clue.js';
import { listenButton } from './listen.js';
import { preloadPortraits, expectGuest } from './portrait.js';
import { game } from '../case.js';
import { bus } from '../bus.js';
import { world } from '../world/index.js';
import { online } from '../net/online.js';
import { rooms } from '../world/rooms.js';
import { prologue } from '../data/story.js';
import { TEXT, NUMBERS, fill } from '../data/rules.js';
import { audio } from '../audio.js';
import { voice } from '../voice.js';

const SKIPPED = Symbol('skipped');
const NEAR_CLOCK = 110;       // room pixels
const DAWDLE_MS = 26000;      // the shot is fired by then, wherever they are
const HEAR_OUT_MS = 5000;     // how long the shot waits for the narrator once they are at the clock
const BEAT_MS = 1250, ON_BEAT_MS = 230, LEAST_GAP_MS = 130; // pushing at the door
const DOORWAY = { x: 757, y: 880, view: 'back' }, BY_DESK = { x: 757, y: 420, view: 'front' };
const PUSH = { good: .105, poor: .04, calm: .08, friend: .05 };

/** Plays what is left of the opening. Resolves true if it was played to the end, or false if somebody skipped. */
export async function opening(hud) {
  let leave;
  const left = new Promise((_, reject) => { leave = () => reject(SKIPPED); });
  left.catch(() => {});
  const still = promise => Promise.race([promise, left]); // every wait in here ends when the opening is skipped
  const tidy = [];
  const step = { hud, still, leave, skip: () => button('Skip to the investigation', leave, { class: 'button quiet skip' }), after: fn => tidy.push(fn) };
  const plays = { hall, door, storm, lie, note };
  try {
    for (;;) {
      await still(plays[prologue.acts[game.act]](step));
      tidy.splice(0).forEach(fn => fn());
      if (game.act === prologue.acts.length - 1) return true;
      game.openAct(game.act + 1);
    }
  } catch (error) {
    if (error !== SKIPPED) throw error;
    return false;
  } finally {
    tidy.splice(0).forEach(fn => fn());
    voice.stop();
    hud.opening(null);
  }
}

const quiet = async () => { while (voice.busy) await wait(120); };
/** Resolves when a line that has just been said has been heard, or could have been read. */
async function taken(text) {
  await (voice.on && voice.has(text) ? Promise.race([quiet(), wait(16000)]) : wait(1200 + text.length * 45));
  await wait(350);
}
/** Puts the detectives in a room as the opening has it, unless they are there already. */
async function into(roomId, script, at) {
  if (world.scene?.roomId === roomId && world.scene.script) world.play(script); else await world.start(roomId, game.active, { script, at });
}

// ------------------------------------------------------------------------------------------------- the clock

async function hall({ hud, still, leave, after }) {
  const { hall: words, shot } = prologue, clock = rooms.hall.clues.hall_clock;
  const how = matchMedia('(pointer: coarse)').matches ? words.touch : words.keys;
  hud.opening({ place: words.place, goal: words.goal, how, skip: leave });
  await into('hall', { things: { clock: { ...clock, name: words.thing } }, verb: 'Look at' }, { x: 760, y: 744, view: 'back' });
  await world.mendClock();
  world.look(clock.at, 2.4);
  hud.say(words.tell);
  const told = taken(words.tell);
  const reached = new Promise(done => {
    const looking = setInterval(() => { if (world.away(clock.stand) < NEAR_CLOCK) done(); }, 150);
    // Online, everybody hears the same shot.
    const friend = () => { if (game.ids.some(id => id !== game.active && game.actOf(id) >= 1 && game.actOf(id) < Infinity)) done(); };
    bus.on('inspect', done); bus.on('online:case', friend);
    after(() => { clearInterval(looking); bus.off('inspect', done); bus.off('online:case', friend); });
  });
  await still(Promise.race([reached.then(() => Promise.race([told, wait(HEAR_OUT_MS)])), wait(DAWDLE_MS)]));
  world.pause(); voice.stop();
  hud.opening({ place: shot.place, goal: '', skip: leave });
  hud.hush();
  await still(world.shot());
  hud.say(shot.tell);
  hud.opening({ place: shot.place, goal: shot.goal, skip: leave });
  await still(taken(shot.tell));
}

// ------------------------------------------------------------------------------------------------- the door

function door({ hud, still, leave, skip, after }) {
  const words = prologue.door, calm = game.settings.reducedMotion;
  hud.opening({ place: words.place, goal: '', skip: leave });
  world.pause();
  let force = 0, last = 0, asides = [...words.asides], given = false, spoken = Promise.resolve(), opened;
  const began = performance.now(), done = new Promise(resolve => { opened = resolve; });
  const line = h('p', { class: 'door-line', 'aria-live': 'polite' }, words.tell), time = h('p', { class: 'door-time' });
  const ring = h('span', { class: 'door-ring', 'aria-hidden': 'true', style: { '--beat': `${BEAT_MS}ms` } }, h('i'), h('i'));
  const leaf = h('div', { class: 'door-leaf' }, h('img', { src: 'art/door/leaf.webp', alt: '', draggable: 'false' }), cracks());
  const push = h('button', { type: 'button', class: 'door-push', 'data-focus': true, 'aria-label': 'Put your shoulder to the door' }, ring, h('span', { class: 'door-word', 'aria-hidden': 'true' }, 'Push'));
  const bar = h('div', { class: 'door-force', role: 'progressbar', 'aria-label': 'The lock is giving', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i'));
  const say = text => { line.textContent = text; voice.say(text, { pause: 200 }); spoken = taken(text); };

  function shove(amount, hard, mine = true) {
    if (given) return;
    force = Math.min(1, force + amount);
    const view = panel.el; view.style.setProperty('--force', force); bar.setAttribute('aria-valuenow', Math.round(force * 100));
    audio.play('shove', { hard });
    leaf.classList.remove('shoved', 'hard'); void leaf.offsetWidth; leaf.classList.add('shoved'); leaf.classList.toggle('hard', hard);
    if (mine) { push.classList.toggle('good', hard); push.classList.toggle('poor', !hard); }
    if (asides.length && force >= asides[0].at) say(asides.shift().text);
    if (force >= 1) give();
  }
  function own() {
    const now = performance.now();
    if (now - last < LEAST_GAP_MS) return;
    last = now;
    const off = (now - began) % BEAT_MS, hard = calm || Math.min(off, BEAT_MS - off) < ON_BEAT_MS;
    shove(calm ? PUSH.calm : hard ? PUSH.good : PUSH.poor, hard);
    online.push();
  }
  async function give() {
    given = true;
    audio.play('crash'); audio.storm(true); audio.play('thunder', { near: .9 });
    panel.el.classList.add('given');
    push.disabled = true;
    const entering = into('study', {}, DOORWAY), rest = asides.splice(0); // what has not been said yet still belongs to the story
    await spoken;
    for (const { text } of rest) { say(text); await spoken; }
    time.textContent = words.time; say(words.open);
    await Promise.all([spoken, entering]);
    opened();
  }
  // Every finger counts, so that all of them can push at once on one screen.
  push.addEventListener('pointerdown', e => { e.preventDefault(); own(); });
  push.addEventListener('click', e => { if (e.detail === 0) own(); }); // from the keyboard
  const friend = () => shove(PUSH.friend, false, false);
  bus.on('online:push', friend);

  const panel = openPanel({
    label: words.goal, kind: 'scene', className: 'door-act', dismissible: false,
    build: () => [
      h('div', { class: 'door-set', 'aria-hidden': 'true' }, h('div', { class: 'door-beyond' }, roomBackdrop('study')), leaf, h('img', { class: 'door-frame', src: 'art/door/frame.webp', alt: '', draggable: 'false' })),
      push, h('div', { class: 'door-words' }, h('p', { class: 'door-goal' }, game.ids.length > 1 ? words.together : words.goal, ' ', h('span', {}, words.how)), bar, time, line), skip(),
    ],
  });
  after(() => { bus.off('online:push', friend); audio.storm(false); panel.close(); });
  say(words.tell);
  return still(done);
}

/** Cracks that run out from the lock as the door gives. */
function cracks() {
  const paths = ['M326 400 l-9 -22 l7 -17 l-13 -38 l5 -21 l-10 -44 l6 -30', 'M326 442 l8 24 l-9 20 l12 46 l-6 25 l9 52', 'M322 410 l-26 -7 l-17 6 l-38 -11 l-22 5 l-41 -14', 'M322 436 l-24 14 l-10 21 l-31 17 l-12 28 l-29 15'];
  const holder = h('div', { class: 'door-cracks', 'aria-hidden': 'true' });
  holder.innerHTML = `<svg viewBox="0 0 368 772">${paths.map((d, i) => `<g style="--from:${.12 + i * .2}"><path d="${d}" pathLength="1"/><path d="${d}" pathLength="1"/></g>`).join('')}</svg>`;
  return holder;
}

// ------------------------------------------------------------------------------------------------- the storm

async function storm({ hud, still, leave, after }) {
  const words = prologue.storm, things = new Map(prologue.things.map(t => [t.id, t])), lost = new Set();
  const lying = () => Object.fromEntries([...things].filter(([id]) => !game.state.saved.has(id) && !lost.has(id)));
  const script = () => ({ things: lying(), verb: 'Save' });
  let past = 0, count = game.state.saved.size, finish;
  const over = new Promise(done => { finish = done; });
  const show = () => hud.opening({ place: words.place, goal: words.goal, skip: leave, left: game.settings.noHurry ? null : 1 - past / words.seconds, end: { label: 'Shut the window', run: finish } });

  show();
  await still(into('study', script(), DOORWAY));
  const shut = world.storm();
  after(shut);
  expectGuest(prologue.lie.guest);
  world.resume();
  hud.say(words.tell);
  let paused = false; // while the page is not looked at
  let then = performance.now();
  const clock = setInterval(() => {
    const now = performance.now(), gone = Math.min(.5, (now - then) / 1000); then = now;
    if (paused || document.hidden || game.settings.noHurry) return;
    past += gone; show();
    for (const [id, t] of things) if (t.lost && past > t.lasts && !game.state.saved.has(id) && !lost.has(id)) { lost.add(id); audio.play('gust'); hud.say(t.lost); again(); }
    if (past >= words.seconds) finish();
  }, 200);
  const again = () => { world.play(script()); if (!Object.keys(lying()).length) setTimeout(finish, 600); };
  const take = ({ id }) => {
    const thing = things.get(id);
    if (!thing || game.state.saved.has(id) || lost.has(id)) return;
    game.rescue(id); count = game.state.saved.size;
    audio.play('clue'); hud.say(thing.saved); again();
  };
  /** Online: a friend has got to something first. */
  const friend = () => { if (game.state.saved.size === count) return; count = game.state.saved.size; again(); };
  bus.on('inspect', take); bus.on('online:case', friend);
  after(() => { clearInterval(clock); paused = true; bus.off('inspect', take); bus.off('online:case', friend); });

  await still(over);
  clearInterval(clock); bus.off('inspect', take);
  await still(Promise.race([quiet(), wait(9000)])); // the last thing they saved
  world.play({});
  audio.play('door'); shut();
  hud.opening({ place: words.place, goal: '', skip: leave });
  const everything = game.state.saved.size === things.size;
  if (!game.state.saved.has(prologue.lie.proof)) {
    hud.say(words.wedged); await still(taken(words.wedged));
    game.rescue(prologue.lie.proof);
  }
  const last = everything ? words.all : words.over;
  hud.say(last); await still(taken(last));
}

// ------------------------------------------------------------------------------------------------- the first lie

async function lie({ hud, still, leave, skip, after }) {
  const words = prologue.lie, { guest } = words, proof = prologue.things.find(t => t.id === words.proof);
  if (!game.state.saved.has(proof.id)) game.rescue(proof.id);
  preloadPortraits(guest);
  hud.opening({ place: words.place, goal: '', skip: leave });
  await still(into('study', {}, BY_DESK));
  world.pause();
  const card = clueCard(game.clue(proof.clue), { isNew: true });
  await still(card);
  world.play({ guests: { [guest]: words.at } });
  hud.say(words.arrives);
  world.look([words.at.x, words.at.y], 6);
  await still(taken(words.arrives));
  world.closeUp(guest);

  const stage = createStage(), goal = h('p', { class: 'talk-asked' }), menu = h('div', { class: 'talk-menu', hidden: true });
  const panel = openPanel({ label: `Talking to ${game.nameOf(guest)}`, kind: 'scene', className: 'talk lie', dismissible: false, build: () => [h('p', { class: 'talk-role' }, game.guest(guest).role), stage.el, goal, menu, skip()] });
  after(() => { panel.close(); world.closeUp(null); });
  audio.duck(true); after(() => audio.duck(false));
  await still(playBeats(stage, words.says));

  const held = [...prologue.things.filter(t => game.state.saved.has(t.id)), ...words.others].sort((a, b) => a.name.localeCompare(b.name)), tried = new Set();
  for (;;) {
    const choice = await still(new Promise(pick => {
      goal.textContent = words.goal;
      menu.replaceChildren(h('ul', { class: 'evidence-grid' }, held.map(t => h('li', {}, h('button', { type: 'button', class: `evidence ${tried.has(t.id) ? 'tried' : ''}`, onclick: () => pick(t) },
        t.id === 'hole' ? h('div', { class: 'closeup hole', 'aria-hidden': 'true' }) : closeup(t.clue || t.id), h('span', {}, t.name))))));
      menu.hidden = false; focusFirst(menu);
      announce(words.goal);
    }));
    menu.hidden = true; goal.textContent = ''; audio.play('paper');
    if (choice.id === proof.id) break;
    tried.add(choice.id);
    await still(stage.say({ speaker: guest, expr: 'calm', text: choice.vera }));
    await still(stage.say({ expr: 'calm', text: words.not }, { hold: true }));
  }
  audio.play('sting_reveal');
  await still(playBeats(stage, words.caught));
  panel.close(); world.closeUp(null);
  world.play({}); // she goes
}

// ------------------------------------------------------------------------------------------------- the note

async function note({ hud, still, leave }) {
  const words = prologue.note, before = [words.tell, game.ids.length > 1 && words.each].filter(Boolean);
  hud.opening({ place: prologue.lie.place, goal: '', skip: leave });
  await still(into('study', {}, BY_DESK));
  world.pause(); audio.play('paper');
  voice.say([...before, words.text, words.after], { pause: 300 });
  await still(ask({
    label: words.title, className: 'pocket-note', dismissible: false,
    build: panel => [
      h('p', { class: 'eyebrow' }, words.eyebrow), h('p', {}, before.join(' ')),
      h('article', { class: 'letter' }, h('p', {}, words.text), h('p', { class: 'note-sign' }, words.sign)),
      h('p', {}, words.after),
      button(words.begin, () => panel.close(), { class: 'button primary', 'data-focus': true }),
    ],
  }));
}

export function ruleCard() {
  const rule = game.solo ? TEXT.ruleSolo : fill(TEXT.rule, { target: NUMBERS.freeMarksPerPlayer * game.ids.length });
  return ask({
    label: 'The Black Ledger', className: 'rule-card ledger-look', dismissible: false,
    build: panel => [
      icon('seal'), h('h2', {}, 'The Black Ledger'), h('p', {}, TEXT.ledgerOpens),
      h('p', {}, rule), h('p', {}, TEXT.harmRule), listenButton([TEXT.ledgerOpens, rule, TEXT.harmRule], { pause: 500 }),
      button('See the offer', () => panel.close(), { class: 'button primary', 'data-focus': true }),
    ],
  });
}
