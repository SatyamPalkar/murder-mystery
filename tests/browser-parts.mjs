// The browser tests, in parts that do not depend on each other. Later stages start from a save made by playing the case
// in play.mjs, so each part stays short.
import assert from 'node:assert/strict';
import { SAVE_KEY } from '../src/case.js';
import { newTable, investigate, settle, charge } from './play.mjs';
import { TEXT } from '../src/data/rules.js';
import { SIZES } from './browser-table.mjs';

/** A save made by really playing. `then(game)` can take it further. */
function saved(players, options = {}, then) {
  const { game, storage } = newTable(players);
  settle(game);
  if (options.stopAt !== 0) investigate(game, options);
  if (options.room) game.enterRoom(options.room);
  then?.(game);
  return storage.data[SAVE_KEY];
}

async function throughOpening(t, players) {
  await t.press('Skip');
  for (let i = 0; i < players; i++) {
    if (players > 1) await t.press(/^I am /);
    await t.sees(/private letter/);
    await t.press('Fold them away');
  }
  if (players > 1) await t.press(/^I am /);
  await t.press(players > 1 ? /takes the lantern/ : 'Begin');
  await t.walking();
}
const start = (room, then) => ({ save: saved(1, { stopAt: 0, room }, then) });
const carryOn = async t => { await t.press('Continue'); await t.walking(); };
const closeCard = t => t.press('Close');
const top = t => t.view.evaluate(() => [...document.querySelectorAll('.layer:not(.leaving) > .panel')].at(-1)?.getAttribute('aria-label') || '');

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
    await t.check('The opening scene plays and can be skipped', async () => { await t.press(/^Begin/); await t.sees('6:40 pm'); });
    await t.check('Each player reads private letters behind a “pass the screen” page', async () => {
      await t.press('Skip');
      await t.sees(/Pass the screen to Ash/);
      assert.equal(await t.view.getByText('What you saw at dinner').count(), 0, 'nothing private is on the page yet');
      await t.press('I am Ash');
      await t.sees('What you saw at dinner');
    });
    await t.check('The rules of the Black Ledger are shown before play begins', async () => {
      await t.press('Fold them away'); await t.press('I am Marlowe'); await t.sees('A chandler’s invoice');
      await t.press('Fold them away'); await t.press('I am Ash');
      await t.sees(/You each owe the collector 6 marks/);
    });
    await t.check('The entrance hall appears and the detective walks with the arrow keys', async () => {
      await t.press(/takes the lantern/); await t.walking();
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
      await t.press('A nudge'); await t.sees(/There is more to find in/);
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
    await t.check('One player can begin alone', async () => { await t.press('New case'); await t.press(/^Wren/); assert.equal(await t.button(/^Begin/).textContent(), 'Begin alone'); });
    await t.check('Alone, you get all four letters and no “pass the screen” pages', async () => {
      await t.press('Begin alone'); await t.press('Skip');
      assert.equal(await t.view.locator('.letter').count(), 4);
    });
    await t.check('The hall fits a phone, with every button big enough to press', async () => {
      await t.press('Fold them away'); await t.press('Begin'); await t.walking();
      assert.deepEqual(await t.layoutFaults(), []);
    });
    await t.check('Tapping a doorway walks to the study', async () => { await t.goThrough('study'); assert.equal(await t.game(g => g.room), 'study'); });
    await t.check('Tapping the dust sheet shows what lies beneath it', async () => { await t.examine('body'); await t.sees('Edmund Vale'); });
    await t.check('Only then can the scrap in his hand be taken', async () => { await closeCard(t); await t.examine('torn_silk'); await t.sees('Torn silk'); });
    await t.check('The third clue brings the first vote', async () => { await closeCard(t); await t.examine('open_window'); await closeCard(t); await t.sees('The missing receipt'); });
    await t.check('Letting go early does not seal a vote', async () => {
      await t.hold(t.view.locator('.hold').first(), 250);
      assert.equal(await t.game(g => Object.keys(g.state.votes.receipt).length), 0);
      assert.equal(await top(t), 'The missing receipt');
    }, { shot: false });
    await t.check('Holding a choice seals it, and the collector sends an envelope', async () => { await t.hold(t.view.locator('.hold').first()); await t.sees('The collector has left you an envelope.', { exact: false }).catch(async () => { await t.press('Continue'); await t.sees(TEXT.envelope); }); });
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
      await t.view.locator('.stage-box').click();
      await t.view.waitForFunction(() => !document.querySelector('.untyped')?.textContent);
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
    await t.check('Iris can be questioned in the cloakroom, on a phone', async () => {
      await t.open('phone', { save: saved(1, { stopAt: 0, room: 'cloakroom' }) }); await carryOn(t); await t.talkTo('iris');
      await t.button('What did you see during the recital?').waitFor(); assert.deepEqual(await t.layoutFaults(), []);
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
    await t.open('phone', start('music')); await carryOn(t);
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
    await t.check('The ballot tells you exactly what each choice does', async () => { await t.press('I am Ash'); await t.sees('You lose 2 marks, whatever the others do.', { exact: false }); assert.deepEqual(await t.layoutFaults(), []); });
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
      await t.press('Close the pages'); await t.sees(/Pass the screen to Reed/); await t.press('I am Reed'); await t.walking();
      assert.equal(await t.game(g => g.privatePages('ash').note), 'We was awake, as said.');
    });
    await t.check('“Pass the lantern” ends a turn early', async () => { await t.press('Pass the lantern'); await t.press('I am Cole'); await t.press('Close'); await t.walking(); assert.equal(await t.game(g => g.active), 'third'); });
    await t.check('With “Tap twice” switched on, two taps seal a vote', async () => {
      await t.open('phone', { save: due(), settings: { textSpeed: 'instant', tapToSeal: true } }); await carryOn(t); await t.examine('body'); await closeCard(t);
      await t.press('I am Ash'); const first = t.view.locator('.hold').first(); await first.tap(); await t.sees('Press again to seal'); await first.tap(); await t.sees(/Your vote is sealed/);
    });
  } },

  charge: { group: 'Naming the killer', async play(t) {
    const pick = async (answer, proof, next) => { await t.top.locator('.answers button', { hasText: answer }).click(); await t.top.locator('.proofs button', { hasText: proof }).click(); await t.press(next); };
    const noEvents = { room: 'hall' };
    await t.open('desktop', { save: saved(1, { stopAt: 5, ...noEvents }) }); await carryOn(t);
    await t.check('With too few clues you cannot name anyone, and are told how many are missing', async () => { await t.key('n'); await t.sees('You have too little to name anyone. Find 4 more clues.'); assert.ok(await t.button('Name the killer').isDisabled()); });
    await t.open('desktop', { save: saved(2, noEvents) }); await carryOn(t);
    await t.check('Going to name the killer calls the last vote first', async () => { await t.press(TEXT.chargeReady); await t.press(/^I am Ash|^I am Reed/); });
    await t.check('Then the charge asks who, why and how, each with a proof', async () => {
      for (let i = 0; i < 12 && await top(t) !== 'Name the killer'; i++) {
        if (await t.view.locator('.ballot').count()) await t.hold(t.button(/^Wait together/));
        else await t.top.getByRole('button', { name: /^(I am|Close|Continue)/ }).first().click({ timeout: 4000 }).catch(() => {});
        await t.page.waitForTimeout(150);
      }
      await t.sees('Who shot Edmund Vale?');
      assert.equal(await t.view.locator('.proofs button').count(), 19);
    });
    await t.check('A proof can be used only once', async () => { await pick('Vera Vale', 'The valet’s book', 'Next'); await pick('relief money', 'An empty envelope', 'Next'); await t.sees('Proves “Who”'); });
    await t.check('Someone has to sign, by holding the button', async () => { await pick('was a record', 'The gramophone', 'Read the charge'); assert.equal(await t.view.locator('.hold').count(), 0); await t.press('Reed'); await t.sees(/Hold to sign as Reed/); });
    await t.check('A wrong charge says how much holds, but not which part', async () => { await t.hold(t.view.locator('.hold')); await t.sees(/2 of your 3 answers hold/); });
    await t.check('Reloading shows the result again and does not give the charge back', async () => { await t.reload(); await t.press('Continue'); await t.sees(/2 of your 3 answers hold/); assert.equal(await t.game(g => g.chargesLeft), 1); });
    await t.check('The right charge ends the case with a confession', async () => {
      await t.press('Search on'); await t.walking(); await t.press(TEXT.chargeReady);
      await pick('Felix Grey', 'The valet’s book', 'Next'); await pick('relief money', 'An empty envelope', 'Next'); await pick('was a record', 'The gramophone', 'Read the charge');
      await t.press('Ash'); await t.hold(t.view.locator('.hold')); await t.sees('The last nocturne');
    });
    await t.check('The ending is played out by the guests', async () => { await t.press('Continue'); await t.sees(/It was me, you know/); });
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
      ['Iris is found kneeling at the study fire', 'ev_carbon', 'study', /Iris is kneeling at the study grate/],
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
    const kinds = { small: 'a small phone', phone: 'a phone', sideways: 'a phone on its side', desktop: 'a computer' };
    const save = saved(4, { room: 'hall' });
    for (const size of Object.keys(kinds)) {
      await t.open(size, { save }); await carryOn(t);
      await t.view.evaluate(() => __game.world.scene.game.loop.sleep()); // the picture behind does not matter here
      const faults = {}, look = async name => { await t.page.waitForTimeout(350); const f = await t.layoutFaults(); if (f.length) faults[name] = f; };
      await t.check(`On ${kinds[size]} (${SIZES[size].width} by ${SIZES[size].height}) nothing is cut off, too small to read or too small to press`, async () => {
        await look('walking');
        for (const [open, name] of [[/^Hint/, 'hint'], [/^Map/, 'map'], [/^Case book/, 'case book'], [/^Menu/, 'menu']]) { await t.press(open); await look(name); if (name !== 'menu') { await t.press('Close'); await t.page.waitForTimeout(300); } }
        await t.press('Settings'); await look('settings'); await t.press('Close'); await t.page.waitForTimeout(300);
        await t.press(/^Menu/); await t.press('How to play'); await look('help'); await t.press('Close'); await t.page.waitForTimeout(300);
        await t.press(/^Case book/); await t.view.getByRole('tab', { name: 'Felix' }).click(); await look('statements');
        assert.equal(JSON.stringify(faults), '{}');
      });
    }
  } },

  safety: { group: 'Saves, blocked storage and other conditions', async play(t) {
    await t.check('A damaged save is explained instead of breaking the game', async () => { await t.open('desktop', { storage: { [SAVE_KEY]: '{"v":1,"case":{"ids":7' } }); await t.sees(/could not be read/); assert.equal(await t.button('Continue').count(), 0); });
    await t.check('A new case can be started after a damaged save', async () => { await t.press('New case'); await t.press(/^Reed/); await t.press('Begin alone'); await throughOpening(t, 1); });
    await t.check('A case from the original game is left exactly as it was', async () => {
      await t.open('desktop', { storage: { 'blackmere32-v1': 'my old case' } }); await t.press('New case'); await t.press(/^Reed/); await t.press('Begin alone'); await throughOpening(t, 1);
      assert.equal(await t.view.evaluate(() => localStorage.getItem('blackmere32-v1')), 'my old case');
    }, { shot: false });
    await t.check('Starting again over a case in progress asks first', async () => { await t.reload(); await t.press('New case'); await t.sees('Start again? The case in progress will be lost.'); await t.press('Keep my case'); await t.button('Continue').waitFor(); });
    await t.check('If the browser refuses to save, the game says so and still plays', async () => { await t.open('desktop', { blockStorage: true }); await t.sees(/keep the page open/); await t.press('New case'); await t.press(/^Ash/); await t.press('Begin alone'); await throughOpening(t, 1); });
  } },

  frames: { group: 'Saves, blocked storage and other conditions', async play(t) {
    for (const [name, path] of [['The game plays inside another page', '/frame'], ['The game plays inside another page that cuts it off from its own site', '/isolated']]) await t.check(name, async () => { await t.open('desktop', { path }); await t.press('New case'); await t.press(/^Ash/); await t.press('Begin alone'); await throughOpening(t, 1); await t.examine('hall_clock'); });
    await t.check('A device set to reduce movement gets no rain, drifting or typing', async () => {
      await t.open('desktop', { reducedMotion: 'reduce' }); assert.ok(await t.game(g => g.settings.reducedMotion));
      assert.equal(await t.view.locator('.rain:visible').count(), 0);
    });
    await t.check('If a portrait picture is missing, the face is painted on the spot', async () => {
      await t.open('desktop'); await t.page.route('**/art/portraits/**', r => r.fulfill({ status: 404 }));
      t.expectMissing = true; await t.press('New case');
      await t.view.waitForFunction(() => [...document.querySelectorAll('.pick .face')].every(f => f.src.startsWith('blob:') && f.naturalWidth), null, { timeout: 30000 });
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
  later('Playing on a real phone or tablet', 'Phone sizes and touch were imitated in Chrome on a computer.'),
  later('Safari, Firefox and Edge', 'Only Chrome was available.'),
  later('How the sound and music actually sound', 'The tests cannot listen.'),
  later('Reading the game with a real screen reader', 'Labels and focus were checked, but nobody listened to it.'),
  later('Whether real players find the mystery fair and the votes tense', 'This needs people around a table.'),
];
