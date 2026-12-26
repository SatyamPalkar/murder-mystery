// What the screens may ask of the world. The contract is in design/tech.md.
import { bus } from '../bus.js';
import { audio } from '../audio.js';
import { game } from '../case.js';
import { WorldScene } from './scene.js';
import { load, onProgress } from './assets.js';
import { stage } from './stage.js';
import { mendClock, shot, storm } from './opening.js';

const { Phaser } = window;
const MAX_RATIO = 2, LEAST_RATIO = 1.5;
const SLOW = 26, SMOOTH = 50; // pictures a second. A phone that saves its battery draws 30, and is not slow
const PLACE_KEY = 'blackmere-remake-place'; // where the detective stood, on this device alone
const EASY_FPS = 20; // behind a large living face
let scene = null, phaser = null, quality = 1, easy = false, ready;

const ratio = () => Math.max(1, Math.min(MAX_RATIO, window.devicePixelRatio || 1) * quality);
function fit() {
  const box = document.getElementById('game'), w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight), r = ratio();
  phaser.scale.resize(Math.round(w * r), Math.round(h * r));
  Object.assign(phaser.canvas.style, { width: `${w}px`, height: `${h}px` }); phaser.scale.refresh(); // Phaser then measures the canvas, to place taps
  scene?.lens?.resize(r);
}

/** A slow machine draws fewer pixels rather than fewer frames. */
function watchSpeed() {
  let slow = 0, good = 0, raised = false;
  setInterval(() => {
    if (document.hidden || !scene?.room || easy) return;
    const fps = phaser.loop.actualFps; slow = fps < SLOW ? slow + 1 : 0; good = fps > SMOOTH ? good + 1 : 0;
    if (slow >= 3 && ratio() * .75 >= LEAST_RATIO) { slow = 0; quality *= .75; fit(); }
    else if (good >= 20 && quality < 1 && !raised) { raised = true; quality = 1; fit(); } // once: it may have been a slow moment, not a slow machine
  }, 1000);
}

/** Remembers where the detective stands, so that going on with a case starts there and not at the door. */
function keepPlace() {
  const keep = () => { const p = scene?.player; if (!p || scene.busy || scene.gathered || scene.script) return; try { localStorage.setItem(PLACE_KEY, JSON.stringify({ room: scene.roomId, x: Math.round(p.x), y: Math.round(p.y), view: p.wanted })); } catch { /* it is only a convenience */ } };
  setInterval(() => { if (!document.hidden && scene?.controls && !scene.player?.walking) keep(); }, 2000);
  window.addEventListener('pagehide', keep);
}
function placeIn(roomId) {
  if (!game.beenTo(roomId)) return null; // a new case begins at the door
  try { const at = JSON.parse(localStorage.getItem(PLACE_KEY)); return at?.room === roomId && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : null; } catch { return null; }
}

/** Start the engine and fetch what the first room needs. Emits `progress` (0 to 1), then `ready`. */
export function boot() {
  onProgress(value => bus.emit('progress', value));
  ready = new Promise(done => {
    phaser = new Phaser.Game({
      type: Phaser.AUTO, parent: 'game', backgroundColor: '#05060a', banner: false, disableContextMenu: true,
      scale: { mode: Phaser.Scale.NONE, width: 640, height: 400 }, input: { keyboard: false }, audio: { noAudio: true },
      render: { antialias: true, powerPreference: 'high-performance' },
      callbacks: { postBoot: g => { scene = new WorldScene(); g.scene.add('world', scene, true); g.events.once('poststep', done); } },
    });
  }).then(async () => {
    fit(); new ResizeObserver(fit).observe(document.getElementById('game')); watchSpeed(); keepPlace();
    await load(scene.textures, ['sheet:props', 'room:hall', 'room:cloakroom', 'sheet:ash']);
    scene.lens.wish = game.settings.zoom; bus.on('zoomed', zoom => game.setSettings({ zoom }));
    bus.emit('ready');
  });
  return ready;
}

export const world = {
  /** Put the party in a room, with the camera and controls on the active detective. `script` and `at`: the opening, see scene.js. */
  async start(roomId, detectiveId, { script = null, at = null } = {}) {
    await ready; scene.script = script; scene.silenced = false; scene.before = null; scene.everyone = false; scene.setParty(detectiveId); scene.setControls(false);
    await scene.enter(roomId, null, { at: at || (script ? null : placeIn(roomId)) }); scene.setControls(true);
  },
  /** The opening: what lies in the room and who is in it, or null to hand it back to the case. */
  play(script) { scene.play(script); },
  /** The view goes to a place in the room for so many seconds, or until somebody taps. */
  look(at, seconds) { scene?.lens?.lookAt(at, seconds); scene?.player?.look(...at); },
  mendClock: () => mendClock(scene).catch(scene.recover),
  shot: () => shot(scene),
  storm: () => storm(scene),
  /** How far the detective is from a place in the room. */
  away([x, y]) { const p = scene?.player; return p ? Math.hypot(p.x - x, p.y - y) : Infinity; },
  pause() { scene?.setControls(false); },
  resume() { if (scene?.room) scene.setControls(true); },
  goTo(roomId) { return scene.enter(roomId, scene.roomId).catch(scene.recover); },
  /** The turn passes: another detective takes the lead where they stand. */
  setDetective(id) {
    if (!scene?.room || scene.party[0] === id) return;
    if (!scene.actors.has(id)) { scene.setParty(id); scene.enter(scene.roomId, null); return; }
    scene.player.halt(); scene.setParty(id); scene.trail = []; scene.setNear(null);
  },
  refresh() { scene?.refresh(); },
  stage(eventId) { return scene ? stage(scene, eventId) : Promise.resolve(); },
  closeUp(id) { if (scene?.room) scene.closeUp(id); },
  /** Call all the guests and detectives into the hall, facing one another. Resolves when they are in view. Controls stay off until disperse(). */
  async gather() { await ready; if (!scene.room) scene.setParty(game.active); await scene.gather().catch(scene.recover); },
  /** Undo gather(): everybody is back where they stood. */
  async disperse() { await ready; await scene.disperse().catch(scene.recover); },
  /** How near the player keeps the view, 0 to 1. */
  get nearness() { return scene?.lens?.nearness ?? 0; },
  set nearness(v) { if (scene?.lens) { scene.lens.nearness = v; game.setSettings({ zoom: scene.lens.wish }); } },
  /** Draws the room less often, while somebody is drawn large in front of it. */
  ease(on) { if (!phaser || easy === on) return; easy = on; const { loop } = phaser; loop.sleep(); loop.hasFpsLimit = on; loop._limitRate = 1000 / EASY_FPS; loop.wake(true); },
  /** Online: is the detective between rooms just now? */
  get moving() { return Boolean(scene?.busy); },
  /** Online: a friend says something. */
  speech(id, words) { scene?.speech(id, words); },
  /** A guest says something to nobody, over their head, for so many seconds. */
  mutter(id, words, seconds) { scene?.mutter(id, words, seconds); },
  interact() { if (scene?.controls) scene.interact(); },
  /** For tests. */
  get scene() { return scene; },
};
