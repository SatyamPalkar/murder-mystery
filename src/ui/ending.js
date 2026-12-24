// The ending: a scene played over the hall, where everyone has been called together, then the ledger read aloud page by
// page, then what really happened.
// The page reached is saved, so a reload reopens the same one.
import { h, button, wait } from './dom.js';
import { ask, openPanel, focusFirst } from './panels.js';
import { createStage, playBeats } from './stage.js';
import { face } from './portrait.js';
import { CREDIT } from './settings.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { voice } from '../voice.js';
import { truth } from '../data/story.js';

const FATES = { together: 'Walks free', alone: 'Walks free', owned: 'Owned by the collector' };

/** Resolves 'new' or 'title'. */
export async function endingScreens() {
  const { pages, scene, missed, result } = game.ending();
  const draw = { vote: votePage, cost: costPage, fate: fatePage, truth: () => truthPage(missed) };
  for (let at = Math.min(game.endingPage, pages.length - 1); ; at++) {
    game.turnEndingPage(at);
    const page = pages[at];
    if (page.kind === 'case') await scenePage(scene, result.ending);
    else {
      const next = await bookPage(page, draw[page.kind](page), at, pages.length);
      if (next) return next;
    }
  }
}

async function scenePage(scene, ending) {
  const stage = createStage(), heading = h('h2', { class: 'ending-title' }, scene.title);
  audio.play('sting_reveal');
  const panel = openPanel({
    label: scene.title, kind: 'scene', className: `ending-scene ending-${ending}`, dismissible: false,
    build: () => [heading, stage.el],
  });
  await playBeats(stage, scene.beats.slice(0, 1));
  heading.classList.add('read'); // so that it does not hang over the people in the hall
  await playBeats(stage, scene.beats.slice(1));
  panel.close();
}

/** One page of the book. `parts` arrive one after another; the first tap brings the rest at once. */
function bookPage(page, { parts, last, aloud, pause = 700 }, at, total) {
  voice.say(aloud, { pause });
  return ask({
    label: page.title, kind: 'scene', className: `ending-page ending-${page.kind}`, dismissible: false,
    build: panel => {
      let hurry = false;
      const onward = last
        ? h('div', { class: 'row' }, button('Title', () => panel.close('title')), button(game.online ? 'Back to the table' : 'New case', () => panel.close('new'), { class: 'button primary' }))
        : h('div', { class: 'row' }, h('p', { class: 'fine' }, `Page ${at} of ${total - 1}`), button('Continue', () => (hurry ? panel.close() : rush()), { class: 'button primary', 'data-focus': true }));
      const all = parts.flat().filter(Boolean);
      const rush = () => { hurry = true; for (const p of all) p.classList.add('told'); };
      (async () => {
        await wait(350);
        for (const p of all) {
          if (hurry) return;
          if (!panel.el.isConnected) return;
          p.classList.add('told');
          if (p.dataset.sound) audio.play(p.dataset.sound);
          p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          await wait(Number(p.dataset.pause) || 700);
        }
        hurry = true;
      })();
      if (game.settings.reducedMotion || last) rush();
      const sheet = h('div', { class: 'ending-sheet' }, h('h2', {}, page.title), all, onward);
      sheet.addEventListener('click', e => { if (!e.target.closest('button')) rush(); });
      if (last) requestAnimationFrame(() => focusFirst(sheet));
      return sheet;
    },
  });
}

const told = (tag, props, ...children) => h(tag, { ...props, class: `tell ${props.class || ''}` }, ...children);

function votePage({ rows, line, told: envelopes, cost }) {
  return { aloud: [line, cost], pause: 700 + rows.length * 1100, parts: [
    rows.map(r => told('div', { class: `vote-row ${r.choice}`, 'data-pause': 1100, 'data-sound': 'page' },
      face(r.id), h('b', {}, r.name),
      h('span', { class: 'vote-card' }, h('span', { class: 'vote-back', 'aria-hidden': 'true' }), h('span', { class: 'vote-front' }, r.label)),
      h('span', { class: 'marks' }, noChange(r.marks), h('small', {}, `owes ${owes(r.to)}`)))),
    told('p', { class: 'lead', 'data-pause': 1400 }, line),
    envelopes.map(t => told('p', {}, t)),
    told('p', { class: 'fine' }, cost),
  ] };
}
const noChange = marks => (marks === 'no change' ? '0' : marks);
const owes = n => (n < 0 ? `−${-n}` : String(n));

const costPage = ({ line }) => ({ aloud: [line], parts: [told('p', { class: 'lead' }, line)] });

function fatePage({ rows, line, aloud }) {
  return { aloud: [aloud], pause: 1400 + rows.length * 900, parts: [
    told('div', { class: 'debts', role: 'table', 'aria-label': 'The debts' },
      h('div', { role: 'row', class: 'debt head' }, ['Detective', 'Ledger', 'Charge', 'Dawn', 'Owes'].map(t => h('span', { role: 'columnheader' }, t))),
      rows.map(r => h('div', { role: 'row', class: `debt ${r.fate}` }, h('span', { role: 'cell' }, r.name), [owes(r.ledger), noChange(r.signed), noChange(r.dawn), owes(r.marks)].map(v => h('span', { role: 'cell' }, v))))),
    rows.map(r => told('div', { class: `fate-row ${r.fate}`, 'data-pause': 900, 'data-sound': 'seal' }, face(r.id), h('b', {}, r.name), h('span', {}, FATES[r.fate]))),
    told('p', { class: 'lead' }, line),
  ] };
}

function truthPage(missed) {
  return { last: true, aloud: truth.map(t => `${t.time}. ${t.text}`), parts: [
    told('ol', { class: 'timeline' }, truth.map(t => h('li', {}, h('b', {}, t.time), h('span', {}, t.text)))),
    missed.length > 0 && told('div', { class: 'missed' }, h('h3', {}, 'What you never found'), h('ul', {}, missed.map(c => h('li', {}, h('b', {}, c.title), ` (${game.roomInfo(c.room).name.toLowerCase()}). ${c.shortNote}`)))),
    told('p', { class: 'fine' }, CREDIT),
  ] };
}
