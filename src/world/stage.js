// Short staged moments: camera, light and sound. Each takes the scene and the event, and resolves when it is over.
// The words are shown by the screens afterwards; where guests end up is read from the case by refresh().
import { events } from '../data/story.js';
import { audio } from '../audio.js';

const wait = (scene, ms) => new Promise(done => scene.time.delayedCall(ms, done));
const dim = (scene, level, ms) => new Promise(done => scene.tweens.add({ targets: scene.lights2, level, duration: ms, ease: 'Sine.InOut', onComplete: done }));
const lean = (scene, x, y, k) => scene.lens.closeUp({ x, y }, k, .06);
const arrivals = (scene, event) => event.effects.moves.filter(m => m.room === scene.roomId && !scene.actors.has(m.guest));

const scenes = {
  // Every flame in the house lies down, somebody hums in the dark, and the flames stand up one by one.
  async ev_lights(scene) {
    const { lights2: lights, weather } = scene;
    weather.lightning(1); await wait(scene, 420);
    lights.setFlames(.02, .3); dim(scene, .2, 350); await wait(scene, 1500);
    audio.play('hum'); await wait(scene, 3000);
    lights.setFlames(1, .6, 1.4); dim(scene, 1, 1900); await wait(scene, 2100);
  },

  async ev_silence(scene, event) {
    const { at } = scene.room.clues.gramophone;
    lean(scene, at[0] - 40, at[1] + 90, 1.55); await wait(scene, 1500);
    audio.duck(.25); await wait(scene, 500); audio.play('cough'); await wait(scene, 1000); // the record bows out, so that both are heard
    scene.silenced = true; audio.play('needle'); audio.setRecord(false); audio.duck(false); dim(scene, .72, 700); await wait(scene, 1900);
    for (const m of arrivals(scene, event)) await scene.bringIn(m.guest, m);
    scene.lens.closeUp(null); dim(scene, 1, 1400); await wait(scene, 1800);
  },

  async ev_carbon(scene, event) {
    for (const m of arrivals(scene, event)) { await scene.bringIn(m.guest, m); const a = scene.actors.get(m.guest); a.halt(); a.x = m.x; a.y = m.y; a.view0 = 'left'; a.face('left'); }
    const fire = scene.lights2.list.find(l => l.kind === 'fire');
    lean(scene, 320, 690, 1.5); await wait(scene, 900);
    scene.tweens.add({ targets: fire, power: 1.5, duration: 260, yoyo: true, hold: 200 }); audio.play('paper'); await wait(scene, 1500);
    scene.lens.closeUp(null); await wait(scene, 500);
  },

  async ev_terrace(scene) {
    const felix = scene.actors.get('felix');
    if (felix) { felix.view0 = 'right'; await new Promise(done => { felix.follow(scene.nav.path(felix, { x: 1352, y: 494 }), done); lean(scene, 1290, 430, 1.4); }); felix.face('right'); }
    await wait(scene, 500); scene.weather.lightning(.55); await wait(scene, 1700);
    scene.lens.closeUp(null); await wait(scene, 400);
  },

  // The ledger falls open: a flash, and every flame ducks.
  async interrupt({ lights2: lights, weather }) { weather.lightning(1, false); lights.setFlames(.25, .12); await wait(weather.scene, 450); lights.setFlames(1, .9, .4); await wait(weather.scene, 900); },
  // The opening, for screens that want it played in the room.
  async shot(scene) { audio.play('gunshot'); scene.lights2.flash = 1; scene.tweens.add({ targets: scene.lights2, flash: 0, duration: 700 }); scene.lens.shake(1); await wait(scene, 1300); },
  async door(scene) { for (const k of [.5, .6, 1]) { audio.play('gavel'); scene.lens.shake(k); await wait(scene, 650); } audio.play('door'); await wait(scene, 500); },
};

export async function stage(scene, id) {
  const event = events.find(e => e.id === id);
  if (!scenes[id] || !scene.room) return;
  scene.staging = true; const wanted = scene.wanted; scene.setControls(false); scene.wanted = wanted;
  try { await scenes[id](scene, event); } finally { scene.lights2.level = 1; scene.lights2.list.forEach(l => { l.power = 1; }); scene.lens.closeUp(null); scene.staging = false; scene.setControls(scene.wanted); }
}
