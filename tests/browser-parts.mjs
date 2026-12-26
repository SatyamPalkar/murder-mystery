// The browser tests, in parts that do not depend on each other. Later stages start from a save made by playing the case
// in play.mjs, so each part stays short.
import assert from 'node:assert/strict';
import { SAVE_KEY } from '../src/case.js';
import { readFileSync } from 'node:fs';
import { newTable, investigate, meetEveryone, settle, charge, open, memory, CAST } from './play.mjs';
import * as story from '../src/data/story.js';
import { TEXT } from '../src/data/rules.js';
import { SIZES } from './browser-table.mjs';

const { prologue } = story, SKIP = 'Skip to the investigation';

/** A save made by really playing. `then(game)` can take it further. */
function saved(players, options = {}, then) {
  const { game, storage } = newTable(players);
  settle(game);
  if (!options.unread) { game.finishRules(); game.state.dealt = true; for (const id of game.ids) game.readLetters(id); } // these belong to the opening's own tests
  if (options.stopAt !== 0) investigate(game, options);
  if (options.room) { game.enterRoom(options.room); settle(game, options.vote); }
  then?.(game);
  return storage.data[SAVE_KEY];
}

/** Straight to the investigation. */
const skipOpening = async t => { await t.press(SKIP); await t.walking(); };
const start = (room, then) => ({ save: saved(1, { stopAt: 0, room }, then) });
/** In the opening: walks to one of the things in the room, as a tap on it does. */
const go = async (t, id) => { await t.walking(); await t.view.evaluate(i => __game.world.scene.goTowards({ kind: 'clue', id: i }, 0, 0), id); };
const save = async (t, id) => { await go(t, id); await t.view.waitForFunction(i => __game.game.state.saved.has(i), id, { timeout: 25000 }); };
const pushDoor = async t => { const door = t.view.locator('.door-push'); for (let i = 0; i < 80 && !await t.view.locator('.given').count(); i++) { await (t.size === 'desktop' ? door.click({ timeout: 1500 }) : door.tap({ timeout: 1500 })).catch(() => {}); await t.page.waitForTimeout(200); } };
/** Hears Vera out until something can be shown to her. */
const toEvidence = async t => { await t.view.locator('.lie').waitFor({ timeout: 40000 }); for (let i = 0; i < 40 && !await t.view.locator('.lie .evidence').first().isVisible(); i++) { await t.view.locator('.lie .stage-more').click({ timeout: 1500 }).catch(() => {}); await t.page.waitForTimeout(250); } };
const carryOn = async t => { await t.press('Continue'); await t.walking(); };
/** Pages opened from the menu go back to the menu. */
const backToTheManor = async t => { await t.press('Return to the manor'); await t.walking(); };
const closeCard = t => t.press('Close');
const top = t => t.view.evaluate(() => [...document.querySelectorAll('.layer:not(.leaving) > .panel')].at(-1)?.getAttribute('aria-label') || '');

/** Answers whatever the table is asked, sealing each ballot with `choice`, until the panel called `goal` is on top. */
async function carryOnTo(t, goal, choice) {
  for (let i = 0, label; i < 120 && (label = await top(t)) !== goal; i++) {
    const panel = t.view.locator('.layer:not(.leaving) > .panel').and(t.view.getByLabel(label, { exact: true }));
    const ballot = t.view.locator('.layer:not(.leaving) .ballot');
    if (await ballot.count()) await t.hold(ballot.getByRole('button', { name: choice }));
    else if (label) await panel.getByRole('button', { name: /^(I am|Go on|Close|Continue)/ }).first().click({ timeout: 5000 }).catch(() => {});
    await t.page.waitForTimeout(150);
  }
  assert.equal(await top(t), goal);
}
/** Goes back to the charge once the last vote is over. Everyone is called into the hall first, which takes a moment. */
const chargeAgain = async t => { await t.press(TEXT.chargeButton); await carryOnTo(t, TEXT.chargeButton); };
/** Presses the button and agrees to the vote. */
const callLastVote = async t => { await t.press(TEXT.chargeButton); await t.press(TEXT.lastVoteYes); };
const pick = async (t, answer, proof, next) => { await t.top.locator('.answers button', { hasText: answer }).click(); await t.top.locator('.proofs button', { hasText: proof }).click(); await t.press(next); };
/** Fills in all three parts. */
async function drawUp(t, who, why, how) {
  await pick(t, who, 'The valet’s book', 'Next'); await pick(t, why, 'An empty envelope', 'Next'); await pick(t, how, 'The gramophone', 'Read the charge');
}
const RIGHT = ['Felix Grey', 'relief money', 'was a record'], sign = t => t.hold(t.view.locator('.hold'));
/** Taps through the ending as far as the page called `goal`. */
async function readOnTo(t, goal) {
  for (let i = 0; i < 40 && await top(t) !== goal; i++) { await t.press('Continue'); await t.page.waitForTimeout(250); }
  assert.equal(await top(t), goal);
}
/** Nine clues in the book and everything else a charge needs, with every staged moment over. */
const ready = (players, room) => saved(players, { stopAt: 9 }, g => { meetEveryone(g); for (const e of g.story.events) g.finishEvent(e.id); settle(g); g.enterRoom(room); });

/** Starts a table on `t` and brings the others to it by its code. seats = [[player, detective, name]], the host first. */
async function sitDown(t, seats, size = () => 'desktop') {
  for (const [i, [p, detective, name]] of seats.entries()) {
    await p.open(size(i));
    await p.press('Play online with friends');
    await p.view.getByLabel('Your name').fill(name);
    if (!i) await p.press('Start a table');
    else { await p.view.getByLabel('Table code').fill(await t.view.evaluate(() => document.querySelector('.table-code .code').textContent)); await p.press('Join'); }
    await p.sees('Who was at dinner?');
    await p.press(new RegExp(`^${detective}`));
    await p.sees(`You, ${name}`);
  }
}
/** Clicks a button of the top panel if there is one. Several browsers at once are slow, so a click is given its time. */
async function clickOn(p, name) { const b = p.top.getByRole('button', { name }).first(); if (await b.count()) await b.click({ timeout: 6000 }).catch(() => {}); }
/** Closes and continues whatever comes up, until the detective has been free to walk for a moment. */
async function tapOn(p, choice = /./) {
  for (let calm = 0, i = 0; calm < 4; i++) {
    if (i > 160) throw new Error(`Stuck on ${await top(p)}`);
    const ballot = p.view.locator('.layer:not(.leaving) .ballot');
    calm = await p.view.evaluate(() => __game.world.scene.controls && !document.querySelector('.layer:not(.leaving)')) ? calm + 1 : 0;
    if (await ballot.count()) await p.hold(ballot.getByRole('button', { name: choice }).first());
    else if (!calm) await clickOn(p, /^(Continue|Close|Search on)/);
    await p.page.waitForTimeout(200);
  }
}
/** Closes whatever comes before a vote, such as an envelope from the vote before. */
async function toTheVote(p) {
  for (let i = 0; i < 100 && !await p.view.locator('.layer:not(.leaving) .ballot').count(); i++) { await clickOn(p, 'Close'); await p.page.waitForTimeout(150); }
  await p.view.locator('.ballot').waitFor();
}
/** What each browser keeps of an online case played as far as `then` takes it: the host's first. */
function savedOnline(players, then) {
  const ids = CAST.slice(0, players), game = open(memory()), names = ['Sam', 'Maya', 'Noor', 'Theo'], code = 'TABLE', token = i => `player-${i}-of-the-table`;
  game.newCase(ids.map((id, i) => ({ id, name: names[i] })), { online: true });
  const each = fn => { for (const id of ids) { game.seat = id; fn(id); } };
  const settled = () => each(() => settle(game));
  settled(); each(id => { game.finishRules(); game.state.dealt = true; game.readLetters(id); game.enterRoom('hall'); }); then?.(game, each, settled);
  each(id => { for (let e; (e = game.unreadEnvelope(id));) game.readEnvelope(e.round, id); });
  const people = ids.map((seat, i) => ({ key: i, name: names[i], seat, token: i ? token(i) : null }));
  const keep = k => ({ storage: { 'blackmere-online-v1': JSON.stringify({ v: 1, code, started: true, ...k }), 'blackmere-name': 'x' } });
  return ids.map((_, i) => keep(i ? { role: 'guest', token: token(i) } : { role: 'host', people, case: game.pack() }));
}
const goBack = p => p.press(/^Go back to online case/);

const all = (...jobs) => Promise.all(jobs);

export const parts = {
  'start-computer': { group: 'Starting a case on a computer', async play(t) {
    await t.open('desktop', { settings: {} });
    await t.check('The title screen offers a new case, help and settings', async () => {
      for (const b of ['New case', 'How to play', 'Settings']) await t.button(b).waitFor();
      assert.equal(await t.button('Continue').count(), 0);
    });
    await t.check('Help opens, and Escape closes it', async () => { await t.press('How to play'); await t.sees('Walk and look'); }).then(() => t.key('Escape'));
    await t.check('Settings can be changed and are still there after a reload', async () => {
      await t.press('Settings');
      await t.view.getByLabel('At once').check();
      await t.view.getByLabel('Sounds').fill('25');
      await t.reload();
      await t.press('Settings');
      assert.ok(await t.view.getByLabel('At once').isChecked());
      assert.equal(await t.view.getByLabel('Sounds').inputValue(), '25');
    });
    await t.key('Escape');
    await t.check('Two detectives can be chosen and given names', async () => {
      await t.press('New case');
      await t.press(/^Ash/); await t.press(/^Cole/);
      await t.view.getByLabel('Name for the detective Cole').fill('Marlowe');
      assert.equal(await t.button(/^Begin/).textContent(), 'Begin with 2 players');
    });
    await t.check('The case opens in the hall, and the opening can be skipped', async () => { await t.press(/^Begin/); await t.sees(prologue.hall.goal); });
    await t.check('The entrance hall appears and the detective walks with the arrow keys', async () => {
      await skipOpening(t);
      const where = () => t.view.evaluate(() => { const p = __game.world.scene.player; return [p.x, p.y]; });
      const before = await where();
      await t.page.keyboard.down('ArrowRight'); await t.page.waitForTimeout(700); await t.page.keyboard.up('ArrowRight');
      assert.ok((await where())[0] > before[0] + 30);
    });
    await t.check('Clicking the broken clock walks over and examines it', async () => { await t.examine('hall_clock'); await t.sees('The murdered clock'); });
    await t.check('Standing beside something, E examines it', async () => {
      await closeCard(t); await t.walking();
      await t.button(/Examine/).waitFor();
      await t.page.evaluate(() => document.activeElement.blur());
      await t.key('e'); await t.sees('The murdered clock');
    });
    await t.check('N opens the case book and the clue is written there', async () => { await closeCard(t); await t.walking(); await t.key('n'); await t.sees('One shot, fired inside the study at 9:17.'); });
    await t.check('M opens the map, and H a hint', async () => {
      await t.key('Escape'); await t.walking(); await t.key('m'); await t.sees('You are here');
      await t.key('Escape'); await t.walking(); await t.key('h'); await t.sees('A second pair of eyes');
      await t.press('A nudge'); await t.sees('Start with the dead man himself.');
    });
    await t.check('Tab never leaves an open window, and Escape opens the menu while walking', async () => {
      for (let i = 0; i < 6; i++) { await t.key('Tab'); assert.ok(await t.view.evaluate(() => Boolean(document.activeElement.closest('.panel')))); }
      await t.key('Escape'); await t.walking(); await t.key('Escape'); await t.sees('Return to the manor');
    });
    await t.check('Reloading the page brings back the same case, place and clues', async () => {
      await t.reload(); await carryOn(t);
      assert.deepEqual(await t.game(g => [g.room, [...g.found].join(), g.nameOf('third')]), ['hall', 'hall_clock', 'Marlowe']);
    });
  } },

  'start-phone': { group: 'Starting a case on a phone', async play(t) {
    await t.open('phone', { settings: {} });
    await t.check('The title fits a phone screen', async () => { await t.button('New case').waitFor(); assert.deepEqual(await t.layoutFaults(), []); });
    await t.check('One player can begin alone', async () => { await t.press('New case'); await t.press(/^Reed/); assert.equal(await t.button(/^Begin/).textContent(), 'Begin alone'); });
    await t.check('The hall fits a phone, with every button big enough to press', async () => {
      await t.press('Begin alone'); await skipOpening(t);
      assert.deepEqual(await t.layoutFaults(), []);
    });
    await t.check('Tapping a doorway walks to the study', async () => { await t.goThrough('study'); assert.equal(await t.game(g => g.room), 'study'); });
    await t.check('Tapping the dust sheet shows what lies beneath it', async () => { await t.examine('body'); await t.sees('Edmund Vale'); });
    await t.check('Only then can the scrap in his hand be taken', async () => { await closeCard(t); await t.examine('torn_silk'); await t.sees('Torn silk'); });
    await t.check('The third clue brings the rules of the Black Ledger, and then the first vote', async () => { await closeCard(t); await t.examine('open_window'); await closeCard(t); await t.sees(TEXT.ruleSolo); assert.deepEqual(await t.layoutFaults(), []); await t.press('See the offer'); await t.sees('The missing receipt'); });
    await t.check('Letting go early does not seal a vote', async () => {
      await t.hold(t.view.locator('.hold').first(), 250);
      assert.equal(await t.game(g => Object.keys(g.state.votes.receipt).length), 0);
      assert.equal(await top(t), 'The missing receipt');
    }, { shot: false });
    await t.check('Holding a choice seals it, and the collector sends an envelope', async () => { await t.hold(t.view.locator('.hold').first()); await t.sees('The collector has left you an envelope.', { exact: false }).catch(async () => { await t.press('Continue'); await t.sees(TEXT.envelope); }); });
  } },

  opening: { group: 'The opening', async play(t) {
    const kept = () => t.game(g => [...g.state.saved].join()), act = n => t.view.waitForFunction(i => __game.game.act === i, n, { timeout: 40000 });
    await t.open('phone', { settings: {} });
    await t.check('It begins in the hall, with one thing to do and the clock still whole', async () => {
      await t.press('New case'); await t.press(/^Reed/); await t.press('Begin alone'); await t.sees(prologue.hall.goal); await t.sees('Tap where you want to walk.');
      await t.view.waitForFunction(() => __game.world.scene.breakClock); assert.deepEqual(await t.layoutFaults(), []); assert.ok(!await t.button(/^Case book/).isVisible());
    });
    await t.check('Walking to the clock brings the shot, and the clock breaks', async () => { await go(t, 'clock'); await t.view.waitForFunction(() => __game.world.scene.roomId === 'hall' && !__game.world.scene.breakClock, null, { timeout: 25000 }); await t.sees(prologue.shot.goal); });
    await t.check('The study door gives way to pushing', async () => {
      await act(1); await t.sees(prologue.door.goal); assert.deepEqual(await t.layoutFaults(), []);
      const force = () => t.view.evaluate(() => +document.querySelector('.door-act').style.getPropertyValue('--force') || 0); await t.view.locator('.door-push').tap(); assert.ok(await force() > 0);
      await pushDoor(t); await t.sees(prologue.door.time);
    });
    await t.check('In the storm there is a minute to save things, and what is saved goes into the case book', async () => {
      await act(2); await t.sees(prologue.storm.goal); await t.walking(); assert.deepEqual(await t.layoutFaults(), []);
      for (const id of ['papers', 'diary']) await save(t, id);
      assert.equal(await kept(), 'papers,diary'); assert.deepEqual(await t.game(g => [...g.found]), ['torn_envelope']);
    });
    await t.check('What nobody saves is lost to the storm', async () => { await t.view.waitForFunction(() => !__game.world.scene.script.things.telegram, null, { timeout: 60000 }); assert.equal(await kept(), 'papers,diary'); });
    await t.check('Reloading in the middle comes back to the storm, with what was saved', async () => { await t.reload(); await t.press(/^Continue/); await t.sees(prologue.storm.goal); assert.equal(await kept(), 'papers,diary'); });
    await t.check('The window can be shut early, and the solicitor’s letter turns up all the same', async () => { await t.walking(); await t.press('Shut the window'); await t.view.locator('.clue-card').waitFor({ timeout: 40000 }); await t.sees(story.clues.find(c => c.id === 'deeds_letter').text.slice(0, 20)); assert.equal(await kept(), 'papers,diary,letter'); });
    await t.check('Vera says there was no trouble, and holding up the wrong thing costs nothing', async () => {
      await closeCard(t); await toEvidence(t); assert.deepEqual(await t.layoutFaults(), []); await t.press('Papers on the desk'); await t.sees(/Iris’s department/); await toEvidence(t); assert.equal(await t.view.locator('.evidence.tried').count(), 1);
    });
    await t.check('The letter catches her in the lie', async () => { await t.press('Book by the armchair'); await t.sees(/You read other people’s books/); });
    await t.check('There is a note from the collector in your own pocket', async () => { for (let i = 0; i < 40 && !await t.view.locator('.pocket-note').count(); i++) { await t.view.locator('.lie .stage-more').tap({ timeout: 1500 }).catch(() => {}); await t.page.waitForTimeout(300); } await t.sees('The Collector'); assert.deepEqual(await t.layoutFaults(), []); });
    await t.check('Then the investigation begins in the study, with everybody in their places', async () => {
      await t.press(prologue.note.begin); await t.walking(); assert.deepEqual(await t.game(g => [g.phase, g.room, g.guestRoom('vera')]), ['play', 'study', 'gallery']);
      assert.ok(await t.button(/^Case book/).isVisible()); await t.view.waitForFunction(() => !__game.world.scene.actors.has('vera')); await t.examine('body'); await t.sees('Edmund Vale');
    });
  } },

  'opening-table': { group: 'The opening', async play(t) {
    const begin = async (size, settings) => { await t.open(size); await t.view.evaluate(s => __game.game.setSettings(s), settings); await t.press('New case'); await t.press(/^Ash/); await t.press(/^Wren/); await t.press(/^Begin with 2/); await t.view.waitForFunction(() => __game.world.scene?.breakClock); };
    await begin('desktop', { textSpeed: 'instant', noHurry: true });
    await t.check('The shot is fired even if nobody walks to the clock', async () => { await t.view.waitForFunction(() => __game.game.act === 1, null, { timeout: 60000 }); await t.sees(prologue.door.together); });
    await t.check('The door can be broken down from the keyboard', async () => {
      for (let i = 0; i < 90 && !await t.view.locator('.given').count(); i++) { await t.key(i % 2 ? 'Enter' : ' '); await t.page.waitForTimeout(170); }
      await t.view.waitForFunction(() => __game.game.act === 2, null, { timeout: 45000 });
    });
    await t.check('With time limits switched off the storm waits', async () => { await t.walking(); assert.ok(!await t.view.locator('.hud-left').isVisible()); await t.page.waitForTimeout(3000); assert.ok(await t.button('Shut the window').isVisible()); });
    await t.check('Everything can be saved, and that ends the storm by itself', async () => { for (const id of ['sill', 'papers', 'diary', 'letter', 'telegram']) await save(t, id); await t.sees(prologue.storm.all); });
    await t.check('The note is for both of them', async () => {
      await t.view.locator('.clue-card').waitFor({ timeout: 40000 }); await closeCard(t); await toEvidence(t); await t.press('Book by the armchair');
      for (let i = 0; i < 40 && !await t.view.locator('.pocket-note').count(); i++) { await t.view.locator('.lie .stage-more').click({ timeout: 1500 }).catch(() => {}); await t.page.waitForTimeout(300); } await t.sees(/one in every coat/);
      await t.press(prologue.note.begin); await t.walking(); assert.equal(await t.game(g => g.actionsLeft), 3);
    });
    await t.check('The first look at the red box sends each of them to their own letters, behind a “pass the screen” page', async () => {
      await t.tap('clue', 'dispatch_box', ms => t.button('I am Ash').waitFor({ timeout: ms })); assert.equal(await t.view.getByText('What you saw at dinner').count(), 0, 'nothing private is on the page yet');
      await t.press('I am Ash'); await t.sees('What you saw at dinner'); await t.press('Fold them away'); await t.press('I am Wren'); await t.sees('A chandler’s invoice'); await t.press('Fold them away'); await t.press(TEXT.sharedButton); await t.sees('Try the lid'); await t.key('Escape'); await t.walking();
    });
    await t.check('The rules of the Black Ledger come just before the first offer, and everybody may look', async () => {
      await t.examine('body'); await closeCard(t); await t.examine('torn_silk'); await closeCard(t); await t.sees(TEXT.rule.slice(0, 60)); await t.press('See the offer'); await t.sees(TEXT.interrupt);
    });
    await t.check('With movement kept down, every step can still be played', async () => {
      await begin('sideways', { textSpeed: 'instant', reducedMotion: true }); await go(t, 'clock'); await t.view.waitForFunction(() => __game.game.act === 1, null, { timeout: 60000 }); assert.deepEqual(await t.layoutFaults(), []);
      await pushDoor(t); await t.view.waitForFunction(() => __game.game.act === 2, null, { timeout: 45000 }); await t.walking(); await save(t, 'papers');
    });
    await t.check('Skipping in the middle of the storm goes straight to the case, and keeps what was saved', async () => { await skipOpening(t); assert.deepEqual(await t.game(g => [g.phase, g.room, [...g.found].join()]), ['play', 'hall', 'torn_envelope']); assert.ok(!await t.view.evaluate(() => __game.world.scene.script)); });
  } },

  'online-opening': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend(), act = (p, n) => p.view.waitForFunction(i => __game.game.act >= i, n, { timeout: 60000 });
    await t.check('Two friends begin the opening together', async () => { await sitDown(t, [[t, 'Ash', 'Sam'], [b, 'Reed', 'Maya']]); await t.press(/^Begin with 2/); await all(...[t, b].map(p => p.view.waitForFunction(() => __game.world.scene?.breakClock, null, { timeout: 45000 }))); });
    await t.check('When one of them reaches the clock, both hear the shot', async () => { await go(t, 'clock'); await act(t, 1); await act(b, 1); });
    await t.check('A push from one helps the other', async () => { await all(t.sees(prologue.door.together), b.sees(prologue.door.together)); await t.view.locator('.door-push').click(); await b.view.waitForFunction(() => +document.querySelector('.door-act').style.getPropertyValue('--force') > 0); await all(pushDoor(t), pushDoor(b)); await all(act(t, 2), act(b, 2)); }, { on: b });
    await t.check('What one of them saves is saved for both', async () => { await all(t.walking(), b.walking()); await save(t, 'papers'); await b.view.waitForFunction(() => __game.game.state.saved.has('papers') && !__game.world.scene.script.things.papers); await save(b, 'diary'); await t.view.waitForFunction(() => __game.game.state.saved.has('diary')); }, { on: b });
    await t.check('One may skip ahead while the other plays on', async () => { await skipOpening(b); assert.equal(await t.game(g => g.phase), 'intro'); assert.equal(await b.game(g => g.phase), 'play'); assert.deepEqual(await b.game(g => [...g.found]), ['torn_envelope']); });
    await t.check('Each of them holds different private letters once the box is found', async () => {
      await skipOpening(t); await b.goThrough('study'); await b.tap('clue', 'dispatch_box', ms => b.view.locator('.letters').waitFor({ timeout: ms })); await t.view.locator('.letters').waitFor({ timeout: 20000 });
      const read = p => p.view.locator('.letter').first().textContent(); assert.notEqual(await read(t), await read(b)); await t.press('Fold them away'); await t.walking(); await b.press('Fold them away'); await b.sees('Try the lid');
    });
  } },

  'online-two': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend();
    await t.check('A friend joins by the code, and each chooses a detective', async () => { await sitDown(t, [[t, 'Ash', 'Sam'], [b, 'Reed', 'Maya']]); await t.sees('Everyone is ready.'); });
    await t.check('The case begins on both screens', async () => { await t.press(/^Begin with 2/); await all(skipOpening(t), skipOpening(b)); });
    await t.check('Each sees the other in the room, by name', async () => {
      for (const [p, id, name] of [[t, 'reed', 'Maya'], [b, 'ash', 'Sam']]) await p.view.waitForFunction(([i, n]) => __game.world.scene.actors.get(i)?.tag?.text === n && __game.world.scene.actors.get(i).alpha === 1, [id, name]);
    });
    await t.check('When one walks, the other sees it', async () => {
      const seen = () => t.view.evaluate(() => __game.world.scene.actors.get('reed').x), before = await seen();
      await b.page.keyboard.down('ArrowLeft'); await b.view.waitForFunction(x => __game.world.scene.player.x < x - 80, before); await b.page.keyboard.up('ArrowLeft'); await t.page.waitForTimeout(1500);
      const now = await seen(), real = await b.view.evaluate(() => __game.world.scene.player.x);
      assert.ok(now < before - 40, `${before} to ${now}`); assert.ok(Math.abs(now - real) < 12, `${now} for ${real}`);
    });
    await t.check('A clue one finds is in the other’s case book, with a note of who found it', async () => {
      await b.examine('hall_clock'); await closeCard(b);
      await t.sees('found “The murdered clock” in the entrance hall.');
      await t.key('n'); await t.sees(/found by Maya/);
    });
    await t.key('Escape');
    await t.check('They can be in different rooms at once, and each is told where the other is', async () => {
      await t.goThrough('study');
      await b.sees('Study'); assert.equal(await b.view.evaluate(() => __game.world.scene.roomId), 'hall');
      await b.view.waitForFunction(() => !__game.world.scene.actors.has('ash'));
    }, { on: b });
    await t.check('What one says is heard by the other', async () => {
      await b.press('Talk'); await b.view.getByLabel('Say something to the others').fill('Look at the clock <b>'); await b.key('Enter');
      await t.sees('Look at the clock <b>');
    });
    await b.key('Escape');
    await t.check('The first vote opens on both screens at once, in private', async () => {
      await t.examine('body'); await closeCard(t); await t.examine('torn_silk'); await closeCard(t);
      await all(t.press('See the offer'), b.press('See the offer')); await all(t.sees('The missing receipt'), b.sees('The missing receipt'));
    }, { on: b });
    await t.check('One can seal a vote and walk on while the other still chooses', async () => {
      await t.hold(t.view.locator('.ballot .hold').first()); await t.sees('Maya is still choosing. You need not wait.');
      await b.view.waitForFunction(() => __game.game.state.votes.receipt.ash);
      assert.equal(await b.game(g => g.state.votes.receipt.ash), 'sealed');
    });
    await t.check('Then the other seals theirs, and both walk on', async () => {
      await b.hold(b.view.locator('.ballot .hold').first());
await all(tapOn(t), tapOn(b));
    });
  } },

  'online-return': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend(), saves = savedOnline(2);
    await t.check('A host and a friend can both go back to their case later', async () => {
      await t.open('desktop', saves[0]); await goBack(t); await t.walking();
      await b.open('phone', saves[1]); await goBack(b); await b.walking();
      await t.sees('Entrance hall'); await b.view.waitForFunction(() => __game.world.scene.actors.has('ash'));
    }, { on: b });
    await t.check('The friend’s screen fits a phone', async () => { assert.deepEqual(await b.layoutFaults(), []); }, { shot: false });
    await t.check('A friend who reloads the page can come straight back', async () => {
      await b.examine('hall_clock'); await closeCard(b); await t.sees('found “The murdered clock” in the entrance hall.');
      await b.page.goto('about:blank'); await t.sees('has left the table.');
      await b.page.goto(b.url); await b.loaded(); await b.walking(); await t.sees('is back.');
      assert.ok(await b.game(g => g.found.has('hall_clock')));
    });
    await t.check('What a friend finds after coming back still counts', async () => {
      await b.goThrough('cloakroom'); await b.view.evaluate(() => __game.game.inspect('valet_book'));
      await t.view.waitForFunction(() => __game.game.roomOf('reed') === 'cloakroom');
    }, { on: b });
    await t.check('If the host reloads, the friend is told, and is reconnected by itself', async () => {
      await t.reload(); await b.view.locator('.trouble').waitFor({ state: 'visible' });
      await t.walking();
      await b.view.locator('.trouble').waitFor({ state: 'hidden', timeout: 40000 });
      assert.ok(await t.game(g => g.found.has('hall_clock')));
    }, { on: b });
    await t.check('A clue found while the line was down reaches the host', async () => {
      await t.page.goto('about:blank'); await b.view.locator('.trouble').waitFor({ state: 'visible' });
      await b.view.evaluate(() => { __game.game.enterRoom('study'); __game.game.inspect('body'); });
      await t.page.goto(t.url); await t.loaded(); await t.view.waitForFunction(() => __game.game.found.has('body'), null, { timeout: 40000 });
      assert.equal(await t.game(g => g.state.foundBy.body), 'reed');
    });
    await t.check('Somebody else can take the place of a player who has left', async () => {
      await b.open('desktop'); await b.press('Play online with friends'); await b.view.getByLabel('Your name').fill('Theo'); await b.view.getByLabel('Table code').fill('TABLE'); await b.press('Join');
      await b.sees('Take Maya’s place'); await b.press(/^Reed/); await b.walking();
      assert.ok(await b.game(g => g.found.has('hall_clock')));
    }, { on: b });
    await t.check('With a code nobody answers to, the page waits, says why, and can be stopped', async () => {
      await b.open('phone'); await b.press('Play online with friends'); await b.view.getByLabel('Your name').fill('Theo'); await b.view.getByLabel('Table code').fill('WRONG'); await b.press('Join');
      await b.sees(/away for a moment.*the code is WRONG/); assert.deepEqual(await b.layoutFaults(), []);
      await b.press('Stop waiting'); await b.view.locator('.notice').waitFor({ state: 'hidden' }); assert.ok(await b.button('Join').isEnabled());
    }, { on: b });
    await t.check('Leaving the table brings back the case kept on this device', async () => {
      await t.key('Escape'); await t.press('Leave the table'); await t.button(/^Go back to online case TABLE/).waitFor();
      assert.equal(await t.game(g => g.online), false);
    });
    t.expectMissing = true;
  } },

  'online-away': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend(), c = t.friend(), code = () => t.view.evaluate(() => document.querySelector('.table-code .code').textContent), seated = (p, text) => p.view.getByText(text).first().waitFor({ timeout: 40000 });
    let first = '';
    await t.check('If the phone reloads the host’s page before the case begins, the table is still there under the same code', async () => {
      await sitDown(t, [[t, 'Ash', 'Sam'], [b, 'Reed', 'Maya']], i => (i ? 'desktop' : 'phone')); first = await code();
      await t.reload(); await seated(t, 'You, Sam'); assert.equal(await code(), first);
    });
    await t.check('The friend comes back to it by itself, in the same chair', async () => { await seated(t, 'Everyone is ready.'); await seated(b, 'You, Maya'); });
    await t.check('A friend who comes while the host is away waits at the door, and is told why', async () => {
      await t.page.goto('about:blank');
      await c.open('phone', { path: `/#join-${first}` }); await c.view.getByLabel('Your name').fill('Noor'); await c.press('Join');
      await seated(c, /away for a moment/); assert.deepEqual(await c.layoutFaults(), []);
    }, { on: c });
    await t.check('Everyone is at the table again as soon as the host comes back', async () => {
      await t.page.goto(t.url); await t.loaded(); await seated(c, 'Who was at dinner?'); await c.press(/^Cole/); await seated(t, 'Noor'); await seated(b, 'You, Maya'); await seated(t, 'Everyone is ready.');
    });
    await t.check('The host’s own invitation opens their table in the new tab, and the old tab lets go of it', async () => {
      const old = t.page; t.page = t.view = await t.context.newPage(); await t.page.goto(`${t.url}/#join-${first}`); await t.loaded(); await seated(t, 'You, Sam'); assert.equal(await code(), first);
      await old.getByRole('button', { name: `Go back to table ${first}` }).waitFor({ timeout: 40000 }); await old.close();
      await seated(t, 'Everyone is ready.');
    });
    await t.check('A friend who is away keeps their chair, but holds nobody up', async () => {
      await c.page.goto('about:blank'); await seated(t, 'Noor is away'); await t.button('Begin with 2 players').waitFor();
    });
    await t.check('The case begins for those who are there', async () => { await t.press('Begin with 2 players'); await all(seated(t, prologue.hall.goal), seated(b, prologue.hall.goal)); });
    await t.check('A reload during the case brings the host straight back into it', async () => {
      await skipOpening(t); await t.reload(); await t.walking(); assert.ok(await t.game(g => g.online));
    });
    t.expectMissing = true;
  } },

  'online-end': { group: 'Playing online', online: true, async play(t) {
    const [b, c] = [t.friend(), t.friend()];
    const saves = savedOnline(3, (g, each, settled) => { g.seat = 'ash'; investigate(g); settled(); meetEveryone(g); for (const e of g.story.events) each(() => g.finishEvent(e.id)); settled(); each(() => g.enterRoom('hall')); });
    await t.check('Three players go back to a case that is nearly solved', async () => {
      await t.open('desktop', saves[0]); await goBack(t); await t.walking();
      await all(...[b, c].map(async (p, i) => { await p.open(i ? 'phone' : 'desktop', saves[i + 1]); await goBack(p); await p.walking(); }));
      await t.view.waitForFunction(() => __game.world.scene.friends.size === 2);
    });
    await t.check('Asking to name the killer opens the last vote for everyone', async () => {
      await b.press(TEXT.chargeButton); await b.press(TEXT.lastVoteYes);
      await all(...[t, b, c].map(toTheVote));
    }, { on: c });
    await t.check('Whoever asked waits until every vote is in', async () => {
      const seal = async p => p.hold(p.view.locator('.ballot .hold').first());
      await seal(b); await b.press('Continue');
      await b.sees('The book is still open'); await b.sees('is choosing');
      await seal(t); await t.press('Continue');
    }, { on: b });
    await t.check('If somebody leaves without voting, the others can go on without them', async () => {
      await c.context.close(); c.context = null;
      await b.press('Go on without them');
      await carryOnTo(b, TEXT.chargeButton);
      assert.equal(await t.game(g => g.state.votes.ferry.third), 'keep');
    }, { on: b });
    await t.check('A friend signs the charge, and the ending opens for everyone', async () => {
      await drawUp(b, ...RIGHT); await b.sees(/You sign for all of you/); await sign(b);
      await all(...[t, b].map(async p => { for (let i = 0; i < 80 && await p.game(g => g.phase) !== 'over'; i++) await p.page.waitForTimeout(200); await p.view.locator('.ending-scene').waitFor({ timeout: 25000 }).catch(async e => { throw new Error(`${p === t ? 'host' : 'friend'} on “${await top(p)}” ${JSON.stringify(await p.game(g => [g.phase, g.next()]))} ${JSON.stringify(await p.view.evaluate(() => [__game.world.moving, __game.world.scene.controls, __game.world.scene.busy]))} ${e.message.slice(0, 40)}`); }); }));
    });
    await t.check('Everyone reads the same votes at the end', async () => {
      const read = async p => { await readOnTo(p, 'The debts'); return p.view.locator('.debts').last().textContent(); };
      const [one, two] = await all(read(t), read(b)); assert.equal(one, two); assert.doesNotMatch(one, /undefined|NaN/);
    }, { on: b });
    await t.check('Both can go back to the same table for another case', async () => {
      for (const p of [t, b]) { for (let i = 0; i < 12 && !await p.button('Back to the table').isVisible().catch(() => false); i++) { await p.press('Continue'); await p.page.waitForTimeout(250); } await p.press('Back to the table'); await p.sees('Who was at dinner?'); }
      await t.press('Begin with 2 players'); await all(t.sees(prologue.hall.goal), b.sees(prologue.hall.goal));
    }, { on: b });
  } },

  'online-wrong': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend(), [host] = savedOnline(2, (g, each, settled) => { g.seat = 'ash'; investigate(g); settled(); meetEveryone(g); for (const e of g.story.events) each(() => g.finishEvent(e.id)); settled(); each(() => g.enterRoom('hall')); });
    await t.check('A friend opens the invitation link and finds the code already filled in', async () => {
      await b.open('phone', { path: '/#join-tabel' }); assert.equal(await b.view.getByLabel('Table code').inputValue(), 'TABEL'); assert.deepEqual(await b.layoutFaults(), []);
    }, { on: b });
    await t.check('The table fits a phone, with the code and the invitation', async () => {
      await b.open('phone'); await b.press('Play online with friends'); await b.view.getByLabel('Your name').fill('Maya'); await b.press('Start a table'); await b.sees('Copy the invitation'); assert.deepEqual(await b.layoutFaults(), []);
    }, { on: b });
    await t.check('Someone who joins late can take an empty chair in a case that has begun', async () => {
      await t.open('desktop', host); await goBack(t); await t.walking();
      await b.open('phone', { path: '/#join-TABLE' }); await b.view.getByLabel('Your name').fill('Maya'); await b.press('Join'); await b.sees('Take Maya’s place'); assert.deepEqual(await b.layoutFaults(), []);
      await b.press(/^Reed/); await b.walking();
    }, { on: b });
    await t.check('Talking and the case book fit a phone', async () => {
      await b.press('Talk'); await b.view.getByPlaceholder('Say something to the others').fill('I think it was Iris'); await b.press('Say'); await t.sees(/I think it was Iris/); assert.deepEqual(await b.layoutFaults(), []); await b.press('Close');
      await b.press('Case book'); await b.sees('found by Sam'); assert.deepEqual(await b.layoutFaults(), []); await b.press('Close');
    }, { on: b });
    await t.check('The host signs a wrong charge, and both read that it did not hold', async () => {
      await callLastVote(t); await all(toTheVote(t), toTheVote(b));
      await all(...[t, b].map(p => p.hold(p.view.locator('.ballot .hold').last()))); await b.press('Continue');
      await carryOnTo(t, TEXT.chargeButton); await drawUp(t, 'Iris Bell', RIGHT[1], RIGHT[2]); await sign(t);
      await all(...[t, b].map(p => p.sees('The charge does not hold'))); await b.sees('The charge was signed by Sam.'); assert.deepEqual(await b.layoutFaults(), []);
    }, { on: b });
    await t.check('Both can go on looking after it', async () => {
      await all(...[t, b].map(async p => { await p.press('Search on'); await p.walking(); })); assert.equal(await b.game(g => g.chargesLeft), 1);
    });
  } },

  'online-four': { group: 'Playing online', online: true, async play(t) {
    const friends = [t.friend(), t.friend(), t.friend()], table = [t, ...friends];
    await t.check('Four players sit down together', async () => {
      await sitDown(t, [[t, 'Ash', 'Sam'], [friends[0], 'Reed', 'Maya'], [friends[1], 'Cole', 'Noor'], [friends[2], 'Wren', 'Theo']], i => ['desktop', 'phone', 'tablet', 'sideways'][i]);
      await t.press(/^Begin with 4/);
    }, { on: friends[0] });
    await t.check('A fifth is turned away', async () => {
      const e = t.friend(); await e.open('phone', { storage: { 'blackmere-name': 'Extra' }, path: '/' }); await e.press('Play online with friends');
      await e.view.getByLabel('Table code').fill(await t.view.evaluate(() => JSON.parse(localStorage['blackmere-online-v1']).code)); await e.press('Join');
      await e.sees(/already begun|already has four/); await e.context.close(); e.context = null;
    }, { shot: false });
    await t.check('All four walk into the hall', async () => {
      for (const p of table) await skipOpening(p);
      await t.view.waitForFunction(() => __game.world.scene.friends.size === 3, null, { timeout: 25000 });
    });
    await t.check('Every screen is readable, with nothing too small to press', async () => { for (const p of table) assert.deepEqual(await p.layoutFaults(), [], p.size); }, { on: friends[0] });
    await t.check('The table still fits a phone held sideways', async () => {
      await friends[2].view.waitForFunction(() => { const { player: p, cameras } = __game.world.scene, v = cameras.main.worldView; return p.x > v.x && p.x < v.right && p.y > v.y + 150 && p.y < v.bottom; });
    }, { on: friends[2] });
  } },

  talking: { group: 'Questioning the guests', async play(t) {
    await t.open('desktop', { save: saved(1, { stopAt: 0, room: 'gallery' }, g => g.inspect('silver_case')) });
    await t.check('Clicking Vera starts a conversation with her portrait', async () => { await carryOn(t); await t.talkTo('vera'); await t.sees('Do come in. Everyone else has.'); assert.ok(await t.view.locator('.portrait img').count()); });
    await t.check('She blinks and her mouth moves while she talks', async () => {
      await t.game(g => g.setSettings({ textSpeed: 'slow' }));
      await t.press('When did you last speak to your husband?');
      const frames = new Set();
      for (let i = 0; i < 40 && frames.size < 2; i++) { frames.add(await t.view.evaluate(() => [...document.querySelectorAll('.portrait-mood:last-child img')].findIndex(x => x.style.visibility === 'visible'))); await t.page.waitForTimeout(110); }
      assert.ok(frames.size >= 2);
    });
    await t.check('Clicking finishes a line that is still being typed', async () => {
      const line = () => t.view.evaluate(() => ({ left: document.querySelector('.untyped')?.textContent.length || 0, text: document.querySelector('.stage-text .sr-only')?.textContent }));
      // The line from the check above may be typed already, and a click then rightly moves on. So wait for one with plenty left to type.
      if ((await line()).left < 25) { const old = (await line()).text; while ((await line()).text === old) { await t.view.locator('.stage-box').click(); await t.page.waitForTimeout(120); } }
      const before = await line(); assert.ok(before.left > 0);
      await t.view.locator('.stage-box').click();
      await t.view.waitForFunction(() => !document.querySelector('.untyped')?.textContent, null, { timeout: 1000 });
      assert.equal((await line()).text, before.text);
    });
    await t.check('Asking about the recital offers the cough to work out', async () => {
      await t.game(g => g.setSettings({ textSpeed: 'instant' }));
      while (!await t.button('What did you hear of the recital?').isVisible()) { await t.view.locator('.stage-box').click(); await t.page.waitForTimeout(120); }
      await t.press('What did you hear of the recital?');
      while (!await t.button('Work out the times').isVisible()) { await t.view.locator('.stage-box').click(); await t.page.waitForTimeout(120); }
    });
    await t.check('Evidence can be put in front of her, and she answers it', async () => { await t.press('Show evidence'); await t.press('The family silver'); await t.sees(/You dear, close-mouthed fool/); });
    await t.check('Everything she said is kept in the case book', async () => {
      await t.press('Leave'); await t.walking(); await t.key('n'); await t.view.getByRole('tab', { name: 'Vera' }).click();
      await t.sees(/He straightened my pearls|he straightened my pearls/); await t.sees('Shown: The family silver');
    });
    await t.check('The cough can also be worked out from the case book', async () => { await t.view.getByRole('tab', { name: 'Evidence' }).click(); await t.press(/A small sound/); await t.sees(/when would it come next/); });
    await t.check('Felix can be questioned in the music room', async () => {
      await t.open('desktop', { save: saved(1, { stopAt: 0, room: 'music' }) }); await carryOn(t); await t.talkTo('felix');
      await t.press('Where were you when the shot was fired?'); await t.sees(/He smiles with great ease/);
    });
    await t.check('While his gestures are described, his face stays solid and is hardly dimmed', async () => {
      await t.page.waitForTimeout(900); // any change of light is over
      const { gesture, solid, light } = await t.view.evaluate(() => {
        const chain = []; for (let e = document.querySelector('.portrait-mood:last-child img'); e.id !== 'ui'; e = e.parentElement) chain.push(getComputedStyle(e));
        const light = chain.map(c => Number(/brightness\(([\d.]+)\)/.exec(c.filter)?.[1] ?? 1)).reduce((a, b) => a * b);
        return { gesture: Boolean(document.querySelector('.stage-box.narration')), solid: chain.every(c => c.opacity === '1'), light };
      });
      assert.ok(gesture, 'a gesture should be on screen'); assert.ok(solid, 'see-through'); assert.ok(light >= 0.85 && light <= 1, `brightness ${light}`);
    });
    await t.check('The solicitor’s letter lies among the books in the study, and Vera can then be asked about it', async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'study' }) }); await carryOn(t); await t.examine('deeds_letter'); await t.sees('The solicitor’s letter');
      assert.ok(await t.game(g => g.questionsFor('vera').some(q => q.id === 'q_vera_deeds')));
    });
    await t.check('Iris can be questioned in the cloakroom, on a phone', async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'cloakroom' }) }); await carryOn(t); await t.talkTo('iris');
      await t.button('What did you see during the recital?').waitFor(); assert.deepEqual(await t.layoutFaults(), []);
    });
  } },

  living: { group: 'The living guests', async play(t) {
    const talking = { sound: .8, music: 0, voice: .9, textSpeed: 'normal' }, silent = { ...talking, voice: 0 };
    const alive = async () => {
      await t.view.locator('.portrait.alive .portrait-live').waitFor({ timeout: 60000 });
      await t.view.evaluate(async () => { (await import('/src/live/index.js')).look().stage.ratio = Math.min(1, 300 / innerHeight + .1); }); // drawn without a graphics card, a large face is slow
    };
    /** What the living guest is doing now: see `look` in src/live/index.js. */
    const now = () => t.view.evaluate(async () => {
      const { here, performer: p, stage } = (await import('/src/live/index.js')).look(); if (!p) return { here };
      const inf = p.a.mesh.morphTargetInfluences, lips = Object.entries(p.a.dict).filter(([k]) => k.startsWith('V_')).map(([k, i]) => [k, inf[i]]).sort((a, b) => b[1] - a[1])[0];
      return { here, mood: p.mood, talks: Boolean(p.line), lips: lips[1], shape: lips[0], head: p.a.bones[p.a.at.Head].quaternion.toArray(), drawn: stage.renderer.info.render.triangles, seen: stage.scene.children.filter(c => c.isGroup && c.visible).length };
    });
    const eased = () => t.view.evaluate(() => __game.world.scene.game.loop.hasFpsLimit);
    const talkTo = async id => { await t.talkTo(id); await alive(); };
    await t.open('desktop', { save: saved(1, { stopAt: 0, room: 'gallery' }), settings: talking, living: true });
    await t.check('Vera comes to life over her picture, in the middle of her greeting', async () => {
      await carryOn(t); await talkTo('vera'); const n = await now();
      assert.equal(n.here, 'vera'); assert.ok(n.drawn > 50000, `${n.drawn} triangles`); assert.equal(n.seen, 1); assert.ok(await eased(), 'the room behind her should be drawn less often');
    });
    await t.check('Her lips shape the words of the recording, and her head is never quite still', async () => {
      // Watched from inside the page: from here, a word would be over before the answer came back.
      await t.view.evaluate(async () => {
        const p = (await import('/src/live/index.js')).look().performer, saw = window.saw = { shapes: {}, heads: [] };
        window.watching = setInterval(() => {
          const inf = p.a.mesh.morphTargetInfluences; saw.heads.push(p.a.bones[p.a.at.Head].quaternion.toArray());
          if (p.line && __game.voice.speaking) for (const [k, i] of Object.entries(p.a.dict)) if (k.startsWith('V_') && inf[i] > .2) saw.shapes[k] = true;
        }, 60);
      });
      await t.press('When did you last speak to your husband?'); const shapes = () => t.view.evaluate(() => Object.keys(window.saw.shapes));
      for (let i = 0; i < 60 && (await shapes()).length < 4; i++) { if (await t.view.locator('.stage-box.narration:not(.typing)').count()) await t.view.evaluate(() => document.querySelector('.stage-more').click()); await t.page.waitForTimeout(300); } // what she does is told first
      const heads = await t.view.evaluate(() => { clearInterval(window.watching); return window.saw.heads; }), turn = Math.min(...heads.map(q => Math.abs(q.reduce((s, x, i) => s + x * heads[0][i], 0))));
      assert.ok((await shapes()).length >= 4, `different sounds should have different shapes: ${await shapes()}`); assert.ok(turn < .9999, 'her head should move');
    });
    await t.check('Her mouth rests once she has finished', async () => {
      await t.view.waitForFunction(() => !__game.voice.speaking, null, { timeout: 40000 }); await t.page.waitForTimeout(800); const n = await now(); assert.equal(n.talks, false); assert.ok(n.lips < .05, `${n.shape} ${n.lips}`);
    });
    await t.check('When the conversation is over she is gone, and the room moves as before', async () => {
      await t.view.locator('.talk > .close').click(); await t.walking(); await t.page.waitForTimeout(600); assert.equal((await now()).here, null); assert.equal(await eased(), false); assert.equal(await t.view.locator('.portrait-live').count(), 0);
    });
    await t.check('Iris is alone in her own picture, even while somebody else is being fetched', async () => { await t.view.evaluate(() => __game.bus.emit('talk', { id: 'iris' })); await alive(); await t.view.evaluate(async () => (await import('/src/live/index.js')).prepare('felix')); await t.page.waitForTimeout(6000); const n = await now(); assert.equal(n.here, 'iris'); assert.equal(n.seen, 1); assert.ok(n.drawn > 50000); });
    await t.check('With the voices off, Felix’s lips follow the words as they are typed, on a phone', async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'music' }), settings: { ...silent, textSpeed: 'slow' }, living: true }); await carryOn(t); await talkTo('felix');
      await t.button('Where were you when the shot was fired?').waitFor({ timeout: 40000 }); await t.press('Where were you when the shot was fired?'); let most = 0; for (let i = 0; i < 160 && most < .3; i++) { most = Math.max(most, (await now()).lips); if (await t.view.locator('.stage-box.narration').count()) await t.view.evaluate(() => document.querySelector('.stage-more').click()); await t.page.waitForTimeout(100); }
      assert.ok(most >= .3, `most ${most}`); assert.deepEqual(await t.layoutFaults(), []);
    });
    await t.check('A guest who is shaken by the evidence looks it', async () => {
      await t.open('desktop', { save: saved(1, { stopAt: 0, room: 'gallery' }, g => g.inspect('silver_case')), settings: { ...silent, textSpeed: 'instant' }, living: true }); await carryOn(t); await talkTo('vera');
      const calm = (await now()).mood; await t.press('Show evidence'); await t.press('The family silver'); await t.sees(/You dear, close-mouthed fool/); await t.page.waitForTimeout(400); assert.notEqual((await now()).mood, calm);
    });
    await t.check('A device that cannot keep up goes back to the pictures, and stays with them', async () => {
      await t.view.evaluate(async () => { window.BLACKMERE_LIVE_ALWAYS = false; const { stage } = (await import('/src/live/index.js')).look(); stage.ratio = 1; stage.taking = 1e4; });
      await t.view.waitForFunction(() => !document.querySelector('.portrait.alive, .portrait-live'), null, { timeout: 30000 }); assert.ok(await t.view.locator('.portrait img').count()); assert.equal(await eased(), false);
    });
    /** The pictures go on, and nothing was fetched for a living figure. */
    const pictures = async () => { await t.talkTo('vera'); await t.sees('Do come in. Everyone else has.'); await t.page.waitForTimeout(3000); assert.equal(await t.view.locator('.portrait-live').count(), 0); assert.ok(await t.view.locator('.portrait img').count()); };
    for (const [name, options] of [['Living faces can be turned off in the settings, and then nothing is fetched for them', { settings: { ...silent, living: false } }], ['Nor for a player who has asked for less movement', { settings: { ...silent, reducedMotion: true } }]]) await t.check(name, async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'gallery' }), living: true, ...options }); const fetched = []; t.page.on('request', r => { if (/\/live\/|\/three\//.test(r.url())) fetched.push(r.url()); }); await carryOn(t); await pictures(); assert.deepEqual(fetched, []);
    });
    await t.check('If a figure cannot be fetched, the pictures go on', async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'gallery' }), settings: silent, living: true }); t.expectMissing = true; await t.page.route('**/art/live/**', r => r.fulfill({ status: 404 })); await carryOn(t); await pictures();
    });
  } },

  'puzzles-1': { group: 'The four puzzles', async play(t) {
    await t.open('desktop', start('study')); await carryOn(t);
    await t.check('Clicking the red box shows three brass wheels', async () => { await t.examine('dispatch_box'); await t.sees('Three brass wheels', { exact: false }); });
    await t.check('Wrong numbers leave the box shut', async () => { await t.press('Try the lid'); await t.sees('The lid does not move.'); });
    await t.check('Flower 6, anchor 4 and bell 8 open it', async () => {
      await t.view.getByRole('spinbutton', { name: /flower/ }).focus(); await t.key('6');
      for (let i = 0; i < 4; i++) await t.press('Turn the anchor wheel up');
      for (let i = 0; i < 2; i++) await t.press('Turn the bell wheel down');
      await t.press('Try the lid'); await t.press('Look closer'); await t.sees('The relief accounts');
    });
    await t.open('desktop', start('music')); await carryOn(t);
    await t.check('The piano has nothing to show until Felix and Iris have both been asked about the recital', async () => {
      assert.equal(await t.game(g => g.canInspect('piano_keys')), false);
      await t.game(g => { g.ask('q_felix_where'); }); assert.equal(await t.game(g => g.canInspect('piano_keys')), false);
      await t.game(g => { g.ask('q_iris_saw'); }); assert.ok(await t.game(g => g.canInspect('piano_keys')));
    });
    await t.open('phone', start('music', g => ['q_felix_where', 'q_iris_saw'].forEach(q => g.ask(q)))); await carryOn(t);
    await t.check('The piano shows the pollen on its keys first', async () => { await t.examine('piano_keys'); await t.sees('Pollen on the keys'); });
    await t.check('After that the piano can be played', async () => { await closeCard(t); await t.examine('piano_drawer'); for (const k of ['C', 'D', 'E', 'F']) await t.press(`Play ${k}`); await t.sees('The notes hang in the air and nothing answers.'); });
    await t.check('The four marked notes open a hidden drawer', async () => { await t.page.waitForTimeout(900); for (const k of ['E', 'G', 'C', 'D']) await t.press(`Play ${k}`); await t.press('Look closer'); await t.sees('The letter in the piano'); });
  } },

  'puzzles-2': { group: 'The four puzzles', async play(t) {
    await t.open('desktop', start('gallery')); await carryOn(t);
    await t.check('The camera says what you need before it can be used', async () => { await t.examine('plate_camera'); await t.sees(/You need the minute it started/); });
    await t.open('phone', start('gallery', g => ['hall_clock', 'programme'].forEach(id => g.inspect(id)))); await carryOn(t);
    await t.check('Choosing plate 7 is wrong', async () => { await t.examine('plate_camera'); await t.press('Plate 7'); await t.press('It was this one'); await t.sees(/Count again/); });
    await t.check('Plate 8 is the moment of the shot', async () => { await t.press('Plate 8'); await t.press('It was this one'); await t.press('Look closer'); await t.sees('The plate for 9:17'); });
    await t.open('desktop', start('gallery', g => g.ask('q_vera_heard'))); await carryOn(t);
    await t.check('The cough cannot come at 9:18', async () => { await t.key('n'); await t.press(/A small sound/); await t.press('It would come now'); await t.sees(/Count the gap/); });
    await t.check('It comes again at 9:20', async () => { for (let i = 0; i < 2; i++) await t.press('One minute later'); await t.press('It would come now'); await t.press('Look closer'); await t.sees('The cough that kept time'); });
  } },

  voting: { group: 'Secret votes and turns', async play(t) {
    const due = () => saved(4, { stopAt: 0, room: 'study' }, g => ['hall_clock', 'invitation'].forEach(id => g.inspect(id)));
    await t.open('phone', { save: due() }); await carryOn(t);
    const votes = () => t.game(g => JSON.stringify(g.state.votes.receipt));
    await t.check('The third clue makes the Black Ledger fall open', async () => { await t.examine('body'); await closeCard(t); await t.sees(TEXT.interrupt); }, { shot: true });
    await t.check('Each vote starts with a black “pass the screen” page', async () => { await t.sees(/Pass the screen to Ash/); assert.equal(await t.view.locator('.ballot').count(), 0); });
    await t.check('The ballot tells you exactly what each choice does', async () => { await t.press('I am Ash'); await t.sees('Your debt falls by 2, whatever the others do. The case against the killer weakens.'); assert.deepEqual(await t.layoutFaults(), []); });
    await t.check('Leaving the page hides the ballot behind the pass screen again', async () => {
      await t.view.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
      await t.sees(/Pass the screen to Ash/); assert.equal(await t.view.locator('.ballot').count(), 0);
    });
    await t.check('Holding “Pocket it” seals the vote and moves straight on to the next player', async () => { await t.press('I am Ash'); await t.hold(t.button(/^Pocket it/)); await t.sees(/Your vote is sealed\. Pass the screen to Reed/); });
    await t.check('Reloading cannot take the vote back', async () => {
      const before = await votes();
      await t.reload(); await t.press('Continue'); await t.sees(/Pass the screen to Reed/);
      assert.equal(await votes(), before);
    });
    await t.check('Keyboard players can seal with Enter, twice', async () => {
      await t.press('I am Reed'); await t.view.locator('.hold').first().focus();
      await t.key('ArrowDown'); await t.key('Enter'); assert.equal(await t.game(g => Boolean(g.state.votes.receipt.reed)), false);
      await t.key('Enter'); await t.sees(/Pass the screen to Cole/);
    });
    await t.check('When all have voted, the screen says nothing about who did what', async () => {
      for (const name of ['Cole', 'Wren']) { await t.press(`I am ${name}`); await t.hold(t.view.locator('.hold').first()); }
      await t.sees(TEXT.allSealed);
      assert.ok(!/pocket|put it back|mark/i.test(await t.top.innerText()));
    });
    await t.check('The lantern then passes to the next player, who finds an envelope', async () => { await t.press('Continue'); await t.sees(/Ash has done enough for now/); await t.press('I am Reed'); await t.sees(TEXT.envelope); });
    await t.check('Private pages show only the reader’s own choices', async () => {
      await t.press('Close'); await t.walking(); await t.press(/^Menu/); await t.press('Private pages'); await t.press('Ash'); await t.press('I am Ash'); await t.press('Close');
      await t.sees('You: Pocket it'); assert.equal(await t.view.locator('.dealings li').count(), 1);
    });
    await t.check('Private notes can be written and are kept', async () => {
      await t.view.getByLabel('Your private notes').fill('We was awake, as said.');
      await t.press('Close the pages'); await t.sees('Pass the screen to Reed, who holds the lantern. Everyone may look.'); await t.press(TEXT.sharedButton); await backToTheManor(t);
      assert.equal(await t.game(g => g.privatePages('ash').note), 'We was awake, as said.');
    });
    await t.check('“Pass the lantern” ends a turn early', async () => { await t.press('Pass the lantern'); await t.press('I am Cole'); await t.press('Close'); await t.walking(); assert.equal(await t.game(g => g.active), 'third'); });
    await t.check('With “Tap twice” switched on, two taps seal a vote', async () => {
      await t.open('phone', { save: due(), settings: { textSpeed: 'instant', tapToSeal: true } }); await carryOn(t); await t.examine('body'); await closeCard(t);
      await t.press('I am Ash'); const first = t.view.locator('.hold').first(); await first.tap(); await t.sees('Press again to seal'); await first.tap(); await t.sees(/Your vote is sealed/);
    });
  } },

  gate: { group: 'Naming the killer', async play(t) {
    const nearly = () => saved(1, { stopAt: 9 }, g => {
      meetEveryone(g); for (const e of g.story.events) g.finishEvent(e.id);
      for (const q of g.guest('iris').questions) g.state.asked.delete(q.id);
      g.enterRoom(g.guestRoom('iris'));
    });
    await t.open('desktop', { save: saved(1, { stopAt: 5, room: 'hall' }) }); await carryOn(t);
    await t.check('Too early, you cannot name anyone, and the case book lists what is missing', async () => {
      assert.equal(await t.button(TEXT.chargeButton).count(), 0, 'no button in the manor yet');
      await t.key('n'); await t.sees(/Before you can name anyone, you must find 4 more clues/); assert.ok(await t.button(TEXT.chargeButton).isDisabled());
    });
    await t.open('phone', { save: nearly() }); await carryOn(t);
    await t.check('Nine clues are not enough while a guest has not been questioned', async () => {
      assert.ok(await t.game(g => g.found.size >= 9)); assert.equal(await t.button(TEXT.chargeButton).count(), 0);
      await t.press(/^Case book/); await t.sees('Before you can name anyone, you must question Iris Bell.'); await t.press('Close');
    });
    await t.check('Questioning the last guest turns the tide, and only then does the button appear', async () => {
      await t.talkTo('iris'); await t.press('What did you see during the recital?');
      for (let i = 0; i < 20 && !await t.button('Leave').isVisible(); i++) { await t.view.locator('.stage-box').click(); await t.page.waitForTimeout(120); }
      await t.press('Leave'); await t.walking(); await t.button(TEXT.chargeButton).waitFor();
      await t.view.locator('.caption', { hasText: TEXT.chargeReady }).waitFor({ timeout: 9000 }); assert.deepEqual(await t.layoutFaults(), []);
    });
    const called = () => t.game(g => [g.state.ferryCalled, Object.keys(g.state.votes.ferry).length]);
    await t.check('Before the last vote you are asked once, and “Not yet” changes nothing', async () => {
      await t.press(TEXT.chargeButton); await t.sees(TEXT.lastVoteHead);
      assert.equal(await t.view.evaluate(() => document.activeElement.textContent), TEXT.lastVoteNo, 'the safe answer has the focus');
      await t.press(TEXT.lastVoteNo); await t.walking(); assert.deepEqual(await called(), [false, 0]);
    });
    await t.check('Escape means “Not yet” too, and the case book asks the same question', async () => {
      await t.press(/^Case book/); await t.top.getByRole('button', { name: TEXT.chargeButton }).tap(); await t.sees(TEXT.lastVoteSolo);
      await t.key('Escape'); await t.walking(); assert.deepEqual(await called(), [false, 0]);
    });
    await t.check('“Call the vote” calls it', async () => { await callLastVote(t); await carryOnTo(t, 'The last ferry'); await t.sees('It will cross once more before the tide turns'); assert.deepEqual(await called(), [true, 0]); });
  } },

  doors: { group: 'Doors stay clear of the buttons', async play(t) {
    const doors = [['study', 'hall'], ['gallery', 'hall'], ['hall', 'cloakroom'], ['music', 'garden'], ['hall', 'gallery'], ['cloakroom', 'hall']];
    const sizes = { phone: 'a phone', tablet: 'a tablet', desktop: 'a computer' }, name = id => story.rooms.find(r => r.id === id).name.toLowerCase();
    for (const size of Object.keys(sizes)) for (const players of size === 'phone' ? [1, 4] : [4]) {
      const table = `${players === 1 ? 'one player' : 'four players'} on ${sizes[size]}`, blocked = [];
      await t.open(size, { save: ready(players, 'hall') }); await carryOn(t);
      await t.check(`With nine clues found, no other button and no name covers a door, for ${table}`, async () => {
        await t.button(TEXT.chargeButton).waitFor();
        for (const [room, to] of doors) {
          if (await t.game(g => g.room) !== room) { await t.view.evaluate(r => __game.world.goTo(r), room); await t.walking(); }
          const hit = await t.underDoor(to);
          if (hit !== 'the way through') blocked.push(`${room} to ${to}: ${hit}`);
        }
        assert.deepEqual(blocked, []);
      });
    }
    await t.open('phone', { save: ready(1, 'study') }); await carryOn(t);
    for (const [room, to] of doors.slice(0, 3)) await t.check(`On a phone with nine clues, tapping the door from the ${name(room)} to the ${name(to)} goes through it`, async () => {
      if (await t.game(g => g.room) !== room) { await t.view.evaluate(r => __game.world.goTo(r), room); await t.walking(); }
      await t.goThrough(to);
      assert.equal(await t.game(g => g.state.ferryCalled), false, 'no vote was started by accident');
    });
  } },

  charge: { group: 'Naming the killer', async play(t) {
    await t.open('desktop', { save: saved(2, { room: 'hall' }) }); await carryOn(t);
    await t.check('Everyone hears the question before the last vote is called', async () => { await t.press(TEXT.chargeButton); await t.sees(TEXT.lastVote); await t.press(TEXT.lastVoteYes); await t.sees(TEXT.interrupt); });
    await t.check('After the vote all the guests and detectives stand together in the hall', async () => {
      await carryOnTo(t, 'Everyone is called to the hall', /^Wait together/);
      await t.sees('You ask them all into the hall.');
      assert.deepEqual(await t.view.evaluate(() => [__game.world.scene.roomId, [...__game.world.scene.actors.keys()].sort().join()]), ['hall', 'ash,felix,iris,reed,vera']);
    });
    await t.check('Then the charge asks who, why and how, each with a proof', async () => {
      await t.press('Continue'); await t.sees('Who shot Edmund Vale?');
      assert.equal(await t.view.locator('.proofs button').count(), story.clues.length);
    });
    await t.check('Choosing a proof shows the case book’s note about it', async () => {
      const book = story.clues.find(c => c.id === 'cloakroom_book');
      await t.top.locator('.proofs button', { hasText: book.title }).click();
      assert.equal(await t.view.locator('.proof-note').innerText().then(x => x.includes(book.shortNote)), true);
    });
    await t.check('A proof can be used only once', async () => { await pick(t, 'Vera Vale', 'The valet’s book', 'Next'); await pick(t, 'relief money', 'An empty envelope', 'Next'); await t.sees('Proves “Who”'); });
    await t.check('Someone has to sign, by holding the button', async () => { await pick(t, 'was a record', 'The gramophone', 'Read the charge'); assert.equal(await t.view.locator('.hold').count(), 0); await t.press('Reed'); await t.sees(/Hold to sign as Reed/); });
    await t.check('A wrong charge says in words how well it holds, but not which part', async () => { await sign(t); await t.sees(TEXT.verdictMost); assert.ok(!/\d/.test(await t.top.innerText())); });
    await t.check('Reloading shows the result again and does not give the charge back', async () => { await t.reload(); await t.press('Continue'); await t.sees(TEXT.verdictMost); assert.equal(await t.game(g => g.chargesLeft), 1); });
    await t.check('After a wrong charge you can search on, and are not asked to vote again', async () => {
      await t.press('Search on'); await t.walking(); await chargeAgain(t); await t.sees('You have one charge left.');
      await t.key('Escape'); await t.walking();
    });
    await t.check('The right charge ends the case with a confession', async () => {
      await chargeAgain(t); await drawUp(t, ...RIGHT); await t.press('Ash'); await sign(t); await t.sees('The last nocturne');
    });
    await t.check('The ending is played out by the guests, standing in the hall', async () => {
      await t.press('Continue'); await t.sees(/It was me, you know/);
      assert.ok(await t.view.evaluate(() => ['vera', 'felix', 'iris'].every(id => __game.world.scene.actors.has(id))));
    });
  } },

  'three-players': { group: 'Whole tables, from the last vote to the ending', async play(t) {
    await t.open('tablet', { save: ready(3, 'hall') }); await carryOn(t);
    await t.check('Three players call the last vote, and each seals one in private', async () => {
      await callLastVote(t); await carryOnTo(t, 'Everyone is called to the hall', /^Wait together/);
      assert.equal(await t.game(g => Object.keys(g.state.votes.ferry).length), 3);
    });
    // Nine clues do not include every proof, so any will do for a charge that is wrong anyway.
    const guess = async (who, why, how, name) => {
      for (const [answer, at, next] of [[who, 0, 'Next'], [why, 1, 'Next'], [how, 2, 'Read the charge']]) { await t.top.locator('.answers button', { hasText: answer }).click(); await t.top.locator('.proofs button').nth(at).click(); await t.press(next); }
      await t.press(name); await sign(t);
    };
    const [fame, partner] = [story.accusation.why.choices.find(c => c.id === 'fame').text, story.accusation.how.choices.find(c => c.id === 'partner').text];
    await t.check('They accuse Vera, and hear that hardly any of it holds', async () => { await t.press('Continue'); await guess('Vera Vale', fame, partner, 'Cole'); await t.sees(TEXT.verdictLittle); });
    await t.check('They accuse Iris with their last charge, and see the ending for the wrong person', async () => {
      await t.press('Search on'); await t.walking(); await chargeAgain(t);
      await t.sees(TEXT.chargeSame); // the old charge is still on the page, and cannot be made twice
      await t.press('Who'); await t.top.locator('.answers button', { hasText: 'Iris Bell' }).click(); await t.press('Next'); await t.press('Reed'); await sign(t);
      await t.sees(story.endings.wrong_iris.title); assert.equal(await t.game(g => g.ending().result.ending), 'escape');
    });
    await t.check('The debts of all three are read out, and they do not walk free together', async () => { await readOnTo(t, 'The debts'); assert.equal(await t.view.locator('.fate-row').count(), 3); assert.equal(await t.view.locator('.fate-row.together').count(), 0); });
    await t.check('Their case runs to its last page', async () => { await readOnTo(t, 'What happened'); await t.button('New case').waitFor(); });
  } },

  'four-players': { group: 'Whole tables, from the last vote to the ending', async play(t) {
    await t.open('tablet', { save: saved(4, { room: 'hall' }) }); await carryOn(t);
    await t.check('Four players call the last vote, and each seals one in private', async () => {
      await callLastVote(t); await carryOnTo(t, 'Everyone is called to the hall', /^Wait together/);
      assert.equal(await t.game(g => Object.keys(g.state.votes.ferry).length), 4);
    });
    await t.check('The right charge brings a confession', async () => { await t.press('Continue'); await drawUp(t, ...RIGHT); await t.press('Wren'); await sign(t); await t.sees(story.endings.confession.title); });
    await t.check('All four kept faith, so all four walk free', async () => { await readOnTo(t, 'The debts'); await t.view.waitForFunction(() => document.querySelectorAll('.fate-row.together.told').length === 4, null, { timeout: 15000 }); assert.deepEqual(await t.layoutFaults(), []); });
    await t.check('Their case runs to its last page', async () => { await readOnTo(t, 'What happened'); await t.button('New case').waitFor(); });
  } },

  escape: { group: 'Endings and the reveal', async play(t) {
    const failed = { answers: { who: 'vera', why: 'fame', how: 'partner' } };
    await t.open('phone', { save: saved(1, { room: 'hall' }, g => { charge(g, failed); settle(g); }) }); await carryOn(t);
    const last = async (...answers) => { await chargeAgain(t); await drawUp(t, ...answers); await t.sees(TEXT.chargeSignerSolo); await sign(t); };
    const [fame, partner] = [story.accusation.why.choices.find(c => c.id === 'fame').text, story.accusation.how.choices.find(c => c.id === 'partner').text];
    await t.check('On a phone, a last weak charge against the right person lets him escape', async () => { await last('Felix Grey', fame, partner); await t.sees(story.endings.escape.title); });
    await t.check('Nobody walks free from an escape by keeping faith alone, and the page says why', async () => { await readOnTo(t, 'What it cost'); await t.sees(/Felix was gone before the tide turned/); });
    await t.open('desktop', { save: saved(1, { room: 'hall' }, g => { charge(g, { answers: { who: 'iris', why: 'fame', how: 'partner' } }); settle(g); }) }); await carryOn(t);
    await t.check('A last charge against Vera leads to her ending', async () => { await last('Vera Vale', fame, partner); await t.sees(story.endings.wrong_vera.title); });
  } },

  endings: { group: 'Endings and the reveal', async play(t) {
    const over = (n, vote, ...charges) => saved(n, { vote, room: 'hall' }, g => { for (const c of charges) { charge(g, { ...c, vote }); if (g.phase !== 'over') settle(g, vote); } });
    const vote = (r, id) => (id === 'ash' ? 'deal' : 'keep');
    const throughScene = async () => { for (let i = 0; i < 12 && await t.view.locator('.ending-scene:visible').count(); i++) { await t.press('Continue'); await t.page.waitForTimeout(300); } };
    await t.open('phone', { save: over(3, vote, {}) });
    await t.check('A finished case reopens at its ending', async () => { await t.press('Continue'); await t.view.locator('.ending-title').waitFor(); });
    await t.check('Then every vote is turned over, one player at a time', async () => { await throughScene(); await t.sees('The missing receipt'); await t.sees('Pocket it'); await t.sees(/Ash pocketed the receipt/); assert.deepEqual(await t.layoutFaults(), []); });
    await t.check('Reloading in the middle of the reveal comes back to the same page', async () => {
      const next = async () => { await t.press('Continue'); await t.page.waitForTimeout(200); };
      while (await top(t) === 'The missing receipt') await next();
      await t.reload(); await t.press('Continue'); await t.sees('The false confession');
    });
    await t.check('The debts are added up and it is clear who walks free', async () => { for (let i = 0; i < 9 && await top(t) !== 'The debts'; i++) { await t.press('Continue'); await t.page.waitForTimeout(250); } await t.sees(/walks? free\./); await t.view.waitForFunction(() => [...document.querySelectorAll('.tell')].every(x => x.classList.contains('told')), null, { timeout: 9000 }); });
    await t.check('The last page tells what really happened', async () => { for (let i = 0; i < 4 && await top(t) !== 'What happened'; i++) { await t.press('Continue'); await t.page.waitForTimeout(250); } await t.sees(/Felix has Iris sign a blank voucher/); });
    await t.check('A new case can be started straight away', async () => { await t.press('New case'); await t.sees('Who was at dinner?'); });
    const wrong = { answers: { who: 'vera', why: 'fame', how: 'partner' } };
    for (const [name, title, save, size] of [
      ['Two wrong charges against Vera lead to her ending', 'The widow', over(1, undefined, wrong, { answers: { ...wrong.answers, why: 'old_love' } }), 'desktop'],
      ['Two wrong charges ending with Iris lead to her ending', 'The signature', over(1, undefined, wrong, { answers: { ...wrong.answers, who: 'iris' } }), 'desktop'],
      ['A weak charge against the right person lets him escape', 'The morning tide', over(1, undefined, { answers: { ...wrong.answers, who: 'felix' } }, { answers: { ...wrong.answers, who: 'felix', why: 'old_love' } }), 'phone'],
      ['A case weakened by deals brings an arrest but no confession', 'A cold morning', over(2, () => 'deal', {}), 'desktop'],
    ]) await t.check(name, async () => { await t.open(size, { save }); await t.press('Continue'); await t.sees(title); await t.press('Continue'); await t.press('Continue'); });
  } },

  'moments-1': { group: 'Staged moments in the house', play: t => moments(t, [
      ['A storm puts the candles out', 'ev_lights', 'hall', /Every candle in the house lies down/],
      ['The music stops when you lift the needle, and Vera comes down', 'ev_silence', 'music', /You wait beside the horn/],
  ]) },

  'moments-2': { group: 'Staged moments in the house', play: t => moments(t, [
      ['Iris is found standing at the study fire', 'ev_carbon', 'study', /standing at the study grate/],
      ['Felix stands at the terrace door', 'ev_terrace', 'garden', /Felix is standing at the terrace door/],
  ]) },

  'moments-slow': { group: 'Staged moments in the house', async play(t) {
    await t.check('On a slow machine, where a moment outlasts its words, the detective can still walk afterwards', async () => {
      await t.open('desktop', { save: missing('ev_lights', 'hall') });
      await t.view.evaluate(() => {
        const { world } = __game, stage = world.stage;
        world.scene.time.timeScale = 0.35;
        world.stage = id => stage(id).then(() => { window.momentOver = true; });
      });
      await t.press('Continue');
      await t.view.locator('.event').waitFor({ timeout: 30000 });
      assert.ok(!await t.view.evaluate(() => window.momentOver), 'the words should come first');
      await throughWords(t);
      await t.view.waitForFunction(() => window.momentOver, null, { timeout: 90000 });
      await t.walking();
    });
  } },

  screens: { group: 'Every screen on every size of device', async play(t) {
    const kinds = { small: 'a small phone', phone: 'a phone', tablet: 'a tablet', sideways: 'a phone on its side', desktop: 'a computer' };
    const save = saved(4, { room: 'hall' });
    for (const size of Object.keys(kinds)) {
      await t.open(size, { save }); await carryOn(t);
      await t.view.evaluate(() => __game.world.scene.game.loop.sleep()); // the picture behind does not matter here
      const faults = {}, look = async name => { await t.page.waitForTimeout(350); const f = await t.layoutFaults(); if (f.length) faults[name] = f; };
      await t.check(`On ${kinds[size]} (${SIZES[size].width} by ${SIZES[size].height}) nothing is cut off, too small to read or too small to press`, async () => {
        await look('walking');
        for (const [open, name] of [[/^Hint/, 'hint'], [/^Map/, 'map'], [/^Case book/, 'case book'], [/^Menu/, 'menu']]) { await t.press(open); await look(name); if (name !== 'menu') { await t.press('Close'); await t.page.waitForTimeout(300); } }
        await t.press('Settings'); await look('settings'); await t.press('Close');
        await t.press('How to play'); await look('help'); await t.press('Close'); await t.press('Return to the manor'); await t.page.waitForTimeout(300);
        await t.press(/^Case book/); await t.view.getByRole('tab', { name: 'Felix' }).click(); await look('statements');
        assert.equal(JSON.stringify(faults), '{}');
      });
    }
  } },

  safety: { group: 'Saves, blocked storage and other conditions', async play(t) {
    await t.check('A damaged save is explained instead of breaking the game', async () => { await t.open('desktop', { storage: { [SAVE_KEY]: '{"v":1,"case":{"ids":7' } }); await t.sees(/could not be read/); assert.equal(await t.button('Continue').count(), 0); });
    await t.check('A new case can be started after a damaged save', async () => { await t.press('New case'); await t.press(/^Reed/); await t.press('Begin alone'); await skipOpening(t); });
    await t.check('A case from the original game is left exactly as it was', async () => {
      await t.open('desktop', { storage: { 'blackmere32-v1': 'my old case' } }); await t.press('New case'); await t.press(/^Reed/); await t.press('Begin alone'); await skipOpening(t);
      assert.equal(await t.view.evaluate(() => localStorage.getItem('blackmere32-v1')), 'my old case');
    }, { shot: false });
    await t.check('A case saved by the earlier version opens where it was, and says what is still needed', async () => {
      await t.open('phone', { save: readFileSync(new URL('old-save.json', import.meta.url), 'utf8') }); await carryOn(t);
      assert.equal(await t.game(g => g.found.size), 9);
      await t.press(/^Case book/); await t.sees(/Before you can name anyone, you must see 1 more room, and question/); await t.press('Close'); await t.walking();
    });
    await t.open('desktop', { save: saved(1, { stopAt: 3 }) });
    await t.check('Starting again over a case in progress asks first', async () => { await t.press('New case'); await t.sees('Start again? The case in progress will be lost.'); await t.press('Keep my case'); await t.button('Continue').waitFor(); });
    await t.check('If the browser refuses to save, the game says so and still plays', async () => { await t.open('desktop', { blockStorage: true }); await t.sees(/keep the page open/); await t.press('New case'); await t.press(/^Ash/); await t.press('Begin alone'); await skipOpening(t); });
  } },

  moving: { group: 'How people move', async play(t) {
    // The clock is worked by hand here, sixty steps to a second, so that a slow test machine sees the same walk as a fast one.
    const take = () => t.view.evaluate(() => {
      const s = __game.world.scene; s.lens.skipGlance(); s.game.loop.stop(); let now = s.time.now;
      window.tick = (n, until) => { const seen = []; for (let i = 0; i < n; i++) { now += 1000 / 60; s.game.step(now, 1000 / 60); const p = s.player; if (!p) break;
        seen.push({ gait: p.gait, view: p.view, frame: p.body.frame.name, phase: p.phase, step: p.stepped, x: p.x, y: p.y, cam: s.lens.x, all: s.party.map(id => { const a = s.actors.get(id); return [a.x, a.y]; }) }); if (until?.(s, i)) break; } return seen; };
      window.walk = (dx, dy, n) => { s.goTowards(null, s.player.x + dx, s.player.y + dy); return tick(n); };
      window.keys = (x, y) => { s.input2.direction = () => [x, y]; };
      tick(200);
    });
    await t.open('phone', start('study')); await carryOn(t); await take();
    await t.check('A walk begins on the first frame, and ends with the feet together on the place that was tapped', async () => {
      const seen = await t.view.evaluate(() => { const { x, y } = __game.world.scene.player, path = [walk(-300, 0, 240), walk(170, 20, 160)]; return { x, y, path }; });
      for (const walk of seen.path) {
        assert.equal(walk[0].gait, 'walk'); assert.equal(walk.at(-1).gait, 'stand');
        const settle = walk.findIndex(f => f.gait === 'settle'); assert.ok(settle > 0 && walk.slice(settle, settle + 9).every(f => f.gait === 'settle')); // the weight comes to rest
        const last = Number(walk[settle - 1].frame.split('-').pop()) % 8; assert.ok([7, 0].includes(last), `the feet were at ${walk[settle - 1].frame}`);
      }
      const end = seen.path[0].at(-1); assert.ok(Math.hypot(end.x - (seen.x - 300), end.y - seen.y) < 12, `${end.x} ${end.y}`);
    });
    await t.check('Each footstep is heard as a foot lands', async () => {
      const seen = await t.view.evaluate(() => walk(-280, 0, 220)), steps = seen.filter(f => f.step && f.gait === 'walk');
      assert.ok(steps.length >= 3); for (const f of steps) assert.ok(Math.abs(f.phase % .5 - .25) < .06, `phase ${f.phase}`);
    });
    await t.check('A person turning round passes through the views between, by way of their face', async () => {
      const views = await t.view.evaluate(() => { keys(-1, 0); tick(60); keys(1, 0); const seen = tick(30).map(f => f.view); keys(0, 0); tick(60); return seen.filter((v, i) => v !== seen[i - 1]); });
      assert.deepEqual(views.at(-1), 'right'); assert.ok(['front-left', 'front', 'front-right'].every(v => views.includes(v)), views.join());
    });
    await t.check('Once the detective has stopped, the view stops too, and stays there', async () => {
      const seen = await t.view.evaluate(() => { keys(-1, 0); tick(70); keys(0, 0); return tick(180); });
      assert.ok(Math.abs(seen[50].cam - seen[179].cam) < 3, `${seen[50].cam} ${seen[179].cam}`);
    });
    await t.open('desktop', { save: saved(4, { room: 'hall' }) }); await carryOn(t); await take();
    await t.check('Four detectives walk as a loose group: nobody jumps, and nobody stands inside another', async () => {
      let before = null;
      for (const [x, y] of [[300, 330], [1200, 330], [300, 650]]) {
        const seen = await t.view.evaluate(([x, y]) => { const { player: p } = __game.world.scene; return walk(x - p.x, y - p.y, 420); }, [x, y]);
        for (const f of seen) { before?.forEach((b, i) => assert.ok(Math.hypot(f.all[i][0] - b[0], f.all[i][1] - b[1]) < 12, `number ${i + 1} jumped`)); before = f.all; }
        before.forEach((a, i) => before.slice(i + 1).forEach(b => assert.ok(Math.abs(a[0] - b[0]) > 45 || Math.abs(a[1] - b[1]) > 30, `${a} and ${b}`)));
      }
    });
    await t.check('The detective turns to a thing, and only then does the panel open', async () => {
      const seen = await t.view.evaluate(() => { const s = __game.world.scene, { at, stand } = s.room.clues.hall_clock; s.goTowards({ kind: 'clue', id: 'hall_clock' }, ...at); const seen = tick(700, () => !s.controls), { player: p } = s; return { n: seen.length, last: seen.slice(-40).map(f => f.gait), near: Math.hypot(p.x - stand[0], p.y - stand[1]), view: p.view }; });
      assert.ok(seen.n < 700, 'it never opened'); assert.ok(seen.near < 12); assert.ok(seen.view.startsWith('back'), seen.view);
      const rest = seen.last.length - seen.last.lastIndexOf('finish'); assert.ok(rest <= 30, `it waited ${rest} frames`);
    });
  } },

  small: { group: 'Small things', async play(t) {
    const at = () => t.view.evaluate(() => { const p = __game.world.scene.player; return [Math.round(p.x), Math.round(p.y)]; });
    const standAt = id => t.view.evaluate(id => { const s = __game.world.scene, [x, y] = s.room.clues[id].stand; s.player.halt(); s.player.x = x; s.player.y = y; }, id);
    const still = async () => { for (let last = '', now; (now = String(await at())) !== last; last = now) await t.page.waitForTimeout(500); return at(); };
    await t.open('desktop', start('study')); await carryOn(t);
    await t.check('After a panel is opened and closed with the mouse, the keys walk and pick things up straight away', async () => {
      await t.view.getByRole('button', { name: /^Case book/ }).click(); await t.sees('Evidence'); await closeCard(t); await t.walking();
      const [x] = await at(); await t.page.keyboard.down('ArrowLeft'); await t.page.waitForTimeout(700); await t.page.keyboard.up('ArrowLeft');
      const [now] = await still(); assert.ok(now < x - 20, `${x} to ${now}`);
      await standAt('torn_envelope'); await t.sees('Papers on the desk'); await t.page.keyboard.press('e'); await t.sees('An empty envelope'); await closeCard(t); await t.walking();
    });
    await t.check('The dials of the red box stay where they were left, and the letters can be read beside them', async () => {
      const dials = () => t.top.locator('[role=spinbutton], .dial').evaluateAll(all => all.map(d => d.getAttribute('aria-valuetext') || d.textContent).join('|'));
      const openBox = async () => { await t.view.evaluate(() => { __game.world.scene.interact({ kind: 'clue', id: 'dispatch_box' }); }); await t.sees('Try the lid'); };
      await openBox(); const first = await dials(); await t.top.getByRole('button', { name: /next|up|forward/i }).first().click(); const turned = await dials(); assert.notEqual(turned, first);
      await t.press(/^Read (my|private) letters/); await t.sees(/Private pages|private/i); await closeCard(t);
      await t.page.keyboard.press('Escape'); await t.walking(); await openBox(); assert.equal(await dials(), turned); await t.page.keyboard.press('Escape'); await t.walking();
    });
    await t.check('Going on with a case puts the detective back where they stood', async () => {
      await standAt('deeds_letter'); await t.page.waitForTimeout(1500); const before = await still(); await t.reload(); await carryOn(t); const after = await at();
      assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 30, `${before} became ${after}`);
    });
    await t.check('Showing a clue to a guest says in plain words what was shown', async () => {
      await t.open('desktop', start('music', g => { g.enterRoom('study'); settle(g); g.inspect('body'); settle(g); g.enterRoom('music'); settle(g); })); await carryOn(t);
      await t.view.evaluate(() => { __game.world.scene.interact({ kind: 'guest', id: 'felix' }); }); await t.press('Show evidence'); await t.press(/Edmund Vale/); await t.sees('You tell them how Edmund died.');
    });
    await t.open('phone', start('study')); await carryOn(t);
    await t.check('On a phone, the tap that closes a panel does not also send the detective walking', async () => {
      await still(); const before = await at(); await t.view.getByRole('button', { name: /^Map/ }).tap(); await t.sees('You are here'); await t.page.waitForTimeout(500);
      await t.page.touchscreen.tap(195, 12); await t.walking(); await t.page.waitForTimeout(900); const after = await at();
      assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 3, `${before} became ${after}`);
    });
  } },

  view: { group: 'How much of the room you see', async play(t) {
    const seen = () => t.view.evaluate(() => { const { lens: { view: v }, player: p } = __game.world.scene; return { width: v.w / 1512, zoom: 1 / v.unit, tall: (p.box[3] - p.box[1]) / v.unit }; });
    const settled = async () => { for (let last = 0, now; (now = (await seen()).zoom) && Math.abs(now - last) > .001; last = now) await t.page.waitForTimeout(400); return seen(); };
    for (const [size, name, width, tall] of [['desktop', 'a computer shows the whole width', .99, 150], ['tablet', 'a tablet shows nearly the whole width', .85, 120], ['phone', 'a phone shows two fifths of the width', .4, 110], ['sideways', 'a phone on its side shows most of the width', .85, 110]]) {
      await t.check(`To begin with, ${name}, and people are easy to see`, async () => {
        await t.open(size, start('hall')); await carryOn(t); const v = await settled();
        assert.ok(v.width >= width && v.tall >= tall, JSON.stringify(v));
      });
    }
    await t.check('Two fingers bring the view nearer and take it further away, without walking off', async () => {
      await t.open('phone', start('hall')); await carryOn(t); const before = await settled(), cdp = await t.context.newCDPSession(t.page);
      const spot = await t.view.evaluate(() => { const { x, y } = __game.world.scene.player; return [x, y]; });
      const pinch = async (from, to) => {
        const points = d => [{ x: 195 - d, y: 420, id: 1 }, { x: 195 + d, y: 420, id: 2 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) });
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from + (to - from) * i / 8) }); await t.page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      await pinch(50, 95); const near = await settled(); assert.ok(near.zoom > before.zoom * 1.5, `${before.zoom} ${near.zoom}`);
      await pinch(150, 30); const far = await settled(); assert.ok(far.zoom < before.zoom, `${before.zoom} ${far.zoom}`);
      const now = await t.view.evaluate(() => { const { x, y } = __game.world.scene.player; return [x, y]; }); assert.ok(Math.hypot(now[0] - spot[0], now[1] - spot[1]) < 40, `${spot} ${now}`);
    });
    await t.check('With the view as far away as it goes, a clue can still be tapped on a phone', async () => { await t.examine('hall_clock'); await closeCard(t); });
    await t.check('The wheel and the + and − keys do the same on a computer', async () => {
      await t.open('desktop', start('hall')); await carryOn(t); const a = (await settled()).zoom;
      await t.page.mouse.move(700, 500); await t.page.mouse.wheel(0, -300); const b = (await settled()).zoom; assert.ok(b > a * 1.1);
      await t.key('+'); const c = (await settled()).zoom; assert.ok(c > b * 1.05); await t.key('-'); await t.key('-'); assert.ok((await settled()).zoom < c);
    });
    await t.check('The zoom is remembered after a reload', async () => {
      const a = (await settled()).zoom; await t.page.waitForTimeout(600); await t.reload(); await carryOn(t); assert.ok(Math.abs((await settled()).zoom - a) < .01);
    });
    await t.check('The slider in the settings moves it too, and fits a phone', async () => {
      await t.open('phone', start('hall')); await carryOn(t); const a = (await settled()).zoom;
      await t.press('Menu'); await t.press('Settings'); await t.view.getByLabel(/^Zoom/).fill('100'); assert.deepEqual(await t.layoutFaults(), []); await t.press('Close'); await backToTheManor(t);
      assert.ok((await settled()).zoom > a * 1.5);
    });
  } },

  narrator: { group: 'The narrator and the voices', async play(t) {
    const said = () => t.view.evaluate(() => __game.voice.said), speaking = () => t.view.waitForFunction(() => __game.voice.speaking, null, { timeout: 15000 });
    const quiet = () => t.view.waitForFunction(() => !__game.voice.speaking, null, { timeout: 2000 }), hushed = () => t.view.evaluate(() => __game.audio.state.hushed);
    const reads = async text => { await t.view.waitForFunction(x => __game.voice.said.some(l => l.endsWith(x)), text, { timeout: 15000 }); await speaking(); };
    const room = id => story.rooms.find(r => r.id === id), clue = id => story.clues.find(c => c.id === id), guest = id => story.guests.find(g => g.id === id);
    await t.check('A detective is introduced aloud when chosen, and the narrator speaks over the opening', async () => {
      await t.open('desktop'); await t.press('New case'); await t.press(/^Ash/); await reads(story.detectives[0].background); await t.press('Begin alone');
      await reads(prologue.hall.tell); assert.equal((await said()).length, 1); assert.ok(await hushed(), 'the music gives way');
    });
    await t.check('The first room is described to you', async () => { await skipOpening(t); await reads(room('hall').first); });
    await t.check('Your private letters are read to you when the red box is found', async () => {
      const { save } = { save: saved(1, { stopAt: 0, room: 'study', unread: true }) }; await t.open('desktop', { save }); await carryOn(t); await t.tap('clue', 'dispatch_box', ms => t.view.locator('.letters').waitFor({ timeout: ms }));
      await reads(story.detectives[0].stake); assert.equal((await said())[0], `narrator: ${TEXT.lettersFound}`); assert.equal(await t.view.locator('.letter').count(), 4);
      await t.press('Fold them away'); await t.sees('Try the lid'); await t.key('Escape'); await t.goThrough('hall');
    });
    await t.check('A clue is read out in full, and can be stopped and heard again', async () => {
      await t.examine('hall_clock'); await reads(clue('hall_clock').text); await t.press('Stop reading'); await quiet(); assert.ok(!await hushed()); await t.press('Listen again'); await speaking();
    });
    await t.check('Closing the card stops the reading', async () => { await closeCard(t); await quiet(); });
    await t.check('A guest is introduced, then answers in a voice of their own, and the lips follow it', async () => {
      const { save } = start('gallery'); await t.open('desktop', { save }); await carryOn(t); await t.talkTo('vera'); await reads(guest('vera').greeting.calm);
      assert.deepEqual(await said(), [`narrator: ${guest('vera').role}`, `vera: ${guest('vera').greeting.calm}`]);
      const q = guest('vera').questions.find(x => !x.requires?.length && !x.once); await t.press(q.text); await reads(q.answer[0].text);
      await t.view.waitForFunction(() => getComputedStyle(document.querySelectorAll('.portrait-mood:last-child img')[1]).visibility === 'visible', null, { timeout: 9000, polling: 30 });
    });
    await t.check('Leaving the conversation ends it', async () => { while (await t.button('Leave').isHidden().catch(() => true)) { await t.press('Continue'); await t.page.waitForTimeout(150); } await t.press('Leave'); await quiet(); });
    await t.check('Coming back to a room, the narrator has something new to say each time', async () => {
      const heard = []; for (let i = 0; i < 3; i++) { await t.goThrough('hall'); await t.goThrough('gallery'); heard.push((await said())[0]); }
      const { later, again } = room('gallery'); assert.deepEqual(heard.sort(), [later, ...again].map(l => `narrator: ${l}`).sort());
    });
    await t.check('The voices can be turned off in the settings', async () => {
      await t.press('Menu'); await t.press('Settings'); await t.view.getByLabel(/^Narrator/).fill('0'); await t.press('Close'); await backToTheManor(t); await t.goThrough('hall'); await t.examine('hall_clock');
      assert.ok(!await t.view.evaluate(() => __game.voice.on || __game.voice.speaking)); assert.equal(await t.view.getByRole('button', { name: /Listen|Stop reading/ }).count(), 0);
    });
    await t.check('On a shared screen, private letters are not read out loud', async () => {
      await t.open('phone', { save: saved(2, { stopAt: 0, room: 'study', unread: true }) }); await carryOn(t); await t.tap('clue', 'dispatch_box', ms => t.button(/^I am /).waitFor({ timeout: ms })); await t.press(/^I am /); await t.sees(/private letter/); await t.page.waitForTimeout(900);
      assert.ok(!await t.view.evaluate(() => __game.voice.speaking)); assert.equal(await t.view.getByRole('button', { name: /Listen|Stop reading/ }).count(), 0);
    });
    await t.check('The reading button fits the clue card and the letters on a phone', async () => {
      const { save } = start('hall'); await t.open('phone', { save }); await carryOn(t); await t.examine('hall_clock'); await t.button(/Stop reading|Listen again/).waitFor(); assert.deepEqual(await t.layoutFaults(), []); await closeCard(t);
      await t.press('Menu'); await t.press('Private pages'); await t.button('Read it to me').waitFor(); assert.deepEqual(await t.layoutFaults(), []);
    });
    await t.check('If a recording cannot be fetched, the words still come and the game goes on', async () => {
      const { save } = start('hall'); await t.open('desktop', { save }); await t.page.route('**/art/voice/**', r => r.fulfill({ status: 404 })); t.expectMissing = true; await carryOn(t); await t.examine('hall_clock'); await t.sees(clue('hall_clock').text); await t.button('Listen again').waitFor(); await closeCard(t); await t.walking();
    });
  } },

  bugs: { group: 'The bugs reported in December', async play(t) {
    const silent = { sound: .8, music: .6, voice: 0, textSpeed: 'instant' }, inBook = () => t.view.locator('.said').textContent();
    await t.check('Guests mutter to themselves as you walk past', async () => {
      const { save } = start('gallery'); await t.open('desktop', { save }); await carryOn(t);
      for (let i = 0; i < 12 && !await t.view.evaluate(() => __game.world.scene.murmur); i++) { await t.view.evaluate(n => { const s = __game.world.scene, v = s.actors.get('vera'); s.goTowards(null, v.x + (n % 2 ? -170 : 170), v.y + 60); }, i); await t.page.waitForTimeout(1500); }
      const words = await t.view.evaluate(() => __game.world.scene.murmur?.text.text.replace(/\s+/g, ' ')); assert.ok(story.barks.vera.early.some(l => words?.includes(l)), String(words));
      assert.deepEqual(await t.view.evaluate(() => __game.voice.said[0].split(':')[0]), 'vera');
    });
    await t.check('A guest who changes their story has the new answer in the case book, and it can be heard again', async () => {
      const { save } = start('music', g => { g.state.found.add('gramophone'); for (const q of ['q_vera_cough', 'q_felix_where', 'q_felix_cough']) g.state.asked.add(q); g.ask('q_felix_record'); g.enterRoom('music'); });
      await t.open('phone', { save }); await carryOn(t); await t.press('Case book'); await t.top.getByRole('tab', { name: 'Felix' }).tap();
      assert.match(await inBook(), /I did, at ten past nine, as he told me to/); assert.doesNotMatch(await inBook(), /I stopped playing when you broke the door/);
      await t.press('Hear it again'); await t.view.waitForFunction(() => __game.voice.speaking); assert.deepEqual(await t.layoutFaults(), []);
    });
    await t.check('The narrator’s words never lie across the name of a door', async () => {
      const { save } = start('hall'); await t.open('desktop', { save, settings: silent }); await carryOn(t);
      await t.view.evaluate(() => { const s = __game.world.scene; window.across = 0; s.events.on('postupdate', () => { const el = document.querySelector('.caption'), c = el.getBoundingClientRect(), v = s.lens.view; for (const g of s.signs) if (g.area && c.width && g.text.alpha > .3 && getComputedStyle(el).opacity > .3 && (g.area[0] - v.x) / v.unit < c.right && (g.area[2] - v.x) / v.unit > c.left && (g.area[1] - v.y) / v.unit < c.bottom - 6 && (g.area[3] - v.y) / v.unit > c.top + 6) window.across++; }); });
      for (const room of ['gallery', 'hall', 'gallery']) { await t.goThrough(room); await t.page.waitForTimeout(3000); }
      assert.ok(await t.view.evaluate(() => window.across) < 6);
    });
    await t.check('On a phone, the last page keeps its words clear of the buttons', async () => {
      await t.open('phone', { save: saved(1, {}, g => { charge(g); g.turnEndingPage(20); }) }); await t.press('Continue'); await t.view.locator('.ending-truth').waitFor();
      const hidden = await t.view.evaluate(() => { const row = document.querySelector('.ending-truth .ending-sheet > .row'); return getComputedStyle(row).position === 'sticky' && /rgb\(7, 10, 20\) 22px/.test(getComputedStyle(row).backgroundImage); }); assert.ok(hidden);
    });
    await t.check('An iPhone with its silent switch on is asked to play the sound all the same', async () => {
      await t.context.addInitScript(() => { Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); }); await t.reload(); await t.page.touchscreen.tap(20, 400);
      assert.equal(await t.view.evaluate(() => navigator.audioSession.type), 'playback');
    }, { shot: false });
    await t.check('An invitation sent in a message has a picture and a title', async () => {
      const found = await t.view.evaluate(async () => { const of = p => document.querySelector(`meta[property="og:${p}"]`)?.content, img = new Image(); img.src = `art/${of('image').split('/art/')[1]}`; await img.decode(); return [of('title'), img.naturalWidth, img.naturalHeight, of('image:width'), of('image:height')]; });
      assert.match(found[0], /Death at Blackmere/); assert.deepEqual(found.slice(1), [1200, 630, '1200', '630']);
    }, { shot: false });
  } },

  'online-sign': { group: 'Playing online', online: true, async play(t) {
    const b = t.friend(), saves = savedOnline(2, (g, each, settled) => { g.seat = 'ash'; investigate(g); settled(); meetEveryone(g); for (const e of g.story.events) each(() => g.finishEvent(e.id)); settled(); each(() => { g.enterRoom('hall'); g.openCharge(); }); each(id => { while (g.unsealed.includes(id)) g.castVote('ferry', id, 'keep'); }); });
    await t.check('A friend draws up the charge', async () => {
      await t.open('desktop', saves[0]); await goBack(t); await t.walking(); await b.open('phone', saves[1]); await goBack(b); await b.walking();
      await chargeAgain(b); await drawUp(b, ...RIGHT); await b.sees(/You sign for all of you/);
    }, { on: b });
    await t.check('If the host’s device drops out as it is signed, the friend is told what is happening', async () => {
      await t.page.goto('about:blank'); await sign(b); await b.sees(/^Signed\./); await b.view.getByText(/Sam cannot be reached just now/).waitFor({ timeout: 40000 }); assert.deepEqual(await b.layoutFaults(), []);
    }, { on: b });
    await t.check('The charge goes through as soon as the host is back', async () => {
      await t.page.goto(t.url); await t.loaded(); await b.view.locator('.ending-scene').waitFor({ timeout: 60000 }); assert.equal(await b.game(g => g.phase), 'over');
    }, { on: b });
    t.expectMissing = true;
  } },

  frames: { group: 'Saves, blocked storage and other conditions', async play(t) {
    for (const [name, path] of [['The game plays inside another page', '/frame'], ['The game plays inside another page that cuts it off from its own site', '/isolated']]) await t.check(name, async () => { await t.open('desktop', { path }); await t.press('New case'); await t.press(/^Ash/); await t.press('Begin alone'); await skipOpening(t); await t.examine('hall_clock'); });
    await t.check('A device set to reduce movement gets no rain, drifting or typing', async () => {
      await t.open('desktop', { reducedMotion: 'reduce' }); assert.ok(await t.game(g => g.settings.reducedMotion));
      assert.equal(await t.view.locator('.rain:visible').count(), 0);
    });
    await t.check('If a portrait picture is missing, a plain silhouette stands in at once', async () => {
      await t.open('desktop'); await t.page.route('**/art/portraits/**', r => r.fulfill({ status: 404 }));
      t.expectMissing = true; await t.press('New case');
      await t.view.waitForFunction(() => { const all = [...document.querySelectorAll('.pick .face')]; return all.length === 4 && all.every(f => f.src.startsWith('data:') && f.naturalWidth); }, null, { timeout: 5000 });
    });
    await t.check('A guest can still be questioned without a portrait', async () => {
      await t.open('desktop', { save: saved(1, { stopAt: 0, room: 'music' }) }); await t.page.route('**/art/portraits/**', r => r.fulfill({ status: 404 }));
      await carryOn(t); await t.talkTo('felix'); await t.press('Where were you when the shot was fired?'); await t.sees(/He smiles with great ease/);
    });
  } },
};

/** Starts just before each moment, with all the others already over, and plays it through. */
/** A played case in which one staged moment has yet to happen. */
const missing = (id, room) => saved(1, {}, g => { g.state.played.delete(id); g.enterRoom(room); });
async function throughWords(t) {
  for (let i = 0; i < 30 && await t.view.locator('.event:visible').count(); i++) { await t.key('Enter'); await t.page.waitForTimeout(400); }
}
async function moments(t, list) {
  for (const [name, id, room, words] of list) await t.check(name, async () => {
    await t.open('desktop', { save: missing(id, room) });
    await t.press('Continue');
    await t.view.getByText(words).last().waitFor({ timeout: 25000 });
    await throughWords(t);
    await t.walking();
    assert.ok(await t.game((g, i) => g.flags.has(i), id));
  });
}

const later = (name, detail) => ({ group: 'Not tested', name, status: 'not_tested', detail, screenshot: null });
export const notTested = [
  later('Playing online between different homes', 'The browsers were separate, but on one computer and with an introduction service of their own, not over the internet.'),
  later('Playing on a real phone or tablet', 'Phone sizes and touch were imitated in Chrome on a computer.'),
  later('Safari, Firefox and Edge', 'Only Chrome was available.'),
  later('How the sound, the music and the voices actually sound', 'The tests cannot listen.'),
  later('Reading the game with a real screen reader', 'Labels and focus were checked, but nobody listened to it.'),
  later('Whether real players find the mystery fair and the votes tense', 'This needs people around a table.'),
];
