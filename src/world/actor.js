// A person on the floor: where they are, which way they face, and which baked frame shows it.
// The numbers for how people move come from design/movement.md.
import { atlas, SCALE, WALK, IDLE, IDLE_SIDE, SETTLE } from '../../art/sprites/atlas.js';

const HEIGHT = 1.09;            // room pixels per figure unit in the middle of a room: an adult is about 190 px tall
const FORESHORTEN = .78;        // the floor is seen from above, so a step up or down the screen covers less of it
const PAINT = 0xeee4da;         // takes the edge off clean colours so that people sit in the painting
const IDLE_SECONDS = 4.6, BREATH = .005;
const LAMP = { front: [28, 61], 'front-left': [8, 58], left: [-17, 59], 'back-left': [-32, 64], back: [-28, 70], 'back-right': [-8, 74], right: [17, 72], 'front-right': [32, 68] };   // the lantern, in figure units from the feet

/** The eight ways to face, clockwise on the screen from the right, 45 degrees apart. */
export const VIEWS = ['right', 'front-right', 'front', 'front-left', 'left', 'back-left', 'back', 'back-right'];
const SLACK = 30.5;             // degrees a heading may stray from the middle of a view before the next one takes over
const TURN_WALKING = .045, TURN_STANDING = .06; // seconds for each view on the way round
const TURN_SPEED = [1, 1, .7, .45, .2];         // how fast somebody walks while they have that many views still to turn

const STROLL = 150, BRISK = 190; // room pixels a second
export const HURRY = 210;
const BRISK_AFTER = 1, LONG_WAY = 450, LAST_BIT = 110; // seconds one way on the keys; room pixels of a tapped way
const FIRST = 50, PICK_UP = .2, SWERVE = .12;   // speed in the first frame; seconds to full speed, and to a new direction
const LIFT = .08;               // the phase at which a foot is just leaving the floor
const STOP_WITHIN = 22;         // room pixels in which a walk is brought to an end
const SETTLE_FRAME = .055;
const SWING_HZ = 1.1, SWING_REST = .42; // the lantern after a stop

export const depthScale = y => .93 + .14 * Math.max(0, Math.min(1, (y - 100) / 850));
const between = (v, a, b) => Math.max(a, Math.min(b, v));
const degrees = (dx, dy) => (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
/** The way to walk on the floor, so many long, to move by dx, dy in the picture. */
const onFloor = (dx, dy, k = 1) => { const n = Math.hypot(dx, dy / FORESHORTEN) || 1; return [dx / n * k, dy / FORESHORTEN / n * k]; };
const apart = (a, b) => Math.abs((a - b + 540) % 360 - 180);
/** Steps from one view to another, the short way round: positive is clockwise. Right round goes by the front, to show the face. */
const steps = (from, to) => { const a = VIEWS.indexOf(from), d = (VIEWS.indexOf(to) - a + 8) % 8; return d === 4 ? (a === 0 || a > 5 || a === 1 ? 4 : -4) : d > 4 ? d - 8 : d; };

export class Actor {
  constructor(scene, id, { x, y, view = 'front' }) {
    const key = `sheet:${id}`;
    this.finer = scene.textures.get(key).finer || 1; // smaller sheets are made for small screens
    this.scene = scene; this.id = id; this.x = x; this.y = y; this.view = this.wanted = view;
    this.vx = this.vy = 0; this.phase = 0; this.idle = Math.random(); this.turn = 0; this.blinkIn = 1 + Math.random() * 4; this.path = null; this.arrived = null; this.stuck = 0;
    this.quiet = 1; this.side = 0; // since the last footfall, and which foot it was
    this.gait = 'stand'; // 'walk' while there is somewhere to go, 'finish' for the last step, 'settle' as the weight comes to rest
    this.odd = Math.random() < .5; this.since = 0; this.ending = null; this.speed = STROLL; this.hurry = false; this.far = false; this.stride = 1; this.oneWay = 0;
    this.pace = atlas[id].pace * HEIGHT; this.land = Object.values(atlas[id].land);
    this.shade = scene.add.image(x, y, 'shade').setOrigin(28 / 192, .5); this.cast = null;
    // The lantern's light on the boards, under everybody's feet.
    this.pool = scene.add.image(x, y, 'glow').setBlendMode(scene.glow).setTint(0xffa850).setDepth(-2.5).setAlpha(0);
    // The shine of the lamp itself, behind the figure, so that a coat in front of it hides it.
    this.shine = scene.add.image(x, y, 'glow').setBlendMode(scene.glow).setTint(0xffb45e).setAlpha(0);
    this.body = scene.add.sprite(x, y, key, `${view}-idle-0`).setOrigin(.5, 182 / 194);
    this.lids = scene.add.sprite(x, y, key, 'blink-0').setOrigin(.5, 182 / 194).setVisible(false);
    this.lantern = { x, y, floorX: x, floorY: y, r: 400, power: 0, seed: Math.random() * 50 }; this.swing = { x: 0, v: 0 };
    this.veil = 1;      // fades people a panel would cut in half
    this.still = false; // reduced motion
  }
  destroy() { this.scene.tweens.killTweensOf(this); [this.shade, this.pool, this.shine, this.body, this.lids].forEach(o => o.destroy()); }
  set alpha(a) { this.fade = a; } get alpha() { return this.fade ?? 1; }
  get shown() { return this.alpha * this.veil; }
  /** The space this person takes up in the picture. */
  get box() { const k = HEIGHT * depthScale(this.y); return [this.x - 34 * k, this.y - 172 * k, this.x + 34 * k, this.y + 8 * k]; }
  get walking() { return this.gait === 'walk' || this.gait === 'finish'; }
  /** Seconds until they face the way they were told to. */
  get turning() { return Math.abs(steps(this.view, this.wanted)) * TURN_STANDING; }

  face(view) { this.wanted = view; }
  /** Turn towards a point. People prefer to show their face, so unless it is `always` they turn no further than side-on. */
  look(x, y, always = true) {
    const angle = degrees(x - this.x, (y - this.y) / FORESHORTEN);
    if (apart(angle, VIEWS.indexOf(this.wanted) * 45) <= SLACK) return;
    let view = VIEWS[Math.round(angle / 45) % 8];
    if (!always && view.startsWith('back')) view = view === 'back' ? (x < this.x ? 'left' : 'right') : view.slice(5);
    this.face(view);
  }
  /** A look over the shoulder: no more than a quarter turn from `home`. */
  glance(x, y, home) { this.look(x, y, false); const d = steps(home, this.wanted); if (Math.abs(d) > 2) this.face(VIEWS[(VIEWS.indexOf(home) + Math.sign(d) * 2 + 8) % 8]); }
  /** The view next to this one. */
  static beside(view, way) { return VIEWS[(VIEWS.indexOf(view) + way + 8) % 8]; }

  /** Walk along points; `arrived(ok)` is called once, when the feet stop, with false if something ended the walk early. */
  follow(path, arrived = null) {
    this.halt(); this.path = path?.length ? path.slice() : null; this.arrived = arrived; this.stuck = 0; this.far = this.#left() > LONG_WAY;
    if (!this.path) this.#finish(Boolean(path));
  }
  halt() {
    this.path = null; this.hurry = this.far = false;
    if (this.ending?.to) { const k = 1 - this.ending.t; this.vx *= k; this.vy *= k; this.ending = null; this.gait = 'walk'; } // the last step was meant for somewhere that no longer counts
    this.#finish(false);
  }
  #finish(ok) { const f = this.arrived; this.arrived = null; f?.(ok); }
  /** How far the path still goes. */
  #left() { let sum = 0, from = this; for (const p of this.path || []) { sum += Math.hypot(p.x - from.x, (p.y - from.y) / FORESHORTEN); from = p; } return sum; }

  /** Where the path wants to go now, as a unit vector. */
  steer() {
    while (this.path) {
      const [p] = this.path, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy), last = this.path.length === 1;
      if (!last && d < 12) { this.path.shift(); continue; }
      if (last && d <= STOP_WITHIN) { this.#endAt(p, () => { this.path = null; this.#finish(true); }); return [0, 0]; }
      return onFloor(dx, dy);
    }
    return [0, 0];
  }
  /** For somebody who is led: walk towards `next`, on the way to `goal`. Once the goal `rests`, stop on it with feet together. */
  chase(next, goal, k, rests) {
    const away = Math.hypot(goal.x - this.x, goal.y - this.y);
    if (rests && away <= STOP_WITHIN) { if (away > 5 || this.gait === 'walk') this.#endAt(goal); return [0, 0]; }
    if (away < 3) return [0, 0];
    return onFloor(next.x - this.x, next.y - this.y, k);
  }

  /** Bring the walk to an end on a spot nearby. */
  #endAt(to, then = null) {
    if (this.ending?.to) return;
    if (this.gait !== 'walk') { // hardly a step away: one small one
      const d = Math.hypot(to.x - this.x, to.y - this.y);
      if (d < 2) { then?.(); return; }
      if (this.gait !== 'finish') this.#begin();
    }
    this.#wind(to, then);
  }
  /** The last step: on to the next moment when the feet are together, or back to the one just past. */
  #wind(to = null, then = null) {
    const p = this.phase, next = Math.floor(p * 2 + 1) / 2, back = p * 2 % 1 < .24 && !to ? Math.floor(p * 2) / 2 : null, goal = back ?? next;
    const speed = Math.hypot(this.vx, this.vy / FORESHORTEN), d = to ? Math.hypot(to.x - this.x, (to.y - this.y) / FORESHORTEN) : 0;
    const time = to ? between(2 * d / Math.max(80, speed), .16, .34) : back === null ? .16 + .28 * (next - p) : .12;
    this.gait = 'finish'; this.ending = { time, t: 0, from: p, goal, x: this.x, y: this.y, vx: this.vx, vy: this.vy, to: to && { x: to.x, y: to.y }, then };
  }
  #begin() { this.gait = 'walk'; this.phase = this.odd ? .5 + LIFT : LIFT; this.odd = !this.odd; this.since = 0; this.ending = null; }

  /** ix, iy: wanted direction, about 1 long. move(actor, dx, dy) returns where the feet really end up. */
  update(dt, ix, iy, move) {
    const fromX = this.x, fromY = this.y, wants = Math.hypot(ix, iy); this.stepped = 0; this.since += dt; this.quiet += dt; let before = this.phase;
    if (wants) {
      if (!this.walking) { this.#begin(); before = this.phase; this.vx = ix / wants * FIRST; this.vy = iy / wants * FIRST * FORESHORTEN; }
      else if (this.gait === 'finish') { this.gait = 'walk'; this.ending = null; }
      this.#go(dt, ix, iy, wants);
      ({ x: this.x, y: this.y } = move(this, this.vx * dt, this.vy * dt));
      const gone = Math.hypot(this.x - fromX, (this.y - fromY) / FORESHORTEN), hoped = Math.hypot(this.vx, this.vy / FORESHORTEN) * dt;
      if (this.path) { this.stuck = gone < hoped * .15 ? this.stuck + dt : 0; if (this.stuck > .7) this.halt(); }
      // Against a wall the legs mark time slowly rather than run on the spot.
      this.phase += Math.max(gone, hoped * .25) / (this.pace * depthScale(this.y) * between(this.speed / STROLL, 1, 1.12) * this.#stretch());
    } else if (this.gait === 'walk') this.#wind();
    if (this.gait === 'finish') this.#slow(dt, move);
    if (this.gait === 'settle' && this.since > SETTLE_FRAME * SETTLE) { this.gait = 'stand'; this.idle = 0; }
    this.land.forEach((at, foot) => { if (this.phase > before && Math.floor(this.phase - at) !== Math.floor(before - at)) this.#sound(this.gait === 'finish' ? .5 : this.speed > STROLL + 10 ? 1 : .8, foot); });
    this.phase = (this.phase + 1) % 1;
    if (this.ending?.done) this.#rest();
    this.#turn(dt); this.#pose(dt);
  }

  #sound(volume, foot) { this.stepped = volume; this.side = foot; this.quiet = 0; }

  #go(dt, ix, iy, wants) {
    const heading = degrees(ix, iy);
    if (apart(heading, VIEWS.indexOf(this.wanted) * 45) > SLACK) { this.wanted = VIEWS[Math.round(heading / 45) % 8]; this.oneWay = 0; }
    this.oneWay += dt;
    const left = this.path ? this.#left() : Infinity;
    const goal = this.hurry ? HURRY : this.path ? (this.far && left > LAST_BIT && this.since > .3 ? BRISK : STROLL) : this.led ? this.led : this.oneWay > BRISK_AFTER ? BRISK : STROLL;
    this.speed += between(goal - this.speed, -160 * dt, 160 * dt);
    const top = this.speed * depthScale(this.y) * Math.min(wants, 1.3) * TURN_SPEED[Math.abs(steps(this.view, this.wanted))], tx = ix / wants * top, ty = iy / wants * top * FORESHORTEN;
    const dx = tx - this.vx, dy = ty - this.vy, d = Math.hypot(dx, dy) || 1, most = STROLL / (this.since < PICK_UP ? PICK_UP : SWERVE) * dt, k = Math.min(1, most / d);
    this.vx += dx * k; this.vy += dy * k;
  }
  /** On the last stretch of a known way the steps are made a little longer or shorter, so that the feet come together on the goal. */
  #stretch() {
    const left = this.path?.length === 1 ? this.#left() : 0; if (!left || left > 190) return 1;
    const natural = Math.max(0, left - STOP_WITHIN) / (this.pace * depthScale(this.y)) + .2, whole = Math.max(.5, Math.round((this.phase + natural) * 2) / 2);
    return between(natural / Math.max(.01, whole - this.phase), .87, 1.15);
  }
  #slow(dt, move) {
    const e = this.ending; if (!e || e.done) return;
    e.t = Math.min(1, e.t + dt / e.time); const eased = 1 - (1 - e.t) ** 2;
    if (e.to) { const x = e.x + (e.to.x - e.x) * eased, y = e.y + (e.to.y - e.y) * eased; ({ x: this.x, y: this.y } = move(this, x - this.x, y - this.y)); }
    else { const k = 1 - e.t; this.vx = e.vx * k; this.vy = e.vy * k; ({ x: this.x, y: this.y } = move(this, this.vx * dt, this.vy * dt)); }
    this.phase = e.from + (e.goal - e.from) * eased; e.done = e.t === 1;
  }
  #rest() {
    const { then } = this.ending; if (this.quiet > .2) this.#sound(.4, this.side ? 0 : 1); // the back foot comes up beside the other this.swing.v += between(this.vx * .35 + (this.ending.to ? (this.ending.to.x - this.ending.x) * 3 : 0), -60, 60);
    this.foot = Math.round(this.phase * 2) % 2; this.phase = this.foot / 2; this.vx = this.vy = 0; this.speed = STROLL; this.ending = null; this.gait = 'settle'; this.since = 0; then?.();
  }

  #turn(dt) {
    this.turn = Math.max(0, this.turn - dt);
    if (this.view === this.wanted || this.turn) return;
    const way = Math.sign(steps(this.view, this.wanted));
    this.view = VIEWS[(VIEWS.indexOf(this.view) + way + 8) % 8]; this.turn = this.walking ? TURN_WALKING : TURN_STANDING;
  }

  #pose(dt) {
    this.idle = (this.idle + dt / IDLE_SECONDS) % 1; this.blinkIn -= dt; if (this.blinkIn < -.13) this.blinkIn = 2 + Math.random() * 4.5;
    const { view } = this, n = view === 'front' ? IDLE : IDLE_SIDE, i = this.still ? 0 : Math.floor(this.idle * n), idle = this.gait === 'stand';
    this.body.setFrame(this.walking ? `${view}-walk-${Math.floor(this.phase * WALK) % WALK}` : idle ? `${view}-idle-${i}` : `${view}-settle-${this.foot * SETTLE + Math.min(SETTLE - 1, Math.floor(this.since / SETTLE_FRAME))}`);
    const blinking = idle && view.startsWith('front') && this.blinkIn < 0;
    if (blinking) this.lids.setFrame(view === 'front' ? `blink-${i}` : `${view}-blink-${i}`);
    this.lids.setVisible(blinking);
    const s = HEIGHT / SCALE * depthScale(this.y);
    for (const o of [this.body, this.lids]) o.setPosition(this.x, this.y).setScale(s / this.finer).setDepth(this.y).setAlpha(this.shown).setTint(PAINT);
    if (idle && !this.still) { const k = 1 + BREATH * Math.sin(this.idle * 2 * Math.PI); this.body.scaleY *= k; this.lids.scaleY *= k; } // from the feet up
    this.lids.setDepth(this.y + .01);
    this.#carry(dt);
  }

  /** The lantern hangs from the hand: its light comes after, sways with the steps and swings on for a moment after a stop. */
  #carry(dt) {
    const [lx, ly] = atlas[this.id].lamp?.[this.view] || LAMP[this.view], k = HEIGHT * depthScale(this.y), l = this.lantern, s = this.swing, w = SWING_HZ * 2 * Math.PI;
    const drive = this.walking && !this.still ? Math.sin(this.phase * 2 * Math.PI) * 5 : 0;
    if (this.still) s.x = s.v = 0; else if (this.walking) { s.x += (drive - s.x) * Math.min(1, dt * 10); s.v *= .9; } else { s.v += (-w * w * s.x - 2 * s.v / SWING_REST) * dt; s.x += s.v * dt; }
    const lag = 1 - Math.exp(-dt / .12), x = this.x + lx * k + s.x, y = this.y;
    if (Math.hypot(x - l.floorX, y - l.floorY) > 300) { l.floorX = x; l.floorY = y; } // put somewhere else: the light does not fly after them
    l.floorX += (x - l.floorX) * lag; l.floorY += (y - l.floorY) * lag; l.x = l.floorX; l.y = l.floorY - ly * k * .55;
    this.pool.setPosition(l.x, l.floorY - 8).setScale(l.r / 190, l.r / 300).setAlpha(.2 * l.power * this.shown);
    this.shine.setPosition(this.x + lx * k + s.x * .6, this.y - ly * k).setScale(.34 * k).setDepth(this.y - .01).setAlpha(.5 * l.power * this.shown);
  }

  castShadow({ x, y, amount }, dt) {
    const dx = this.x - x, dy = (this.y - y) * .8, d = Math.hypot(dx, dy) || 1, ease = this.cast ? 1 - Math.exp(-dt / .12) : 1, c = this.cast ||= { x: 0, y: 0, d: 0, a: 0 };
    // The direction is eased as an arrow, so it goes the short way round when another light wins.
    c.x += (dx / d - c.x) * ease; c.y += (dy / d - c.y) * ease; c.d += (d - c.d) * ease; c.a += (amount - c.a) * ease;
    this.shade.setPosition(this.x, this.y - 1).setDepth(-1).setRotation(Math.atan2(c.y, c.x)).setScale(.5 + Math.min(.6, c.d / 520), .72 - .3 * Math.min(1, Math.abs(c.x))).setAlpha(this.shown * Math.min(1, .55 + c.a * .9));
  }
}
