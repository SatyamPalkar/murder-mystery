// A case played on several screens. The browser that started it is the host and keeps the true state. Everyone else has a
// copy: what a player does happens on their own screen at once and is sent to the host, whose answer replaces the copy,
// with anything the host has not seen yet done again on top.
//
// Guest to host: hello, seat, act, at, say, here. Host to guest: room, case, at, say, no, here.
// Everything that arrives is checked before use: it comes from somebody else's browser.
import { game } from '../case.js';
import { bus } from '../bus.js';
import { listen, call } from './link.js';

const KEEP_KEY = 'blackmere-online-v1';
const VERSION = 1;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE_LENGTH = 5;
const PULSE_MS = 2000, GONE_MS = 11000;
const SEND_MS = 30;
const CHAT_KEPT = 100, CHAT_LENGTH = 240, NAME_LENGTH = 14, TABLE = 4;

/** What a player may do to the case, and whether it is allowed for them. The first argument of `own` calls is a detective. */
const own = (me, id) => id === me;
const COMMANDS = {
  finishIntro: null, finishRules: null, readLetters: own, enterRoom: null, finishEvent: null, seenVerdict: null, turnEndingPage: null,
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

const text = (value, length) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, length);
const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), n => LETTERS[n % LETTERS.length]).join('');
const person = key => people.find(p => p.key === key);
const here = seat => people.some(p => p.seat === seat && p.here);
const tell = () => bus.emit('online');
const changed = () => bus.emit('online:case');

export const cleanCode = value => String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

// ------------------------------------------------------------------------------------------------- what is kept

function kept() {
  try { const k = JSON.parse(localStorage.getItem(KEEP_KEY)); return k?.v === VERSION && cleanCode(k.code) === k.code ? k : null; } catch { return null; }
}
function keep(patch) {
  try { localStorage.setItem(KEEP_KEY, JSON.stringify({ v: VERSION, ...kept(), ...patch })); } catch { /* it can still be played, but not come back to */ }
}
function forget() { try { localStorage.removeItem(KEEP_KEY); } catch { /* nothing was kept */ } }
const keepTable = () => keep({ role: 'host', code, started, people: people.map(({ key, name, seat }) => ({ key, name, seat, token: tokenOf(key) })) });
const tokenOf = key => [...lines].find(([, l]) => l.key === key)?.[0] || null;

// ------------------------------------------------------------------------------------------------- the host

function startHost(newCode) {
  role = 'host'; code = newCode; status = 'open';
  game.keep = state => { if (started) keep({ case: state }); };
  clearInterval(pulse);
  pulse = setInterval(() => {
    for (const l of lines.values()) if (l.line) { l.line.send({ t: 'here' }); if (Date.now() - l.heard > GONE_MS) hangUp(l); }
  }, PULSE_MS);
}

/** Listens under the code. After a reload the broker may still believe the old page is there, so it is asked again. */
async function openPost(wanted, patience) {
  const until = Date.now() + patience;
  for (;;) {
    try { return await listen(wanted, answer); } catch (error) {
      if (error.message !== 'taken' || Date.now() > until) throw error;
      await new Promise(done => setTimeout(done, 2500));
    }
  }
}

function hangUp(l) {
  l.line?.close(); l.line = null;
  const p = person(l.key);
  if (!p) return;
  if (started) p.here = false;
  else { people = people.filter(q => q !== p); lines.delete(tokenOf(p.key)); }
  sendRoom();
}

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
    if (seat !== undefined && !people.some(q => q !== p && q.seat && q.seat === wanted)) p.seat = wanted;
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
  say(l, m) { const p = person(l.key); if (p) spoken(p, m.text); },
};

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
      keep({ role: 'guest', code, started, token });
      if (!settled) { settled = true; resolve(); }
      tell();
    } else if (m.t === 'case') takeCase(m);
    else if (m.t === 'at') { const at = cleanPlace(m); if (at && game.detective(m.seat)) places.set(m.seat, at); }
    else if (m.t === 'say') hear({ key: Number(m.key), seat: game.detective(m.seat) ? m.seat : null, name: text(m.name, NAME_LENGTH), text: text(m.text, CHAT_LENGTH) });
  };
  line.send({ t: 'hello', v: VERSION, token, name: myName });
  clearInterval(pulse);
  pulse = setInterval(() => { post?.send({ t: 'here' }); if (post && Date.now() - since > GONE_MS) { post.close(); lost(); } }, PULSE_MS);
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
  post = null; status = 'lost'; tell();
  const now = session;
  clearTimeout(retry);
  const again = async (delay = 1500) => {
    if (now !== session) return;
    try { const line = await call(code); if (now !== session) { line.close(); return; } fresh = true; await new Promise((resolve, reject) => startGuest(line, resolve, reject)); }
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
addEventListener('pagehide', () => { if (role === 'guest') post?.close(); else for (const l of lines.values()) l.line?.close(); });

function reset() {
  session++;
  clearInterval(pulse); clearTimeout(retry); clearTimeout(sending); sending = null;
  if (role === 'host') { for (const l of lines.values()) l.line?.close(); post?.close(); } else post?.close();
  role = null; code = ''; started = false; status = 'open'; people = []; mine = null; chat = []; places = new Map(); post = null;
  pending = []; count = 0; lines = new Map(); fresh = true; for (const w of waiting.splice(0)) w.done();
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
  /** A case this browser can go back to: {code, host}, or null. */
  get waiting() { const k = kept(); return k?.started && (k.role === 'guest' || k.case) ? { code: k.code, host: k.role === 'host' } : null; },

  /** Starts a table. Rejects with Error('network') if the broker cannot be reached. */
  async start(name) {
    reset(); forget();
    const now = session;
    for (let tries = 0; ; tries++) {
      const wanted = randomCode();
      try {
        const listening = await listen(wanted, answer);
        if (now !== session) { listening.close(); return; }
        post = listening; startHost(wanted); break;
      } catch (error) { if (error.message !== 'taken' || tries > 3) throw error; }
    }
    mine = 0; people = [{ key: 0, name: text(name, NAME_LENGTH) || 'Host', seat: null, here: true }];
    sendRoom();
  },

  /** Sits down at somebody's table. Rejects with Error('missing' | 'network' | 'full' | 'begun' | 'version'). */
  async join(wanted, name) {
    const before = kept();
    reset();
    const now = session;
    myName = text(name, NAME_LENGTH);
    token = before?.role === 'guest' && before.code === wanted && before.token ? before.token : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    code = wanted;
    try {
      const line = await call(wanted);
      if (now !== session) { line.close(); return; }
      role = 'guest';
      await new Promise((resolve, reject) => startGuest(line, resolve, reject));
    } catch (error) { if (now === session) reset(); throw error; }
  },

  /** Goes back to the case this browser was in. */
  async resume() {
    const k = kept();
    if (!k) throw new Error('missing');
    if (k.role === 'guest') { await this.join(k.code, ''); return; }
    reset();
    const now = session, host = k.people.find(p => p.key === 0);
    game.adopt(k.case, host.seat);
    const listening = await openPost(k.code, 60000).catch(error => { game.leaveOnline(); throw error; });
    if (now !== session) { listening.close(); return; }
    post = listening; mine = 0; started = true;
    people = k.people.map(({ key, name, seat }) => ({ key, name: text(name, NAME_LENGTH), seat, here: key === 0 }));
    for (const p of k.people) if (p.token) lines.set(p.token, { key: p.key, last: 0, line: null, heard: 0 });
    startHost(k.code); sendRoom(); changed();
  },

  /** Before the case begins: chooses a detective, or null to put them back, and a name. */
  sit(seat, name) {
    if (role === 'guest') { post?.send({ t: 'seat', seat, name }); if (name !== undefined) myName = text(name, NAME_LENGTH); return; }
    const p = person(0);
    if (name !== undefined) p.name = text(name, NAME_LENGTH) || p.name;
    if (seat !== undefined && !people.some(q => q !== p && q.seat && q.seat === seat)) p.seat = seat;
    sendRoom();
  },
  get ready() { return people.length > 1 && people.every(p => p.seat); },
  begin() {
    if (role !== 'host' || !this.ready || started) return;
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
    started = false; people = people.filter(p => p.here);
    for (const [who, l] of lines) if (!person(l.key)) { l.line?.close(); lines.delete(who); }
    sendRoom();
  },

  say(words) { if (role === 'host') spoken(person(0), words); else if (text(words, 1)) post?.send({ t: 'say', text: text(words, CHAT_LENGTH) }); },

  /** Leaves the table. The case can be gone back to unless it is over. */
  leave() {
    const over = !started || game.state.phase === 'over';
    reset();
    if (game.online) game.leaveOnline();
    if (over) forget();
  },
};
