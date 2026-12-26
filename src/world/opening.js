// What the opening does to the rooms: the clock that is still whole, the shot that breaks it, and the storm in the study.
import { audio } from '../audio.js';
import { load } from './assets.js';

const WHOLE = [1094, 135], FACE = { x: 1178, y: 236 }; // where the whole clock's picture lies on the hall, and the middle of its door
const DEPTH = { patch: -9, splinters: 5150, rain: 4850, paper: 4000 }; // paper is lit like the room, so it lies under the light
const GUST = [2.4, 4.2]; // seconds between gusts
const wait = (scene, ms) => new Promise(done => scene.time.delayedCall(ms, done));

/** Until the shot, the clock in the hall has its door. */
export async function mendClock(scene) {
  await load(scene.textures, ['bit:clock-whole']);
  if (scene.roomId !== 'hall') return;
  const broken = scene.scenery.filter(o => o.texture?.key === 'cut:hall:clock');
  broken.forEach(o => o.setVisible(false));
  const patch = scene.add.image(...WHOLE, 'bit:clock-whole').setOrigin(0).setDepth(DEPTH.patch);
  scene.scenery.push(patch);
  scene.breakClock = () => { broken.forEach(o => o.setVisible(true)); patch.setVisible(false); scene.breakClock = null; };
}

/** One shot through the study door. Every flame lies down, and most of them get up again. */
export async function shot(scene) {
  scene.lens.closeUp({ x: FACE.x, y: FACE.y + 60 }, 1.35, .04);
  await wait(scene, 550);
  audio.play('gunshot');
  scene.breakClock?.();
  scene.lens.shake(1);
  scene.lights2.flash = scene.calm ? .5 : 1; scene.tweens.add({ targets: scene.lights2, flash: 0, duration: 800 });
  const splinters = scene.add.particles(FACE.x, FACE.y, 'splinter', { speed: { min: 90, max: 420 }, angle: { min: 90, max: 230 }, gravityY: 620, rotate: { min: 0, max: 360 }, scale: { min: .5, max: 1.3 }, lifespan: { min: 500, max: 1100 }, tint: [0x8a5a2e, 0x5d3a1c, 0xcfe0ea], emitting: false }).setDepth(DEPTH.splinters);
  if (!scene.calm) splinters.explode(46);
  scene.lights2.setFlames(.08, .12);
  await wait(scene, 1400);
  scene.lights2.setFlames(.8, .7, 1.2);
  scene.player?.look(1500, 520);
  await wait(scene, 900);
  splinters.destroy();
  scene.lens.closeUp(null);
}

/** Lets the weather into the study. Returns a way to shut it out again. */
export function storm(scene) {
  const made = [], { lights2: lights, weather, lens } = scene;
  let on = true;
  audio.storm(true); weather.lightning(.85);
  if (!scene.calm) {
    made.push(scene.add.particles(0, 0, 'drop', { x: { min: 430, max: 1240 }, y: { min: 20, max: 130 }, speedX: { min: -330, max: -190 }, speedY: { min: 520, max: 900 }, lifespan: { min: 420, max: 900 }, frequency: 10, quantity: 4, rotate: 22, alpha: { start: .85, end: 0 }, scale: { min: .8, max: 1.7 }, tint: 0xbdd2ff, blendMode: scene.glow }).setDepth(DEPTH.rain));
    made.push(scene.add.particles(720, 190, 'page', { speedX: { min: -330, max: 220 }, speedY: { min: 60, max: 330 }, lifespan: { min: 1700, max: 3200 }, frequency: 520, rotate: { start: 0, end: 540 }, scaleY: { onUpdate: (p, k, t) => .25 + .75 * Math.abs(Math.cos(t * 9 + p.x * .01)) }, alpha: { start: 1, end: 0, ease: 'Quint.In' } }).setDepth(DEPTH.paper));
  }
  (async function gusts() {
    while (on && scene.roomId === 'study') {
      await wait(scene, (GUST[0] + Math.random() * (GUST[1] - GUST[0])) * 1000);
      if (!on) return;
      audio.play('gust'); lights.setFlames(.35, .18); lens.shake(.35);
      if (Math.random() < .3) weather.lightning(.5 + Math.random() * .4);
      await wait(scene, 420);
      lights.setFlames(on ? .85 : 1, .5, .3);
    }
  })();
  return () => {
    if (!on) return;
    on = false; audio.storm(false); lights.setFlames(1, .8, .5);
    made.forEach(o => { o.stop(); scene.time.delayedCall(3300, () => o.destroy()); });
  };
}
