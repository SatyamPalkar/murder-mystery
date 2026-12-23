// What the screens may ask of the world. The contract is in design/tech.md.
import { bus } from '../bus.js';
import { audio } from '../audio.js';
import { game } from '../case.js';
import { WorldScene } from './scene.js';
import { load, onProgress } from './assets.js';
import { stage } from './stage.js';

const { Phaser } = window;
const MAX_RATIO = 2;
let scene = null, phaser = null, quality = 1, ready;

const ratio = () => Math.max(1, Math.min(MAX_RATIO, window.devicePixelRatio || 1) * quality);
function fit() {
  const box = document.getElementById('game'), w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight), r = ratio();
  phaser.scale.resize(Math.round(w * r), Math.round(h * r));
  Object.assign(phaser.canvas.style, { width: `${w}px`, height: `${h}px` }); phaser.scale.refresh(); // Phaser then measures the canvas, to place taps
  scene?.lens?.resize(r);
}

/** A slow machine draws fewer pixels rather than fewer frames. */
function watchSpeed() {
  let slow = 0;
  setInterval(() => { if (document.hidden || !scene?.room || ratio() <= 1) return; slow = phaser.loop.actualFps < 42 ? slow + 1 : 0; if (slow >= 3) { slow = 0; quality *= .75; fit(); } }, 1000);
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
    fit(); new ResizeObserver(fit).observe(document.getElementById('game')); watchSpeed();
    await load(scene.textures, ['sheet:props', 'room:hall', 'room:cloakroom', 'sheet:ash']);
    scene.lens.wish = game.settings.zoom; bus.on('zoomed', zoom => game.setSettings({ zoom }));
    bus.emit('ready');
  });
  return ready;
}

export const world = {
  /** Put the party in a room, with the camera and controls on the active detective. */
  async start(roomId, detectiveId) {
    await ready; scene.silenced = false; scene.before = null; scene.everyone = false; scene.setParty(detectiveId); scene.setControls(false);
    await scene.enter(roomId, null); scene.setControls(true);
  },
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
  /** Online: is the detective between rooms just now? */
  get moving() { return Boolean(scene?.busy); },
  /** Online: a friend says something. */
  speech(id, words) { scene?.speech(id, words); },
  interact() { if (scene?.controls) scene.interact(); },
  /** For tests. */
  get scene() { return scene; },
};
