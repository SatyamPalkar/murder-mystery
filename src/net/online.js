// A case played on several screens. The browser that started it is the host and keeps the true state. Everyone else has a
// copy: what a player does happens on their own screen at once and is sent to the host, whose answer replaces the copy,
// with anything the host has not seen yet done again on top.
//
// Guest to host: hello, seat, act, at, push, say, here. Host to guest: room, case, at, push, say, no, here.
// Everything that arrives is checked before use: it comes from somebody else's browser.
import { game } from '../case.js';
import { bus } from '../bus.js';
import { listen, call } from './link.js';

const KEEP_KEY = 'blackmere-online-v1', TAB_KEY = 'blackmere-at-table';
const KEPT = 1, VERSION = 2; // how a table is kept in the browser, and how the players' pages talk to one another
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE_LENGTH = 5;
const PULSE_MS = 2000, GONE_MS = 11000;
const SEND_MS = 30;
const CHAT_KEPT = 100, CHAT_LENGTH = 240, NAME_LENGTH = 14, TABLE = 4;
const TABLE_KEPT_MS = 12 * 60 * 60 * 1000; // a table where no case was begun is not offered again after this
const TAB = Math.random().toString(36).slice(2); // the same browser may have the game open twice

/** What a player may do to the case, and whether it is allowed for them. The first argument of `own` calls is a detective. */
const own = (me, id) => id === me;
const COMMANDS = {
  openAct: null, rescue: null, finishIntro: null, finishRules: null, readLetters: own, enterRoom: null, finishEvent: null, seenVerdict: null, turnEndingPage: null,
  inspect: null, attempt: null, ask: null, showEvidence: null, takeHint: null, openCharge: null,
  castVote: (me, round, id) => id === me, readEnvelope: (me, round, id) => id === me, writeNote: own,
  signCharge: (me, charge) => charge?.signer === me, sealFor: (me, id) => !here(id),
};

const plain = {};
let inside = false;

let role = null, code = '', started = false, status = 'open';
let people = [];           // everyone at the table: {key, name, seat, here}. `key` is only a number.
let mine = null;           // my own entry's key
let chat = [];
let places = new Map();    // seat -> {room, x, y, view}
let post = null;           // the host's listener, or the guest's line to the host
let token = '', since = 0; // for a guest: proof of who they are, and when the host was last heard
let pending = [], count = 0;
let lines = new Map();     // host: token -> {line, key, last, heard}
let pulse = null, sending = null, retry = null, session = 0;
let giveUp = null; // ends the wait for a host at once
let secret = '', beatAt = 0, chair = null; // the host's proof to the broker, when the pulse last beat, and where a guest was sitting

const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const text = (value, length) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, length);
const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), n => LETTERS[n % LETTERS.length]).join('');
const person = key => people.find(p => p.key === key);
const here = seat => people.some(p => p.seat === seat && p.here);
const tell = () => bus.emit('online');
const changed = () => bus.emit('online:case');

export const cleanCode = value => String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

// ------------------------------------------------------------------------------------------------- what is kept

function kept() {
  try { const k = JSON.parse(localStorage.getItem(KEEP_KEY)); return k?.v === KEPT && cleanCode(k.code) === k.code ? k : null; } catch { return null; }
}
function keep(patch) {
  if (role === 'host' && elsewhere()) { giveWay(); return; }
  try { localStorage.setItem(KEEP_KEY, JSON.stringify({ v: KEPT, ...kept(), ...patch })); } catch { /* it can still be played, but not come back to */ }
}
function forget() { try { localStorage.removeItem(KEEP_KEY); } catch { /* nothing was kept */ } }
/** Marks this tab as being at a table, so that it goes back there by itself if the phone reloads the page. */
function atTable(on) { try { if (on) sessionStorage.setItem(TAB_KEY, code); else sessionStorage.removeItem(TAB_KEY); } catch { /* then it has to be asked to */ } }
/** The host's table has been opened again in another tab: this one has to let go of it, or friends would find two. */
const elsewhere = () => { const k = kept(); return Boolean(k && k.role === 'host' && k.code === code && k.tab && k.tab !== TAB); };
function giveWay() { atTable(false); role = null; session++; post?.close(); location.reload(); }
const keepTable = () => keep({ role: 'host', code, started, people: people.map(({ key, name, seat }) => ({ key, name, seat, token: tokenOf(key) })), at: Date.now() });
const tokenOf = key => [...lines].find(([, l]) => l.key === key)?.[0] || null;

// ------------------------------------------------------------------------------------------------- the host

function startHost(newCode) {
  keep({ role: 'host', code: newCode, tab: TAB, secret }); // from here on the table belongs to this tab
  role = 'host'; code = newCode; status = 'open'; atTable(true);
  game.keep = state => { if (started) keep({ case: state }); };
  clearInterval(pulse); beatAt = Date.now();
  pulse = setInterval(() => {
    if (slept()) wake(); // it was this page that was away, not they
    for (const l of lines.values()) if (l.line) { l.line.send({ t: 'here' }); if (Date.now() - l.heard > GONE_MS) hangUp(l); }
  }, PULSE_MS);
}

/** True if the page was stopped since the last beat, as a phone does when another app is in front. */
function slept() { const gap = Date.now() - beatAt; beatAt = Date.now(); return gap > PULSE_MS * 2.5; }

/** The page is looked at again. */
function wake() {
  if (role === 'host') {
    if (elsewhere()) { giveWay(); return; }
    for (const l of lines.values()) l.heard = Date.now();
    post?.wake();
  } else if (role === 'guest' && post) since = Math.max(since, Date.now() - GONE_MS + PULSE_MS * 2.5); // the host is heard at once, or the line is dead
}
let leftAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) leftAt = Date.now(); else if (Date.now() - leftAt > 3000) wake(); });
addEventListener('pageshow', e => { if (e.persisted) wake(); });
addEventListener('online', wake);
addEventListener('storage', e => { if (e.key === KEEP_KEY && role === 'host' && elsewhere()) giveWay(); });

/** Listens under the code. Without the old token the broker may still believe the old page is there, so it is asked again. */
async function openPost(wanted, patience) {
  const until = Date.now() + patience;
  for (;;) {
    try { return await listen(wanted, answer, secret); } catch (error) {
      if (error.message !== 'taken' || Date.now() > until) throw error;
      await new Promise(done => setTimeout(done, 2500));
    }
  }
}

function hangUp(l) {
  l.line?.close(); l.line = null;
  const p = person(l.key);
  if (!p) return;
  p.here = false; // their chair is kept: they may only be looking at another app
  sendRoom();
}
/** Somebody gets up from a table where no case has begun. */
function remove(p) { people = people.filter(q => q !== p); lines.delete(tokenOf(p.key)); }

/** Somebody has called. They are nobody until they say hello. */
function answer(line) {
  const now = session; let l = null;
  line.onclose = () => { if (l?.line === line) hangUp(l); };
  line.onmessage = m => {
    if (now !== session || !m || typeof m !== 'object') return;
    if (m.t === 'hello' && !l) { l = welcome(line, m); return; }
    if (!l || l.line !== line) return;
    l.heard = Date.now();
    if (Object.hasOwn(receive, m.t)) receive[m.t](l, m);
  };
}

function welcome(line, m) {
  const refuse = why => { line.send({ t: 'no', why }); setTimeout(() => line.close(), 500); return null; };
  if (m.v !== VERSION) return refuse('version');
  const who = String(m.token || '').slice(0, 64); if (who.length < 16) return refuse('version');
  let l = lines.get(who);
  if (l && !person(l.key)) { lines.delete(who); l = null; }
  if (!l) {
    if (!started && people.length >= TABLE) { const away = people.find(p => !p.here); if (away) remove(away); }
    if (started ? people.every(p => p.here) : people.length >= TABLE) return refuse(started ? 'begun' : 'full');
    const key = Math.max(0, ...people.map(p => p.key), ...[...lines.values()].map(q => q.key)) + 1;
    l = { key, last: 0 };
    lines.set(who, l);
    // Once a case has begun, a newcomer waits outside the list until they take the place of somebody who left.
    if (!started) people.push({ key, name: text(m.name, NAME_LENGTH) || 'A friend', seat: null, here: true });
    else l.waiting = text(m.name, NAME_LENGTH);
  }
  if (l.line && l.line !== line) { l.line.onclose = null; l.line.close(); }
  l.line = line; l.heard = Date.now();
  const p = person(l.key);
  if (p) { p.here = true; if (!started) p.name = text(m.name, NAME_LENGTH) || p.name; }
  sendRoom();
  if (started && p?.seat) greet(l, p);
  return l;
}
function greet(l, p) {
  sendCase(l, p);
  for (const [seat, at] of places) if (seat !== p.seat) l.line.send({ t: 'at', seat, ...at });
}

const receive = {
  here() {},
  bye(l) { const p = person(l.key); if (p && !started) { l.line.close(); l.line = null; remove(p); sendRoom(); } },
  seat(l, { seat, name }) {
    const p = person(l.key), wanted = game.detective(seat) ? seat : null;
    if (started) {
      const left = people.find(q => q.seat === wanted && !q.here);
      if (p || !left) return;
      const old = tokenOf(left.key); if (old) lines.delete(old);
      left.key = l.key; left.here = true; l.waiting = undefined;
      keepTable(); sendRoom(); greet(l, left);
      return;
    }
    if (!p) return;
    if (name !== undefined) p.name = text(name, NAME_LENGTH) || p.name;
    if (seat !== undefined) sitDown(p, wanted);
    sendRoom();
  },
  act(l, { n, name, args }) {
    const p = person(l.key);
    if (!started || !p?.seat || !Number.isInteger(n) || !Object.hasOwn(COMMANDS, name) || !Array.isArray(args)) return;
    if (n > l.last) {
      l.last = n;
      if (!COMMANDS[name] || COMMANDS[name](p.seat, ...args)) {
        game.acting = p.seat; inside = true;
        try { plain[name](...args); } catch (error) { console.warn('A move made no sense.', error); } finally { game.acting = null; inside = false; }
      }
    }
    if (name === 'writeNote') sendCase(l, p); // it is nobody else's business
    else { sendSoon(); changed(); }
  },
  at(l, m) { const p = person(l.key), at = started && p?.seat && cleanPlace(m); if (at) moved(p.seat, at, l); },
  push(l) { const p = person(l.key); if (started && p?.seat) pushed(p.seat, l); },
  say(l, m) { const p = person(l.key); if (p) spoken(p, m.text); },
};

/** Takes a chair, unless somebody who is here has it. */
function sitDown(p, seat) {
  const by = seat && people.find(q => q !== p && q.seat === seat);
  if (by?.here) return;
  if (by) by.seat = null;
  p.seat = seat;
}

function sendRoom() {
  if (role !== 'host') return;
  keepTable();
  const list = people.map(({ key, name, seat, here: at }) => ({ key, name, seat, here: at }));
  for (const l of lines.values()) l.line?.send({ t: 'room', code, started, people: list, you: l.key });
  tell();
}
const sendCase = (l, p) => l.line?.send({ t: 'case', ack: l.last, seat: p.seat, state: game.pack(p.seat) });
/** Several things may happen in one moment: everyone hears about them together. */
function sendSoon() {
  sending ||= setTimeout(() => {
    sending = null;
    for (const l of lines.values()) { const p = person(l.key); if (l.line && p?.seat && started) sendCase(l, p); }
  }, SEND_MS);
}

function cleanPlace({ room, x, y, view, go }) {
  return game.roomInfo(room) && Number.isFinite(x) && Number.isFinite(y) && /^((front|back)(-left|-right)?|left|right)$/.test(view)
    ? { room, x: Math.max(0, Math.min(1512, x)), y: Math.max(0, Math.min(1008, y)), view, go: go === true } : null;
}
function moved(seat, at, from = null) {
  places.set(seat, at);
  if (role === 'host') for (const l of lines.values()) if (l !== from) l.line?.send({ t: 'at', seat, ...at });
}
/** Somebody puts a shoulder to the study door. It helps everybody who is at it, and nothing is kept. */
function pushed(seat, from = null) {
  if (from) bus.emit('online:push', { seat });
  for (const l of lines.values()) if (l !== from) l.line?.send({ t: 'push', seat });
}
function spoken(p, words) {
  const said = text(words, CHAT_LENGTH);
  if (!said) return;
  hear({ key: p.key, seat: p.seat, name: p.name, text: said });
  for (const l of lines.values()) l.line?.send({ t: 'say', key: p.key, seat: p.seat, name: p.name, text: said });
}
function hear(m) {
  chat.push(m); if (chat.length > CHAT_KEPT) chat.shift();
  bus.emit('online:say', { ...m, me: m.key === mine });
  tell();
}

// ------------------------------------------------------------------------------------------------- a guest

function startGuest(line, resolve, reject) {
  const now = session; let settled = false;
  post = line; since = Date.now();
  line.onclose = () => { if (now === session && post === line) lost(); };
  line.onmessage = m => {
    if (now !== session || post !== line || !m || typeof m !== 'object') return;
    since = Date.now();
    if (m.t === 'no') { settled = true; reject(new Error(['full', 'begun', 'version'].includes(m.why) ? m.why : 'network')); return; }
    if (m.t === 'room' && Array.isArray(m.people)) {
      people = m.people.slice(0, TABLE).map(p => ({ key: Number(p.key), name: text(p.name, NAME_LENGTH), seat: game.detective(p.seat) ? p.seat : null, here: p.here === true }));
      started = m.started === true; mine = Number(m.you); status = 'open';
      keep({ role: 'guest', code, started, token, name: myName, at: Date.now() }); atTable(true);
      if (!started) { if (chair && !person(mine)?.seat && !people.some(p => p.seat === chair && p.here)) { post.send({ t: 'seat', seat: chair }); } chair = null; }
      if (!settled) { settled = true; resolve(); }
      tell();
    } else if (m.t === 'case') takeCase(m);
    else if (m.t === 'at') { const at = cleanPlace(m); if (at && game.detective(m.seat)) places.set(m.seat, at); }
    else if (m.t === 'push') { if (game.detective(m.seat)) bus.emit('online:push', { seat: m.seat }); }
    else if (m.t === 'say') hear({ key: Number(m.key), seat: game.detective(m.seat) ? m.seat : null, name: text(m.name, NAME_LENGTH), text: text(m.text, CHAT_LENGTH) });
  };
  line.send({ t: 'hello', v: VERSION, token, name: myName });
  clearInterval(pulse);
  beatAt = Date.now();
  pulse = setInterval(() => { if (slept()) since = Math.max(since, Date.now() - GONE_MS + PULSE_MS * 2.5); post?.send({ t: 'here' }); if (post && Date.now() - since > GONE_MS) { post.close(); lost(); } }, PULSE_MS);
}
let myName = '';

let fresh = true; // the first case after a line opens: whatever was not answered is sent again
function takeCase({ ack, seat, state }) {
  try { game.adopt(state, seat); } catch (error) { console.warn('The host sent something unreadable.', error); return; }
  count = Math.max(count, ack); // after a reload, carry on from the number the host has reached
  pending = pending.filter(p => p.n > ack);
  if (fresh) { fresh = false; for (const p of pending) post.send({ t: 'act', n: p.n, name: p.name, args: p.args }); }
  inside = true;
  try { for (const p of pending) if (!p.wait) plain[p.name](...p.args); } finally { inside = false; }
  for (const w of waiting.splice(0)) if (w.n <= ack) w.done(); else waiting.push(w);
  changed();
}
const waiting = [];

function lost() {
  chair = person(mine)?.seat || chair;
  post = null; status = 'lost'; tell();
  const now = session;
  clearTimeout(retry);
  const again = async (delay = 1500) => {
    if (now !== session) return;
    try { const line = await call(code, { patient: () => now === session }); if (now !== session) { line.close(); return; } fresh = true; await new Promise((resolve, reject) => startGuest(line, resolve, reject)); }
    catch (error) {
      if (now !== session) return;
      if (['version', 'begun', 'full'].includes(error.message)) { status = 'refused'; tell(); return; }
      retry = setTimeout(() => again(Math.min(6000, delay * 1.4)), delay);
    }
  };
  retry = setTimeout(again, 600);
}

// ------------------------------------------------------------------------------------------------- moves

for (const name of Object.keys(COMMANDS)) {
  plain[name] = game[name].bind(game);
  game[name] = (...args) => {
    if (inside || !role || !game.online) return plain[name](...args);
    if (name === 'signCharge' && role === 'guest') return signFromAfar(args);
    inside = true;
    try { return plain[name](...args); } finally {
      inside = false;
      if (role === 'host') { if (name !== 'writeNote') sendSoon(); } else sendMove(name, args);
    }
  };
}
function sendMove(name, args, extra) {
  const p = { n: ++count, name, args, ...extra };
  // Only the latest wording of a note matters.
  if (name === 'writeNote') pending = pending.filter(q => q.name !== 'writeNote');
  pending.push(p);
  post?.send({ t: 'act', n: p.n, name, args });
  return p;
}
/** The sealed votes are opened when a charge is signed, and only the host has them all. So a guest waits for the answer. */
async function signFromAfar([charge]) {
  const before = game.state.charges.length;
  if (game.unsealed.length || game.chargeProblem(charge)) return false;
  const { n } = sendMove('signCharge', [JSON.parse(JSON.stringify(charge))], { wait: true });
  await new Promise(done => waiting.push({ n, done }));
  return game.state.charges.length > before;
}

bus.on('at', at => {
  if (!role || !game.online || !game.me) return;
  if (role === 'host') moved(game.me, at); else post?.send({ t: 'at', ...at });
});
addEventListener('pagehide', e => { if (e.persisted) return; if (role === 'guest') post?.close(); else for (const l of lines.values()) l.line?.close(); });

function reset() {
  session++; giveUp?.(); giveUp = null;
  clearInterval(pulse); clearTimeout(retry); clearTimeout(sending); sending = null;
  if (role === 'host') { for (const l of lines.values()) l.line?.close(); post?.close(); } else post?.close();
  role = null; code = ''; started = false; status = 'open'; people = []; mine = null; chat = []; places = new Map(); post = null;
  pending = []; count = 0; lines = new Map(); fresh = true; chair = null; secret = ''; for (const w of waiting.splice(0)) w.done();
}

export const online = {
  get active() { return Boolean(role); },
  get host() { return role === 'host'; },
  get code() { return code; },
  get started() { return started; },
  /** 'open', 'lost' while a guest tries to find the host again, or 'refused'. */
  get status() { return status; },
  get people() { return people; },
  get me() { return person(mine); },
  get chat() { return chat; },
  get places() { return places; },
  here,
  /** The address that brings a friend to this table. */
  get link() { return `${location.origin}${location.pathname}#join-${code}`; },
  /** A table this browser can go back to: {code, host, started}, or null. */
  get waiting() {
    const k = kept(), good = k && (k.started ? k.role === 'guest' || k.case : Date.now() - (k.at || 0) < TABLE_KEPT_MS && (k.role === 'guest' || k.people?.length));
    return good ? { code: k.code, host: k.role === 'host', started: k.started } : null;
  },
  /** True if this tab was at that table when the page was reloaded. A phone may do that whenever another app is in front. */
  get interrupted() { try { return !role && Boolean(this.waiting) && sessionStorage.getItem(TAB_KEY) === this.waiting.code; } catch { return false; } },

  /** Starts a table. Rejects with Error('network') if the broker cannot be reached. */
  async start(name) {
    reset(); forget();
    const now = session;
    secret = newToken();
    for (let tries = 0; ; tries++) {
      const wanted = randomCode();
      try {
        const listening = await listen(wanted, answer, secret);
        if (now !== session) { listening.close(); return; }
        post = listening; startHost(wanted); break;
      } catch (error) { if (error.message !== 'taken' || tries > 3) throw error; }
    }
    mine = 0; people = [{ key: 0, name: text(name, NAME_LENGTH) || 'Host', seat: null, here: true }];
    sendRoom();
  },

  /**
   * Sits down at somebody's table. If nobody is there, onAway() is called, as by call(), and it goes on waiting until they are, or until
   * leave(). Rejects with Error('network' | 'full' | 'begun' | 'version' | 'stopped').
   */
  async join(wanted, name, { onAway } = {}) {
    const before = kept();
    if (before?.role === 'host' && before.code === wanted && this.waiting) return this.resume(); // their own invitation
    reset();
    const now = session;
    myName = text(name, NAME_LENGTH);
    token = before?.role === 'guest' && before.code === wanted && before.token ? before.token : newToken();
    code = wanted;
    try {
      const calling = call(wanted, { patient: () => now === session, onAway: times => { if (now === session) onAway?.(times); } });
      calling.then(late => { if (now !== session) late.close(); }, () => {});
      const line = await Promise.race([calling, new Promise((_, reject) => { giveUp = () => reject(new Error('stopped')); })]);
      role = 'guest';
      await new Promise((resolve, reject) => startGuest(line, resolve, reject));
    } catch (error) { if (now === session) reset(); throw error; }
  },

  /** Goes back to the table this browser was at. A guest waits there for the host, as in join(). */
  async resume(options) {
    const k = kept();
    if (!k) throw new Error('missing');
    if (k.role === 'guest') { await this.join(k.code, k.name || '', options); return; }
    reset();
    const now = session, host = k.people.find(p => p.key === 0);
    secret = k.secret || newToken();
    if (k.started) game.adopt(k.case, host.seat);
    const listening = await openPost(k.code, 60000).catch(error => { if (k.started) game.leaveOnline(); throw error; });
    if (now !== session) { listening.close(); return; }
    post = listening; mine = 0; started = k.started;
    people = k.people.map(({ key, name, seat }) => ({ key, name: text(name, NAME_LENGTH), seat, here: key === 0 }));
    for (const p of k.people) if (p.token) lines.set(p.token, { key: p.key, last: 0, line: null, heard: 0 });
    startHost(k.code); sendRoom(); changed();
  },

  /** Before the case begins: chooses a detective, or null to put them back, and a name. */
  sit(seat, name) {
    if (role === 'guest') { if (seat !== undefined) chair = null; post?.send({ t: 'seat', seat, name }); if (name !== undefined) myName = text(name, NAME_LENGTH); return; }
    const p = person(0);
    if (name !== undefined) p.name = text(name, NAME_LENGTH) || p.name;
    if (seat !== undefined) sitDown(p, seat);
    sendRoom();
  },
  /** Those who are away hold nobody up: the case begins without them. */
  get ready() { const all = people.filter(p => p.here); return all.length > 1 && all.every(p => p.seat); },
  begin() {
    if (role !== 'host' || !this.ready || started) return;
    for (const p of people.filter(q => !q.here)) remove(p);
    game.newCase(people.map(p => ({ id: p.seat, name: p.name })), { online: true });
    game.seat = person(0).seat;
    for (const p of people) p.name = game.nameOf(p.seat);
    places = new Map(); started = true;
    keep({ case: game.pack() });
    sendRoom(); sendSoon(); changed();
  },
  /** The case is over: everyone stays at the table for another. */
  again() {
    if (role !== 'host' || !started) return;
    started = false; people = people.filter(p => p.here); keepTable();
    for (const [who, l] of lines) if (!person(l.key)) { l.line?.close(); lines.delete(who); }
    sendRoom();
  },

  push() { if (role === 'host') pushed(person(0).seat); else if (role) post?.send({ t: 'push' }); },
  say(words) { if (role === 'host') spoken(person(0), words); else if (text(words, 1)) post?.send({ t: 'say', text: text(words, CHAT_LENGTH) }); },

  /** Leaves the table. The case can be gone back to unless it is over. */
  leave() {
    if (!role) { reset(); return; } // still waiting at the door
    if (role === 'guest') post?.send({ t: 'bye' });
    atTable(false);
    const over = !started || game.state.phase === 'over';
    reset();
    if (game.online) game.leaveOnline();
    if (over) forget();
  },
};
