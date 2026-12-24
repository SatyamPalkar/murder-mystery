// The four puzzles. Each control reports an answer; the case decides whether it is right.
import { h, button, icon, wait, announce } from './dom.js';
import { openPanel } from './panels.js';
import { face } from './portrait.js';
import { clueCard } from './clue.js';
import { game } from '../case.js';
import { audio } from '../audio.js';
import { bus } from '../bus.js';
import { voice } from '../voice.js';

const CONTROLS = { dials, notes, choice: plates, time: clock };

/** What the wheels stood at when the box was last put down. */
const dialled = new Map();

/** `letters` opens the private pages, where the numbers are. Resolves when the puzzle is put down. If it was solved, the clue it gives is shown first. */
export async function puzzleScreen(puzzle, { letters = null } = {}) {
  audio.play('click');
  if (puzzle.kind === 'notes') audio.duck(.1); // nobody can pick out four notes over a nocturne
  let done = false;
  const result = h('p', { class: 'puzzle-result', role: 'status' });
  const panel = openPanel({
    label: puzzle.title, kind: 'sheet', className: `puzzle puzzle-${puzzle.kind}`, outside: false,
    build: () => [h('h2', {}, puzzle.title), h('p', { class: 'puzzle-prompt' }, puzzle.prompt), CONTROLS[puzzle.kind](puzzle, attempt, { letters, result }), !result.parentNode && result],
  });

  voice.say(puzzle.prompt, { pause: 400 });

  async function attempt(answer) {
    const outcome = game.attempt(puzzle.id, answer);
    if (!outcome) { beaten(); return false; }
    result.textContent = outcome.text;
    result.classList.toggle('good', outcome.ok);
    panel.el.classList.remove('wrong', 'solved');
    void panel.el.offsetWidth; // restarts the shake when two wrong answers follow each other
    panel.el.classList.add(outcome.ok ? 'solved' : 'wrong');
    audio.play(outcome.ok ? 'lock_open' : 'wrong');
    voice.say(outcome.text, { pause: outcome.ok ? 700 : 350 });
    if (outcome.ok) {
      done = true;
      lookCloser(outcome.clue);
    }
    return outcome.ok;
  }
  function lookCloser(clue) {
    panel.el.append(h('div', { class: 'row solved-row' }, button('Look closer', () => panel.close(clue), { class: 'button primary' })));
    panel.el.querySelector('.solved-row button').focus();
  }
  /** Online, a friend may have the answer first. */
  function beaten() {
    if (done || !game.state.solved.has(puzzle.id)) return;
    done = true;
    result.textContent = `${game.nameOf(game.state.foundBy[puzzle.clue])} has worked it out.`;
    panel.el.classList.add('solved');
    lookCloser(game.clue(puzzle.clue));
  }
  bus.on('online:case', beaten);

  const clue = await panel.closed;
  if (puzzle.kind === 'notes') audio.duck(false);
  bus.off('online:case', beaten);
  if (game.found.has(puzzle.clue)) await clueCard(clue || game.clue(puzzle.clue), { isNew: true });
}

// ---- three brass wheels ------------------------------------------------------------------------
function dials({ id, dials: symbols }, attempt, { letters }) {
  const values = dialled.get(id) || symbols.map(() => 0); dialled.set(id, values);
  const wheels = symbols.map((symbol, i) => wheel(symbol, values[i], v => { values[i] = v; }));
  return h('div', {},
    h('div', { class: 'wheels' }, wheels),
    h('div', { class: 'row' }, 
      letters && button(game.solo || game.online ? 'Read my letters' : 'Read private letters', letters, { class: 'button quiet' }),
      button('Try the lid', async () => { if (await attempt([...values])) dialled.delete(id); }, { class: 'button primary' })));
}

function wheel(symbol, value, onChange) {
  const STEP = 52;
  let turn = 0, drag = null;
  const strip = h('div', { class: 'wheel-strip', 'aria-hidden': 'true' }, Array.from({ length: 5 }, () => h('span')));
  const drum = h('div', { class: 'drum', role: 'spinbutton', tabindex: '0', 'aria-label': `The ${symbol} wheel`, 'aria-valuemin': 0, 'aria-valuemax': 9 }, strip);

  function draw(shift = 0) {
    [...strip.children].forEach((s, i) => { s.textContent = (value + i - 2 + 10) % 10; });
    strip.style.transform = `translateY(${shift}px)`;
    drum.setAttribute('aria-valuenow', value);
  }
  function spin(by) {
    value = (value + by + 10) % 10;
    turn = by;
    onChange(value);
    audio.play('lock_turn');
    strip.style.transition = 'none';
    draw(turn * STEP);
    requestAnimationFrame(() => { strip.style.transition = ''; strip.style.transform = 'translateY(0)'; });
  }
  drum.addEventListener('keydown', e => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (by) { e.preventDefault(); spin(by); } else if (/^\d$/.test(e.key)) spin(Number(e.key) - value);
  });
  drum.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaY) > 4) spin(Math.sign(e.deltaY)); }, { passive: false });
  drum.addEventListener('pointerdown', e => { drag = e.clientY; drum.setPointerCapture(e.pointerId); });
  drum.addEventListener('pointermove', e => {
    if (drag === null) return;
    const moved = e.clientY - drag;
    if (Math.abs(moved) > 34) { spin(moved < 0 ? 1 : -1); drag = e.clientY; }
  });
  for (const end of ['pointerup', 'pointercancel']) drum.addEventListener(end, () => { drag = null; });
  draw();
  return h('div', { class: 'wheel' }, icon(symbol),
    h('button', { type: 'button', class: 'nudge', 'aria-label': `Turn the ${symbol} wheel up`, onclick: () => spin(1) }, icon('up')), drum,
    h('button', { type: 'button', class: 'nudge', 'aria-label': `Turn the ${symbol} wheel down`, onclick: () => spin(-1) }, icon('down')));
}

// ---- the piano -----------------------------------------------------------------------------------
function notes({ keys, answer }, attempt) {
  const played = [], marks = ['I', 'II', 'III', 'IV'].slice(0, answer.length);
  const slots = marks.map(m => h('li', {}, h('span', { class: 'numeral' }, m), h('b', {})));
  let locked = false;
  const draw = () => slots.forEach((s, i) => { s.lastChild.textContent = played[i] || ''; s.classList.toggle('filled', i < played.length); });
  const clear = () => { played.length = 0; draw(); };

  async function press(key, el) {
    voice.stop(); // the notes matter more
    audio.play(`piano_${key}`);
    el.classList.add('down');
    setTimeout(() => el.classList.remove('down'), 180);
    if (locked) return;
    played.push(key);
    draw();
    if (played.length < answer.length) return;
    locked = true;
    await wait(450);
    const solved = await attempt([...played]);
    if (solved) return;
    await wait(700);
    clear();
    locked = false;
  }
  const row = keys.map(key => {
    const el = h('button', { type: 'button', class: `key ${['C', 'D', 'F', 'G', 'A'].includes(key) ? 'sharp' : ''}`, 'aria-label': `Play ${key}`, onclick: () => press(key, el) }, key);
    return el;
  });
  const board = h('div', { class: 'keyboard', role: 'group', 'aria-label': 'Piano keys' }, row);
  board.addEventListener('keydown', e => {
    const at = row.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) row[(at + step + row.length) % row.length].focus();
    else if (keys.includes(e.key.toUpperCase()) && e.key.length === 1) { const i = keys.indexOf(e.key.toUpperCase()); row[i].focus(); row[i].click(); }
  });
  return h('div', {}, h('ol', { class: 'slots', 'aria-label': 'Notes played' }, slots), board,
    h('div', { class: 'row' }, button('Start again', () => { if (!locked) clear(); }, { class: 'button quiet' })));
}

// ---- the photographic plates ---------------------------------------------------------------------
/** Who stands in each plate, and how, read from the words the story gives it. */
const PLATES = {
  plate_1: [['vera', 'calm'], ['iris', 'calm', 'blurred']], plate_2: [['vera', 'guarded'], ['iris', 'calm']], plate_3: [['vera', 'calm']],
  plate_4: [['vera', 'guarded'], ['iris', 'calm']], plate_5: [['vera', 'shaken'], ['iris', 'calm']], plate_6: [['vera', 'shaken'], ['iris', 'guarded']],
  plate_7: [['iris', 'guarded']], plate_8: [['vera', 'shaken'], ['iris', 'shaken']], plate_9: [['iris', 'calm', 'blurred close']], plate_10: [],
};

function plates({ options }, attempt, { result }) {
  let at = 0;
  const glass = h('div', { class: 'glass', 'aria-hidden': 'true' });
  const words = h('p', { class: 'plate-words', 'aria-live': 'polite' });
  const rack = h('div', { class: 'rack', role: 'group', 'aria-label': 'Plates' }, options.map((o, i) => h('button', { type: 'button', class: 'plate', 'aria-label': o.label, onclick: () => { audio.play('click'); lift(i, true); } }, String(i + 1))));
  rack.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { lift((at + step + options.length) % options.length, true); rack.children[at].focus(); }
  });
  function lift(i, aloud = false) {
    at = i;
    if (aloud) voice.say(options[i].text);
    [...rack.children].forEach((p, j) => p.setAttribute('aria-pressed', j === i));
    glass.replaceChildren(h('span', { class: 'glass-case' }), ...PLATES[options[i].id].map(([who, expr, blur]) => h('span', { class: `sitter ${blur || ''}` }, face(who, { expr }))), h('span', { class: 'glass-number' }, String(i + 1)));
    glass.classList.toggle('black', !PLATES[options[i].id].length);
    words.replaceChildren(h('b', {}, `${options[i].label}.`), ` ${options[i].text}`);
  }
  lift(0);
  return h('div', {}, glass, words, result, rack, // the answer comes above the rack, where a phone still shows it
    h('div', { class: 'row' }, button('It was this one', () => attempt(options[at].id), { class: 'button primary' })));
}

// ---- the cough ----------------------------------------------------------------------------------
function clock({ range }, attempt) {
  const minutes = t => Number(t.split(':')[1]), [low, high] = range.map(minutes);
  let minute = low;
  const spoke = (m, r1, r2, cls) => { const a = (m / 60) * Math.PI * 2, x = r => (100 + r * Math.sin(a)).toFixed(1), y = r => (100 - r * Math.cos(a)).toFixed(1); return `<path class="${cls}" d="M${x(r1)} ${y(r1)}L${x(r2)} ${y(r2)}"/>`; };
  const dial = h('div', { class: 'clock', 'aria-hidden': 'true' }), out = h('output', { class: 'clock-time' });
  function set(m) {
    minute = Math.min(high, Math.max(low, m));
    const ticks = Array.from({ length: 60 }, (_, i) => spoke(i, i % 5 ? 84 : 78, 90, i % 5 ? 'tick' : 'tick hour')).join('');
    const heard = [11, 14, 17].map(i => spoke(i, 92, 98, 'heard')).join('');
    dial.innerHTML = `<svg viewBox="0 0 200 200"><circle class="rim" cx="100" cy="100" r="98"/><circle class="clock-face" cx="100" cy="100" r="91"/>${ticks}${heard}${spoke(45 + minute / 12, -10, 46, 'hand short')}${spoke(minute, -14, 74, 'hand')}<circle class="pin" cx="100" cy="100" r="4"/></svg>`;
    out.textContent = `9:${minute}`;
    slider.value = minute;
    slider.setAttribute('aria-valuetext', `9:${minute}`);
  }
  const slider = h('input', { type: 'range', min: low, max: high, step: 1, value: low, 'aria-label': 'Time', oninput: e => { set(Number(e.target.value)); audio.play('click'); } });
  const nudge = (by, label, name) => h('button', { type: 'button', class: 'nudge', 'aria-label': label, onclick: () => { set(minute + by); audio.play('click'); announce(`9:${minute}`); } }, name);
  set(low);
  return h('div', { class: 'clock-puzzle' }, dial, out,
    h('div', { class: 'clock-controls' }, nudge(-1, 'One minute earlier', '−'), slider, nudge(1, 'One minute later', '+')),
    h('div', { class: 'row' }, button('It would come now', () => attempt(`9:${minute}`), { class: 'button primary' })));
}

/** Kept here so the case book can offer a puzzle that has no object in the house. */
export const looseEnds = () => game.story.puzzles.filter(p => !game.clue(p.clue).object && game.puzzleOpen(p.id));
