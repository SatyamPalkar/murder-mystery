// Browser-to-browser connections. The PeerJS broker only introduces the browsers to each other; the game itself then
// travels directly between them. Nothing here knows about the game.
const LIBRARY = 'vendor/peerjs-1.5.5.min.js';
const PREFIX = 'death-at-blackmere-';
const ANSWER_MS = 15000;

let library = null;
const loadLibrary = () => library ||= new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = LIBRARY;
  script.onload = () => resolve(window.Peer);
  script.onerror = () => { library = null; reject(new Error('library')); };
  document.head.append(script);
});

/** A test can name its own broker in window.BLACKMERE_BROKER; players use the public one. */
const options = () => ({ debug: 0, ...window.BLACKMERE_BROKER });

/** Rejects with an Error whose message is 'taken', 'missing', 'network' or 'library'. */
async function register(id) {
  const Peer = await loadLibrary();
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, options()) : new Peer(options());
    const fail = message => { clearTimeout(timer); peer.destroy(); reject(new Error(message)); };
    const timer = setTimeout(() => fail('network'), ANSWER_MS);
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

/** Waits under a code for others to call. Returns {close}. `onLine(line)` is called for everyone who gets through. */
export async function listen(code, onLine) {
  const peer = await register(PREFIX + code);
  let closed = false;
  peer.on('connection', c => c.on('open', () => onLine(line(c))));
  peer.on('error', () => {}); // a caller who gave up, or the broker being away: open lines carry on without it
  peer.on('disconnected', () => { const again = () => { if (!closed && !peer.destroyed && peer.disconnected) { peer.reconnect(); setTimeout(again, 5000); } }; setTimeout(again, 1000); });
  return { close() { closed = true; peer.destroy(); } };
}

/** Calls whoever waits under a code. */
export async function call(code) {
  const peer = await register();
  return new Promise((resolve, reject) => {
    const connection = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    const fail = message => { clearTimeout(timer); peer.destroy(); reject(new Error(message)); };
    const timer = setTimeout(() => fail('network'), ANSWER_MS);
    const failed = e => fail(e.type === 'peer-unavailable' ? 'missing' : 'network');
    peer.once('error', failed);
    connection.once('open', () => {
      clearTimeout(timer);
      peer.off('error', failed);
      peer.on('error', () => {});
      const self = line(connection), { close } = self;
      self.close = () => { close(); peer.destroy(); };
      resolve(self);
    });
  });
}
