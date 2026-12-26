// Browser-to-browser connections. The PeerJS broker only introduces the browsers to each other; the game itself then
// travels directly between them. Nothing here knows about the game.
const LIBRARY = 'vendor/peerjs-1.5.5.min.js';
const PREFIX = 'death-at-blackmere-';
const ANSWER_MS = 15000, AGAIN_MS = 1500, TAKEOVER_MS = 4000;

let library = null;
const loadLibrary = () => library ||= new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = LIBRARY;
  script.onload = () => resolve(window.Peer);
  script.onerror = () => { library = null; reject(new Error('library')); };
  document.head.append(script);
});

/** A test can name its own broker in window.BLACKMERE_BROKER; players use the public one. */
const options = extra => ({ debug: 0, ...window.BLACKMERE_BROKER, ...extra });
const wait = ms => new Promise(done => setTimeout(done, ms));

/**
 * Rejects with an Error whose message is 'taken', 'missing', 'network' or 'library'. `token` is a secret of the caller's: whoever
 * knows it may have the same id again at once, even if the broker still believes the old page is there.
 */
async function register(id, token) {
  // To somebody who takes over their own id the broker says nothing at all. Hanging up frees the id, so the next call is answered.
  if (token) for (let tries = 0; tries < 2; tries++) try { return await attempt(id, token, TAKEOVER_MS); } catch (error) { if (error.message !== 'network') throw error; }
  return attempt(id, token, ANSWER_MS);
}
async function attempt(id, token, ms) {
  const Peer = await loadLibrary();
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, options(token ? { token } : {})) : new Peer(options());
    const fail = message => { clearTimeout(timer); peer.destroy(); reject(new Error(message)); };
    const timer = setTimeout(() => fail('network'), ms);
    peer.once('open', () => { clearTimeout(timer); resolve(peer); });
    peer.once('error', e => fail(e.type === 'unavailable-id' ? 'taken' : 'network'));
  });
}

/** One open line: {send(message), close(), onmessage, onclose}. */
function line(connection) {
  let shut = false;
  const end = () => { if (!shut) { shut = true; self.onclose?.(); } };
  const self = {
    onmessage: null, onclose: null,
    send(message) { if (!shut && connection.open) connection.send(message); },
    close() { const first = !shut; shut = true; if (first) connection.close(); },
  };
  connection.on('data', message => { if (!shut) self.onmessage?.(message); });
  connection.on('close', end);
  connection.on('error', end);
  return self;
}

/**
 * Waits under a code for others to call. `onLine(line)` is called for everyone who gets through. Returns {close, wake}.
 * A phone that shows another app stops this page and cuts it off from the broker without a word, so call wake() when the
 * page is looked at again: it registers afresh. The open lines carry on without the broker.
 */
export async function listen(code, onLine, token) {
  let peer = null, closed = false, timer = null;
  function use(next) {
    peer = next;
    peer.on('connection', c => c.once('open', () => { if (!closed) onLine(line(c)); }));
    peer.on('error', () => {}); // a caller who gave up, or the broker being away
    peer.on('disconnected', () => { if (peer === next) soon(1000); });
  }
  const soon = ms => { clearTimeout(timer); if (!closed) timer = setTimeout(again, ms); };
  async function again() {
    if (closed) return;
    if (peer.destroyed) {
      try { const next = await register(PREFIX + code, token); if (closed) next.destroy(); else use(next); } catch { soon(3000); }
    } else if (peer.disconnected) { peer.reconnect(); soon(5000); }
  }
  use(await register(PREFIX + code, token));
  return {
    close() { closed = true; clearTimeout(timer); peer.destroy(); },
    wake() { if (!closed && !peer.destroyed && !peer.disconnected) peer.disconnect(); soon(0); },
  };
}

/**
 * Calls whoever waits under a code. If nobody is there it rejects with 'missing', and if they do not answer with 'silent': a
 * phone that shows another app does either. But while `patient()` is true it goes on calling until somebody answers, and says
 * so with onAway(times), where `times` is how often in a row the broker knew them and they did not answer.
 */
export async function call(code, { patient = () => false, onAway } = {}) {
  let peer = await register(), away = false, silent = 0;
  for (;;) {
    try { return await dial(peer, code); } catch (error) {
      const absent = ['missing', 'silent'].includes(error.message);
      if (!patient() || !(absent || away)) { peer.destroy(); throw error; }
      away = true; silent = error.message === 'silent' ? silent + 1 : 0; onAway?.(silent);
      await wait(absent ? 300 : AGAIN_MS); // the broker itself holds a call for some seconds before it gives up
      while (patient() && (peer.destroyed || peer.disconnected)) { peer.destroy(); try { peer = await register(); } catch { await wait(AGAIN_MS * 2); } }
      if (!patient()) { peer.destroy(); throw new Error('stopped'); }
    }
  }
}

function dial(peer, code) {
  return new Promise((resolve, reject) => {
    const connection = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    if (!connection) { reject(new Error('network')); return; }
    const done = () => { clearTimeout(timer); peer.off('error', failed); peer.on('error', () => {}); };
    const fail = message => { done(); connection.close(); reject(new Error(message)); };
    const failed = e => fail(e.type === 'peer-unavailable' ? 'missing' : 'network');
    const timer = setTimeout(() => fail('silent'), ANSWER_MS);
    peer.on('error', failed);
    connection.once('open', () => {
      done();
      const self = line(connection), { close } = self;
      self.close = () => { close(); peer.destroy(); };
      resolve(self);
    });
  });
}
