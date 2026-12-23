// A person on the floor: where they are, which way they face, and which baked frame shows it.
import { atlas, SCALE, WALK, IDLE, IDLE_SIDE } from '../../art/sprites/atlas.js';

const HEIGHT = 1.09;            // room pixels per figure unit in the middle of a room: an adult is about 190 px tall
const FORESHORTEN = .78;        // the floor is seen from above, so a step up or down the screen covers less of it
const CADENCE = 2.1;            // walk cycles a second at full speed
const PAINT = 0xeee4da;          // takes the edge off clean colours so that people sit in the painting
const IDLE_SECONDS = 4.6;
const TURN = .07;               // seconds spent side-on when somebody turns right round
const LAMP = { front: [30, 78], back: [-30, 78], left: [-13, 78], right: [10, 80] };   // the lantern, in figure units from the feet
const OPPOSITE = { front: 'back', back: 'front', left: 'right', right: 'left' };

export const depthScale = y => .93 + .14 * Math.max(0, Math.min(1, (y - 100) / 850));

export class Actor {
  constructor(scene, id, { x, y, view = 'front' }) {
    const key = `sheet:${id}`;
    this.scene = scene; this.id = id; this.x = x; this.y = y; this.view = this.wanted = view;
    this.vx = this.vy = 0; this.phase = 0; this.idle = Math.random(); this.turn = 0; this.blinkIn = 1 + Math.random() * 4; this.path = null; this.arrived = null; this.stuck = 0;
    this.pace = atlas[id].pace * HEIGHT;
    this.speed = Math.max(120, Math.min(176, this.pace * CADENCE));
    this.shade = scene.add.image(x, y, 'shade').setOrigin(28 / 192, .5);
    // The lantern's light on the boards, under everybody's feet.
    this.pool = scene.add.image(x, y, 'glow').setBlendMode(scene.glow).setTint(0xffa850).setDepth(-2.5).setAlpha(0);
    this.body = scene.add.sprite(x, y, key, `${view}-idle-0`).setOrigin(.5, 182 / 194);
    this.lids = scene.add.sprite(x, y, key, 'blink-0').setOrigin(.5, 182 / 194).setVisible(false);
    this.lantern = { x, y, floorX: x, floorY: y, r: 400, power: 0, seed: Math.random() * 50 };
    this.veil = 1;      // fades people a panel would cut in half
    this.still = false; // reduced motion
  }
  destroy() { this.scene.tweens.killTweensOf(this); [this.shade, this.pool, this.body, this.lids].forEach(o => o.destroy()); }
  set alpha(a) { this.fade = a; } get alpha() { return this.fade ?? 1; }
  get shown() { return this.alpha * this.veil; }
  /** The space this person takes up in the picture. */
  get box() { const k = HEIGHT * depthScale(this.y); return [this.x - 34 * k, this.y - 172 * k, this.x + 34 * k, this.y + 8 * k]; }
  get moving() { return Math.hypot(this.vx, this.vy) > 14; }

  face(view) { this.wanted = view; }
  /** Turn towards a point. People prefer to show their face, so they turn their back only to something well above them. */
  look(x, y, always = true) {
    const dx = x - this.x, dy = (y - this.y) * 1.2;
    this.face(Math.abs(dx) > Math.abs(dy) * .8 ? (dx < 0 ? 'left' : 'right') : dy > 0 ? 'front' : always ? 'back' : dx < 0 ? 'left' : 'right');
  }

  /** Walk along points; `arrived(ok)` is called once, with false if something stopped the walk. */
  follow(path, arrived = null) { this.halt(); this.path = path?.length ? path.slice() : null; this.arrived = arrived; this.stuck = 0; if (!this.path) this.#finish(Boolean(path)); }
  halt() { this.path = null; this.#finish(false); }
  #finish(ok) { const f = this.arrived; this.arrived = null; f?.(ok); }

  /** Where the path wants to go now, as a unit vector scaled by how fast. */
  steer() {
    while (this.path) {
      const [p] = this.path, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy), last = this.path.length === 1;
      if (d < (last ? 4 : 12)) { this.path.shift(); if (this.path.length) continue; this.path = null; this.vx *= .3; this.vy *= .3; this.#finish(true); break; }
      const k = last ? Math.min(1, .3 + d / 50) : 1;
      return [dx / d * k, dy / d * k];
    }
    return [0, 0];
  }

  /** ix, iy: wanted direction, at most 1 long. move(actor, dx, dy) returns where the feet really end up. */
  update(dt, ix, iy, move) {
    const ease = 1 - Math.exp(-dt * (ix || iy ? 9 : 14)), top = this.speed * depthScale(this.y);
    this.vx += (ix * top - this.vx) * ease; this.vy += (iy * top * FORESHORTEN - this.vy) * ease;
    if (!ix && !iy && Math.hypot(this.vx, this.vy) < 6) this.vx = this.vy = 0;
    const fromX = this.x, fromY = this.y;
    if (this.vx || this.vy) ({ x: this.x, y: this.y } = move(this, this.vx * dt, this.vy * dt));
    const dx = this.x - fromX, dy = this.y - fromY, gone = Math.hypot(dx, dy / FORESHORTEN);
    if (this.path) { this.stuck = gone < top * dt * .15 ? this.stuck + dt : 0; if (this.stuck > .7) this.halt(); }
    if (this.moving) {
      const ax = Math.abs(this.vx), ay = Math.abs(this.vy), side = this.wanted === 'left' || this.wanted === 'right';
      this.wanted = ax > ay * (side ? .75 : 1.15) ? (this.vx < 0 ? 'left' : 'right') : this.vy < 0 ? 'back' : 'front';
    }
    this.walking = this.moving && gone > top * dt * .12;
    const before = Math.floor(this.phase * 2);
    if (this.walking) this.phase = (this.phase + gone / (this.pace * depthScale(this.y))) % 1;
    this.stepped = this.walking && Math.floor(this.phase * 2) !== before;
    this.#turn(dt); this.#pose(dt);
  }

  #turn(dt) {
    this.turn -= dt;
    if (this.view === this.wanted || this.turn > 0) return;
    if (OPPOSITE[this.view] === this.wanted) { this.view = this.view === 'front' || this.view === 'back' ? (this.vx < 0 ? 'left' : 'right') : 'front'; this.turn = TURN; } else this.view = this.wanted;
  }

  #pose(dt) {
    this.idle = (this.idle + dt / IDLE_SECONDS) % 1; this.blinkIn -= dt; if (this.blinkIn < -.13) this.blinkIn = 2 + Math.random() * 4.5;
    const n = this.view === 'front' ? IDLE : IDLE_SIDE, i = this.still ? 0 : Math.floor(this.idle * n);
    this.body.setFrame(this.walking ? `${this.view}-walk-${Math.floor(this.phase * WALK) % WALK}` : `${this.view}-idle-${i}`);
    const blinking = !this.walking && this.view === 'front' && this.blinkIn < 0;
    if (blinking) this.lids.setFrame(`blink-${i}`);
    this.lids.setVisible(blinking);
    const s = HEIGHT / SCALE * depthScale(this.y);
    for (const o of [this.body, this.lids]) o.setPosition(this.x, this.y).setScale(s).setDepth(this.y).setAlpha(this.shown).setTint(PAINT);
    this.lids.setDepth(this.y + .01);
    const [lx, ly] = LAMP[this.view], k = HEIGHT * depthScale(this.y), l = this.lantern;
    l.x += (this.x + lx * k - l.x) * Math.min(1, dt * 14); l.y = this.y - ly * k * .55; l.floorX = l.x; l.floorY = this.y;
    this.pool.setPosition(l.x, this.y - 8).setScale(l.r / 190, l.r / 300).setAlpha(.2 * l.power * this.shown);
  }

  castShadow({ x, y, amount }) {
    const dx = this.x - x, dy = (this.y - y) * .8, d = Math.hypot(dx, dy) || 1;
    this.shade.setPosition(this.x, this.y - 1).setDepth(-1).setRotation(Math.atan2(dy, dx)).setScale(.5 + Math.min(.6, d / 520), .72 - .3 * Math.abs(dx / d)).setAlpha(this.shown * Math.min(1, .55 + amount * .9));
  }
}
