// The screens of a case played on several devices: starting or joining a table, choosing detectives there, talking,
// waiting for the last votes, and the small notes that say what the others are doing.
import { h, button, icon, announce } from './dom.js';
import { ask, openPanel } from './panels.js';
import { face, preloadPortraits } from './portrait.js';
import { roomBackdrop } from './closeup.js';
import { rain } from './rain.js';
import { game } from '../case.js';
import { bus } from '../bus.js';
import { audio } from '../audio.js';
import { world } from '../world/index.js';
import { online, cleanCode } from '../net/online.js';
import { detectives } from '../data/story.js';
import { voice } from '../voice.js';

export const HOME = 'https://satyampalkar.github.io/murder-mystery/';
const NAME_KEY = 'blackmere-name';
const NOTE_MS = 6500;

const PROBLEMS = {
  network: `Could not connect. Check your internet connection and try again. If this keeps happening, open the game at ${HOME}`,
  library: 'Could not load what is needed for playing online. Reload the page and try again.',
  full: 'That table already has four players.',
  begun: 'That case has already begun, and nobody has left it.',
  version: 'That game is a different version. Reload the page on both devices, then try again.',
};
const problem = error => PROBLEMS[error.message] || PROBLEMS.network;

const recall = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
const remember = name => { try { localStorage.setItem(NAME_KEY, name); } catch { /* it is asked for again */ } };

/** The code in an invitation link, once. */
export const invitedTo = () => (/^#join-/i.test(location.hash) ? cleanCode(location.hash.slice(6)) : '');
function useInvitation() { const code = invitedTo(); if (code) history.replaceState(null, '', location.pathname + location.search); return code; }

const begun = () => online.started && game.online && game.state.phase !== 'over';

/** Everything from "Play online" to the start of the case. Resolves true once there is an online case to play. */
export async function onlineScreen() {
  if (!online.active && invitedTo() && online.waiting?.code === invitedTo()) { useInvitation(); return resumeScreen(); } // it is already theirs
  if (!online.active && !await doorScreen()) return false;
  return tableScreen();
}

/** Whoever started the table has another app in front of the game, or has closed it. */
const AWAY = 'Whoever started this table is away for a moment, perhaps sending the invitation. Keep this page open, and you will be let in as soon as they come back to the game.';
const SILENT = 'The game that started this table does not answer. If they are looking at it now, one of your networks may be blocking the connection: try with both of you on the same Wi-Fi, or both on mobile data. This page keeps trying.';
const awayText = silent => (silent > 2 ? SILENT : AWAY);

/** Goes back to a table after a reload or a break. */
export async function resumeScreen() {
  const { code, host, started } = online.waiting, status = h('p', { role: 'status' }, host ? 'Opening the doors again. This can take up to a minute.' : `Looking for table ${code}.`), head = `Going back to the ${started ? 'case' : 'table'}`;
  let cancelled = false;
  const panel = openPanel({
    label: head, className: 'confirm', dismissible: false,
    build: self => [h('h2', {}, head), status, h('div', { class: 'row' }, button('Stop', () => { cancelled = true; online.leave(); self.close(); }))],
  });
  try { await online.resume({ onAway: silent => { status.textContent = awayText(silent); } }); } catch (error) {
    panel.close();
    if (!cancelled) await message(problem(error));
    return false;
  }
  panel.close();
  return !cancelled && online.active && tableScreen();
}
const message = text => ask({ label: 'Playing online', className: 'confirm', build: panel => [h('p', { role: 'alert' }, text), h('div', { class: 'row' }, button('Close', () => panel.close(), { class: 'button primary', 'data-focus': true }))] });

/** Start a table or join one. Resolves true when seated. */
function doorScreen() {
  const invited = useInvitation();
  return ask({
    label: 'Play online with friends', kind: 'scene', className: 'setup-screen online-door',
    build: panel => {
      const says = h('p', { class: 'notice', role: 'alert', hidden: true });
      const name = h('input', { type: 'text', value: recall(), maxlength: 14, autocomplete: 'nickname', spellcheck: 'false', placeholder: 'Your name', 'aria-label': 'Your name', 'data-focus': !invited || !recall() });
      const code = h('input', { type: 'text', class: 'code-input', value: invited, maxlength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCDE', 'aria-label': 'Table code', oninput: () => { code.value = cleanCode(code.value); }, onkeydown: e => { if (e.key === 'Enter') join.click(); } });
      const start = button('Start a table', () => go(start, () => online.start(name.value)), { class: `button ${invited ? '' : 'primary'}` });
      const join = button('Join', () => {
        if (code.value.length < 5) { show('Type the five letters of the code.'); code.focus(); return; }
        go(join, () => online.join(code.value, name.value, { onAway: silent => { join.textContent = 'Waiting'; wait.hidden = false; show(silent > 2 ? SILENT : `${AWAY} If it takes long, check with them that the code is ${code.value}.`); } }));
      }, { class: `button ${invited ? 'primary' : ''}`, 'data-focus': Boolean(invited && recall()) });
      const wait = button('Stop waiting', () => online.leave(), { hidden: true });
      const show = text => { says.textContent = text; says.hidden = !text; };
      async function go(pressed, act) {
        if (!name.value.trim()) { show('Type your name first, so that your friends know who you are.'); name.focus(); return; }
        audio.play('click'); remember(name.value.trim()); show('');
        const label = pressed.textContent; pressed.textContent = 'Connecting'; start.disabled = join.disabled = true;
        try { await act(); if (panel.el.isConnected && online.active) panel.close(true); } catch (error) { show(error.message === 'stopped' ? '' : problem(error)); }
        wait.hidden = true; pressed.textContent = label; start.disabled = join.disabled = false;
      }
      return [
        roomBackdrop('cloakroom'), rain(),
        h('div', { class: 'setup door' },
          h('header', {}, h('h2', {}, invited ? 'Join your friends at Blackmere' : 'Play online with friends'), h('p', {}, 'Two to four players, each on their own device. Everyone walks the manor at once, shares one case book, and votes in private.')),
          h('label', { class: 'door-name' }, h('span', {}, 'Your name'), name),
          says,
          h('div', { class: 'door-ways' },
            !invited && h('section', {}, h('h3', {}, 'Start a table'), h('p', {}, 'You get an invitation to send to your friends. The case lives on your device, so come back to this page once it is sent.'), start),
            h('section', {}, h('h3', {}, invited ? 'Your table' : 'Join a friend'), h('p', {}, invited ? 'The code is filled in already.' : 'Type the code they sent you.'), h('div', { class: 'join-row' }, code, join), wait)),
          h('div', { class: 'row' }, button('Back', () => { online.leave(); panel.close(false); }))),
      ];
    },
  }).then(Boolean);
}

/** The table before the case begins. Resolves true when it does, false if this player leaves. */
async function tableScreen() {
  if (begun()) return true;
  for (const d of detectives) preloadPortraits(d.id, ['calm']);
  let draw;
  const panel = openPanel({
    label: 'The table', kind: 'scene', className: 'setup-screen', dismissible: false,
    build: () => {
      const cards = detectives.map(d => {
        const seat = h('span', { class: 'seat' });
        const pick = h('button', { type: 'button', class: 'pick', onclick: () => choose(d.id) }, h('span', { class: 'pick-frame' }, face(d.id)), h('span', { class: 'pick-name' }, d.name), h('span', { class: 'pick-about' }, d.background), seat);
        return { id: d.id, pick, seat, el: h('li', { class: 'detective' }, pick) };
      });
      const head = h('h2', {}, 'Who was at dinner?'), about = h('p', {});
      const share = matchMedia('(pointer: coarse)').matches && navigator.share, invite = share ? 'Send the invitation' : 'Copy the invitation';
      const copied = button(invite, async () => {
        if (share) try { await navigator.share({ title: 'Death at Blackmere', text: `Join my table at Blackmere. The code is ${online.code}.`, url: online.link }); return; } catch (error) { if (error.name === 'AbortError') return; }
        const said = await copy(online.link);
        copied.textContent = said ? 'Copied' : 'Could not copy: send the code';
        setTimeout(() => { copied.textContent = invite; }, 2500);
      }, { class: 'button', 'data-focus': true });
      const letters = h('b', { class: 'code' });
      const status = h('p', { class: 'fine', role: 'status' });
      const begin = button('', () => online.begin(), { class: 'button primary begin' });
      const leave = button('Leave', () => { online.leave(); panel.close(false); });

      function choose(id) {
        const sitting = online.me?.seat !== id;
        audio.play('click');
        if (sitting) voice.say(detectives.find(d => d.id === id).background, { pause: 150 });
        online.sit(sitting ? id : null);
      }
      draw = () => {
        const { people, me, host, started } = online, late = started && !me;
        letters.textContent = online.code;
        letters.setAttribute('aria-label', `Table code ${[...online.code].join(' ')}`);
        about.textContent = late ? 'This case has begun. You can take the place of somebody who has left.' : host ? 'Send your friends the invitation, then come back to this page. Anyone who is early waits for you. Then everyone chooses a detective.' : 'Choose your detective. The case begins when everyone has one.';
        for (const c of cards) {
          const by = people.find(p => p.seat === c.id), yours = by && by === me, free = !by?.here && (!late || by);
          c.el.classList.toggle('chosen', Boolean(by?.here));
          c.pick.disabled = !free && !yours;
          c.pick.setAttribute('aria-pressed', Boolean(yours));
          c.seat.textContent = yours ? `You, ${by.name}` : by ? (by.here ? by.name : late ? `Take ${by.name}’s place` : `${by.name} is away`) : late ? 'Not at this table' : 'Tap to choose';
        }
        const present = people.filter(p => p.here), undecided = present.filter(p => !p.seat).map(p => p.name);
        status.textContent = online.status === 'refused' ? 'This table is no longer open to you.' : online.status === 'lost' ? 'Whoever started the table is away for a moment. You will be back with them as soon as they return.'
          : started && me ? `Waiting for ${people.find(p => p.key === 0)?.name || 'the host'} to come back to the table.`
          : late ? '' : present.length < 2 ? 'Waiting for a friend to join.'
          : undecided.length ? `Still choosing: ${undecided.join(', ')}.` : host ? 'Everyone is ready.' : `Waiting for ${people.find(p => p.key === 0)?.name} to begin.`;
        begin.hidden = !host;
        begin.disabled = !online.ready;
        begin.textContent = online.ready ? `Begin with ${present.length} players` : 'Begin';
      };
      draw();
      return [
        roomBackdrop('cloakroom'),
        h('div', { class: 'setup' },
          h('header', { class: 'table-head' }, h('div', {}, head, about), h('div', { class: 'table-code' }, h('span', {}, 'Table code'), letters, copied)),
          h('ul', { class: 'detectives online' }, cards.map(c => c.el)),
          h('div', { class: 'row' }, status, leave, begin)),
      ];
    },
  });
  const look = () => { if (begun()) panel.close(true); else draw(); };
  bus.on('online', look); bus.on('online:case', look);
  look();
  const value = await panel.closed;
  bus.off('online', look); bus.off('online:case', look);
  return value === true;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older browsers */ }
  const field = h('textarea', { value: text, class: 'sr-only', readonly: true });
  document.body.append(field); field.select();
  const done = document.execCommand?.('copy') || false;
  field.remove();
  return done;
}

/** Before a charge every ballot must be in. Resolves true when nothing but this player's own is missing. */
export async function waitForVotes() {
  const others = () => game.unsealed.filter(id => id !== game.active);
  if (!others().length) return true;
  const list = h('ul', { class: 'waiting' });
  const show = () => list.replaceChildren(...others().map(id => h('li', {}, face(id), h('span', {}, h('b', {}, game.nameOf(id)), h('small', {}, online.here(id) ? 'is choosing' : 'has left')),
    !online.here(id) && button('Go on without them', () => { game.sealFor(id); look(); }))));
  const panel = openPanel({
    label: 'Waiting for the others', className: 'ledger-look wait-votes',
    build: self => [icon('seal'), h('h2', {}, 'The book is still open'), h('p', {}, 'A charge can be drawn up once everyone has sealed the last vote.'), list, h('div', { class: 'row' }, button('Go back', () => self.close()))],
  });
  const look = () => { if (!others().length || game.phase !== 'play') panel.close(true); else show(); };
  show();
  bus.on('online', look); bus.on('online:case', look);
  const value = await panel.closed;
  bus.off('online', look); bus.off('online:case', look);
  return value === true;
}

export async function chatScreen() {
  if (!online.active) return;
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-label': 'What has been said', tabindex: '0' });
  const show = () => {
    log.replaceChildren(...(online.chat.length ? online.chat.map(m => h('p', { class: m.key === online.me?.key ? 'mine' : '' }, h('b', {}, m.name), ` ${m.text}`)) : [h('p', { class: 'empty' }, 'Nobody has said anything yet.')]));
    log.scrollTop = log.scrollHeight;
  };
  const words = h('input', { type: 'text', maxlength: 240, autocomplete: 'off', placeholder: 'Say something to the others', 'aria-label': 'Say something to the others', 'data-focus': true });
  const panel = openPanel({
    label: 'Talk', kind: 'sheet', className: 'chat',
    build: () => [h('h2', {}, 'Talk'), log, h('form', { class: 'chat-form', onsubmit: e => { e.preventDefault(); if (words.value.trim()) online.say(words.value); words.value = ''; } }, words, h('button', { type: 'submit', class: 'button primary' }, 'Say'))],
  });
  show();
  bus.on('online', show);
  await panel.closed;
  bus.off('online', show);
}

/** Notes about the others, and a line when the connection is lost. */
export function connectOnline(root, hud, remote) {
  const notes = h('div', { class: 'notes', 'aria-live': 'polite' }), trouble = h('p', { class: 'trouble', role: 'status', hidden: true });
  root.append(notes, trouble);
  let seed = null, found = new Set(), present = new Map();

  function note(text, name = '') {
    const el = h('p', { class: 'note' }, name && h('b', {}, `${name} `), text);
    notes.append(el);
    while (notes.children.length > 3) notes.firstChild.remove();
    setTimeout(() => el.remove(), NOTE_MS);
  }

  bus.on('online', () => {
    const inCase = begun();
    trouble.hidden = !(inCase && online.status !== 'open');
    trouble.textContent = online.status === 'refused' ? 'Somebody has taken your place at the table.' : 'Connection lost. Trying to get back to the table.';
    for (const p of online.people) {
      const was = present.get(p.key);
      if (inCase && was !== undefined && was !== p.here && p !== online.me) note(p.here ? 'is back.' : 'has left the table.', p.name);
    }
    present = new Map(online.people.map(p => [p.key, p.here]));
    if (inCase) hud.update();
  });
  bus.on('online:case', () => {
    const s = game.state;
    if (seed !== s.seed) { seed = s.seed; found = new Set(s.found); } else {
      for (const id of s.found) if (!found.has(id)) {
        found.add(id);
        const by = s.foundBy[id];
        if (by && by !== game.active) { const c = game.clue(id); note(`found “${c.title}” in the ${game.roomInfo(c.room).name.toLowerCase()}.`, game.nameOf(by)); audio.play('page'); }
      }
    }
    remote();
  });
  bus.on('online:say', m => { if (m.me) return; note(m.text, `${m.name}:`); if (m.seat) world.speech(m.seat, m.text); announce(`${m.name} says ${m.text}`); });
}
