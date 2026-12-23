// One light map for the whole room, a quarter of its size: dark first, then every flame, window and lantern added,
// then multiplied over the room and the people in it together, so both are lit by the same thing.
import { WORLD_W, WORLD_H } from './rooms.js';

const SMALL = 4;
const AMBIENT = 1.42;    // how dark the whole house is
const DEPTH = { map: 5000, glow: 5100 };
const COLOUR = { candle: 0xffb469, lamp: 0xffbf70, fire: 0xff8f40, glow: 0xffb766, lantern: 0xffc583, moon: 0x86a9ff };
const HEARTH = [[-22, 14, 1.25], [-9, 4, 1.7], [5, -4, 1.9], [17, 6, 1.5], [28, 18, 1.1]]; // flames in a fireplace: where, and how big
const HALO = { candle: .2, lamp: .22, fire: .26, glow: 0 };

export class Lights {
  constructor(scene, add) {
    this.scene = scene; this.add = add;
    this.map = scene.add.renderTexture(0, 0, WORLD_W / SMALL, WORLD_H / SMALL).setOrigin(0).setScale(SMALL).setBlendMode('MULTIPLY').setDepth(DEPTH.map);
    this.brush = scene.make.image({ key: 'glow' }, false).setBlendMode(this.add);
    this.flames = []; this.halos = []; this.sky = []; this.list = []; this.moon = [];
    this.level = 1;   // of everything, including the dark
    this.flash = 0;   // lightning, 0 to 1
    this.calm = false;
  }

  setRoom(room) {
    [...this.flames, ...this.halos, ...this.sky].forEach(o => o.destroy());
    this.ambient = room.ambient; this.moon = room.moon; this.flames = []; this.halos = [];
    // Lightning is brighter than the painting itself, so it is also laid over the windows and where they fall.
    this.sky = room.moon.map(([x, y, rx, ry]) => this.#add('glow', x, y, 0x9dbcff).setScale(rx / 100, ry / 100).setAlpha(0));
    this.list = room.lights.map(({ kind = 'candle', f, r }) => {
      const n = f.length / 2, mean = o => { let s = 0; for (let i = o; i < f.length; i += 2) s += f[i]; return s / n; };
      const light = { kind, x: mean(0), y: mean(1), r, power: 1, seed: Math.random() * 100, now: 1 };
      // Where the light seems to stand on the floor, for the shadows it throws.
      light.floorY = light.y + (kind === 'fire' ? 60 : 130);
      if (HALO[kind]) { light.halo = this.#add('glow', light.x, light.y, COLOUR[kind]).setScale(r / 330); this.halos.push(light.halo); }
      if (kind === 'fire') for (const [dx, dy, size] of HEARTH) this.flames.push(Object.assign(this.#add('flame', light.x + dx, light.y + dy, 0xffa040), { light, size, seed: Math.random() * 100 }));
      if (kind === 'candle') for (let i = 0; i < f.length; i += 2) this.flames.push(Object.assign(this.#add('flame', f[i], f[i + 1], 0xffd9a0), { light, seed: Math.random() * 100 }));
      return light;
    });
  }
  #add(key, x, y, tint) { return this.scene.add.image(x, y, key).setBlendMode(this.add).setTint(tint).setDepth(DEPTH.glow); }

  /** Put out or relight every flame, one after another. */
  setFlames(power, seconds, spread = 0) {
    this.list.forEach((l, i) => this.scene.tweens.add({ targets: l, power, duration: seconds * 1000, delay: spread * 1000 * i / this.list.length, ease: 'Sine.InOut' }));
  }

  /** The light that throws somebody's shadow: the strongest at their feet. Returns {x, y, amount}. */
  strongest(x, y, lanterns, own) {
    let best = { x, y: y - 100, amount: .12 };
    const weigh = (lx, ly, r, power) => { const d = Math.hypot(lx - x, (ly - y) * 1.3), amount = power * Math.max(0, 1 - d / (r * 1.5)); if (amount > best.amount) best = { x: lx, y: ly, amount }; };
    for (const l of this.list) weigh(l.x, l.floorY, l.r, l.now);
    for (const l of lanterns) if (l !== own) weigh(l.floorX, l.floorY, l.r, l.power * .9);
    return best;
  }

  update(t, lanterns) {
    const shake = this.calm ? .25 : 1, wave = s => (Math.sin(t * 7.3 + s) * .4 + Math.sin(t * 12.7 + s * 2.1) * .35 + Math.sin(t * 2.1 + s * 3.7) * .5) * shake;
    const b = this.brush, dark = this.level * AMBIENT * (1 + this.flash * .8), mix = this.ambient.map((c, i) => Math.min(255, Math.round(c * dark * (i === 2 ? 1 + this.flash * .35 : 1))));
    this.map.fill((mix[0] << 16) | (mix[1] << 8) | mix[2], 1);
    this.map.beginDraw();
    const paint = (x, y, rx, ry, tint, a) => { if (a > .004) this.map.batchDraw(b.setTint(tint).setAlpha(Math.min(1, a)).setScale(rx / 128 / SMALL, ry / 128 / SMALL), x / SMALL, y / SMALL); };
    for (const [x, y, rx, ry, a] of this.moon) paint(x, y, rx * (1 + this.flash * .5), ry * (1 + this.flash * .5), COLOUR.moon, a * (.35 + .65 * this.level) + this.flash * .75);
    for (const l of this.list) {
      l.now = l.power * (l.kind === 'glow' ? 1 : 1 + wave(l.seed) * (l.kind === 'fire' ? .11 : .055));
      paint(l.x, l.y + l.r * .16, l.r * (.94 + .06 * l.now), l.r * (.94 + .06 * l.now), COLOUR[l.kind], (l.kind === 'fire' ? .95 : .72) * l.now);
      l.halo?.setAlpha(HALO[l.kind] * l.now);
    }
    for (const l of lanterns) { const k = l.power * (1 + wave(l.seed) * .035); paint(l.x, l.y, l.r, l.r * .8, COLOUR.lantern, k * .8); paint(l.x, l.y + 20, l.r * .5, l.r * .36, COLOUR.lantern, k * .45); }
    this.map.endDraw();
    for (const s of this.sky) s.setAlpha(this.flash * .5);
    for (const f of this.flames) { const w = wave(f.seed), k = f.size || .62; f.setAlpha(f.light.power * (.5 + w * (f.size ? .3 : .13))).setScale(k * (1 + w * .08), k * (1 + wave(f.seed + 9) * (f.size ? .3 : .16))).setAngle(this.calm ? 0 : Math.sin(t * 3.1 + f.seed) * 4); }
  }
}
