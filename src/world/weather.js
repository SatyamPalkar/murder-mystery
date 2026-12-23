// Rain on the glass, lightning, dust, sparks and the fountain.
import { audio } from '../audio.js';

const DEPTH = { rain: 4900, water: 4901, air: 5150 };
const DROPS = 15;

export class Weather {
  constructor(scene, lights, shake, add) {
    this.scene = scene; this.add = add; this.lights = lights; this.shake = shake; this.calm = false; this.enabled = true;
    this.drops = []; this.extras = []; this.wait = 14;
  }

  setRoom(room) {
    this.drops.concat(this.extras).forEach(o => o.destroy());
    const image = (key, depth, tint) => this.scene.add.image(0, 0, key).setBlendMode(this.add).setDepth(depth).setTint(tint);
    this.drops = room.panes.flatMap(p => Array.from({ length: DROPS }, () => Object.assign(image('drop', DEPTH.rain, 0xa9c4ff), { pane: p, u: Math.random(), v: Math.random(), speed: .25 + Math.random() * .7, alphaMax: .2 + Math.random() * .4 })));
    this.extras = [];
    const particles = (key, config, depth) => this.extras.push(this.scene.add.particles(0, 0, key, { blendMode: this.add, ...config }).setDepth(depth));
    if (!this.calm) {
      particles('mote', { x: { min: 100, max: 1400 }, y: { min: 150, max: 900 }, speedX: { min: -7, max: 9 }, speedY: { min: -7, max: 3 }, lifespan: 9000, frequency: 420, scale: { min: .1, max: .3 }, alpha: { onUpdate: (p, k, t) => Math.sin(t * Math.PI) * .32 }, tint: 0xffe2b8, advance: 9000 }, DEPTH.air);
      for (const l of room.lights) if (l.kind === 'fire') particles('mote', { x: { min: l.f[0] - 26, max: l.f[0] + 26 }, y: l.f[1] + 10, speedX: { min: -10, max: 22 }, speedY: { min: -75, max: -30 }, lifespan: { min: 900, max: 2000 }, frequency: 150, scale: { start: .3, end: .05 }, alpha: { start: .95, end: 0 }, tint: 0xffa040 }, DEPTH.air);
    }
    this.fountain = room.fountain && { ...room.fountain, rings: [0, 1, 2].map(i => Object.assign(image('ring', DEPTH.water, 0xbfd8ff), { k: i / 3 })), beads: Array.from({ length: 12 }, () => Object.assign(image('mote', DEPTH.water, 0xdcebff), { k: Math.random() })) };
    if (this.fountain) this.extras.push(...this.fountain.rings, ...this.fountain.beads);
    this.scene.tweens.killTweensOf(this.lights); this.lights.flash = 0;
  }

  /** One soft swell of light and one fainter echo of it: never a strobe. Thunder follows by distance. */
  lightning(near = .5, thunder = true) {
    const peak = (this.calm ? .3 : .55 + .45 * near), t = this.scene.tweens;
    t.killTweensOf(this.lights, 'flash');
    t.chain({ targets: this.lights, tweens: this.calm
      ? [{ flash: peak, duration: 350, ease: 'Sine.Out' }, { flash: 0, duration: 1100, ease: 'Sine.In' }]
      : [{ flash: peak, duration: 70, ease: 'Quad.Out' }, { flash: peak * .3, duration: 260 }, { flash: peak * .55, duration: 120 }, { flash: 0, duration: 900, ease: 'Quad.Out' }] });
    if (thunder) this.scene.time.delayedCall((1 - near) * 2600 + 120, () => { audio.play('thunder', { near }); if (near > .6) this.shake(near); });
  }

  update(dt) {
    for (const d of this.drops) {
      d.v += d.speed * dt * (.4 + .6 * Math.abs(Math.sin(d.v * 9 + d.u * 40)));
      if (d.v > 1) { d.v = 0; d.u = Math.random(); }
      const [ax, ay, bx, by, cx, cy, ex, ey] = d.pane, top = [ax + (bx - ax) * d.u, ay + (by - ay) * d.u], low = [ex + (cx - ex) * d.u, ey + (cy - ey) * d.u];
      d.setPosition(top[0] + (low[0] - top[0]) * d.v, top[1] + (low[1] - top[1]) * d.v).setRotation(Math.atan2(low[1] - top[1], low[0] - top[0]) - Math.PI / 2).setAlpha(d.alphaMax * Math.sin(Math.min(1, d.v * 1.05) * Math.PI) * (1 + this.lights.flash)).setScale(.55, .5 + d.speed * .5);
    }
    if (this.fountain) {
      const { pour: [a, b], pool, rings, beads } = this.fountain;
      for (const r of rings) { r.k = (r.k + dt * .32) % 1; r.setPosition(pool[0], pool[1]).setScale(.18 + r.k * .85).setAlpha(.5 * (1 - r.k) * Math.min(1, r.k * 6)); }
      for (const m of beads) { m.k = (m.k + dt * 1.5) % 1; const u = m.k * m.k; m.setPosition(a[0] + (b[0] - a[0]) * (1.6 * m.k - .6 * u), a[1] + (b[1] - a[1]) * u).setScale(.35, .7).setAlpha(.5 * Math.sin(m.k * Math.PI)); }
    }
    this.wait -= dt;
    if (this.wait < 0) { this.wait = 20 + Math.random() * 32; if (this.enabled) this.lightning(.2 + Math.random() * .65); }
  }
}
