// Fills any shape of screen with the room, keeps people a readable size, leads the way they walk, and leans in to talk.
import { WORLD_W, WORLD_H } from './rooms.js';
import { Covers, covered } from './frame.js';

const INWARD = .16;         // on coming into a room the view leans this much towards its middle
const LITTLE = 170;         // room pixels: with less than this out of view, the view just drifts across it as the detective crosses the room
const DEAD = [60, 40], DEAD_CALM = 90; // room pixels the detective may stray before the view goes along
const AHEAD = 90, AHEAD_AFTER = .4;    // how far the view looks ahead, once somebody has walked one way for so many seconds
const SPRING = .22;         // seconds
const WIDE = .62, FURTHEST = .5, CLOSEST = 1.9; // CSS pixels to a room pixel: people are easy to see from WIDE on, and a player may go from FURTHEST to CLOSEST
const UPRIGHT = .74;        // how much of an upright screen's height the room takes
const LEAN = 1.45, LEAN_CALM = 1.15;
const PAST = .04;           // how much of the screen may lie past the room's edge while the view leans in
const MARGIN = 14;          // CSS pixels between people and a panel
const PROMPT = 72;          // CSS pixels the button for a doorway needs, kept free before it appears
const SHADE = 128;          // room pixels: the deepest soft edge when the view goes past a wall
const between = (v, a, b) => Math.max(a, Math.min(b, v));

/** Every empty rectangle between boxes on a w x h screen that is at least `least` in size. */
function* gaps(boxes, w, h, least) {
  const xs = [...new Set([0, w, ...boxes.flatMap(b => [b[0], b[2]])])].filter(v => v >= 0 && v <= w), ys = [...new Set([0, h, ...boxes.flatMap(b => [b[1], b[3]])])].filter(v => v >= 0 && v <= h);
  for (const x0 of xs) for (const x1 of xs) if (x1 - x0 >= least[0]) for (const y0 of ys) for (const y1 of ys) if (y1 - y0 >= least[1]) {
    const gap = [x0, y0, x1, y1]; if (!boxes.some(b => covered(gap, b))) yield gap;
  }
}

export class Lens {
  constructor(scene) {
    this.cam = scene.cameras.main; this.x = WORLD_W / 2; this.y = WORLD_H / 2; this.anchor = null; this.ahead = [0, 0]; this.oneWay = [0, 0]; this.speed = { x: 0, y: 0 }; this.push = 1; this.now = 1; this.ratio = 1; this.focus = null; this.tremble = 0; this.calm = false;
    this.wish = 1; this.hurry = 0; // how much nearer than usual the player wants the view, and for how long it follows their fingers
    this.glance = null; this.linger = 0;
    this.exit = null;             // a doorway at the bottom of the room: where people stand before it, and its lower edge
    this.head = 0; this.foot = PROMPT; // CSS pixels of buttons along the top and bottom, which the view may pass the room's edges to clear
    this.past = { x: 0, y: 0 };   // how far past the walls the view may stay while it comes back
    this.edges = [[0, 0, 0], [WORLD_W, 0, 90], [WORLD_W, WORLD_H, 180], [0, WORLD_H, 270]].map(([x, y, angle], i) => scene.add.image(x, y, 'edge').setOrigin(0).setAngle(angle).setDepth(5200).setDisplaySize(i % 2 ? WORLD_H : WORLD_W, SHADE).setVisible(false));
    this.resize(1);
  }

  /** ratio: canvas pixels per CSS pixel. */
  resize(ratio) {
    this.now *= ratio / this.ratio;
    const w = this.cam.scene.scale.width, h = this.cam.scene.scale.height, size = Math.sqrt(w * h) / ratio / 1000;
    this.ratio = ratio; this.w = w; this.h = h; this.head = 0; this.foot = PROMPT;
    this.cover = Math.max(w / WORLD_W, h / WORLD_H);
    // Walking about, a wide screen shows as much of the room as fills it. An upright phone goes further back than that, and the
    // buttons lie over what the room leaves free. `near` is for leaning in.
    const upright = h > w; this.near = Math.max(this.cover, ratio * between(size, .98, 1.62));
    this.usual = Math.max(ratio * WIDE, this.cover * (upright ? UPRIGHT : 1));
    this.least = upright ? Math.max(ratio * FURTHEST, w / WORLD_W) : this.cover; this.most = Math.max(this.near, ratio * CLOSEST);
    if (this.focus?.boxes) this.#begin(this.focus);
  }
  get zoom() { return this.cam.zoom; }
  /** The part of the room on screen, in room pixels. */
  get view() { const { zoom } = this, w = this.w / zoom, h = this.h / zoom, x = this.cam.scrollX + this.w / 2 - w / 2, y = this.cam.scrollY + this.h / 2 - h / 2; return { x, y, w, h, unit: this.ratio / zoom }; }

  /** Where the player keeps the view, from 0 (as far as it goes) to 1 (as near). */
  get nearness() { return Math.log(this.wanted / this.least) / Math.log(this.most / this.least); }
  set nearness(v) { this.wish = this.least * (this.most / this.least) ** between(v, 0, 1) / this.usual; }
  /** The zoom for walking about. */
  get wanted() { return between(this.usual * this.wish, this.least, this.most); }
  /** Nearer (k > 1) or further, at once: a wheel or two fingers are at work. */
  zoomBy(k) { this.wish = between(this.wanted * k, this.least, this.most) / this.usual; this.hurry = .5; }

  /** Lean in on a point, or null to go back to following. `low` leaves room under it. */
  closeUp(point, strength = LEAN, low = .1) {
    if (this.aim) this.past = this.#outside();
    this.aim = null; this.glance = null; this.focus = point && { ...point, low }; this.push = point ? (this.calm ? LEAN_CALM : strength) : 1;
  }
  /** Show people beside whatever panel is open. `boxes` are areas of the room, best first; `all` means show it even if a panel must cover some. */
  frame(boxes, { all = false, strength = LEAN } = {}) { this.glance = null; this.#begin({ boxes, all, strength }); }
  #begin(focus) { this.focus = focus; this.aim = null; this.covers = new Covers(); this.reframe(); }

  /** Look at something else for a while before coming back to the detective. */
  lookAt([x, y], seconds) { this.glance = { x, y, left: seconds }; }
  skipGlance() { this.glance = null; this.linger = 0; }

  shake(k) { if (!this.calm) this.tremble = Math.max(this.tremble, k); }
  snap(target) { this.anchor = null; this.ahead = [0, 0]; this.linger = 0; this.past.x = this.past.y = 0; this.update(0, target, true); }

  /** Read the open panel again, and move only if it now covers what is being shown. */
  reframe() {
    const { focus, ratio } = this; if (!focus?.boxes) return;
    const boxes = this.covers.read().map(b => b.map(v => v * ratio)); this.panels = boxes;
    if (this.aim?.clear && !boxes.some(b => covered(this.#onScreen(this.aim.box, this.aim), b))) return;
    this.aim = null;
    const most = Math.max(this.cover, this.near * (this.calm ? LEAN_CALM : focus.strength)), m = MARGIN * ratio;
    for (const box of focus.boxes) {
      const bw = box[2] - box[0], bh = box[3] - box[1]; let best = -Infinity;
      for (const gap of gaps(boxes, this.w, this.h, focus.all ? [1, 1] : [bw * this.cover, bh * this.cover])) {
        const fit = Math.min((gap[2] - gap[0] - 2 * m) / bw, (gap[3] - gap[1] - 2 * m) / bh), zoom = between(fit, this.cover, most);
        if (fit < this.cover && !focus.all) continue;
        const home = this.#home(box, zoom), place = (v, a, b, half, size) => between(a + m + half < b - m - half ? between(v, a + m + half, b - m - half) : (a + b) / 2, Math.min(half + m, size / 2), Math.max(size - half - m, size / 2));
        const x = place(home.x, gap[0], gap[2], bw * zoom / 2, this.w), y = place(home.y, gap[1], gap[3], bh * zoom / 2, this.h);
        const camX = this.#keepIn((box[0] + box[2]) / 2 - (x - this.w / 2) / zoom, this.w / zoom, WORLD_W), camY = this.#keepIn((box[1] + box[3]) / 2 - (y - this.h / 2) / zoom, this.h / zoom, WORLD_H);
        const under = boxes.reduce((sum, b) => sum + covered(this.#onScreen(box, { x: camX, y: camY, zoom }), b), 0);
        const score = Math.min(fit, most) / most - 2 * under - Math.hypot(x - home.x, y - home.y) / (this.w + this.h);
        if (score > best) { best = score; this.aim = { box, zoom, clear: fit >= this.cover, x: camX, y: camY }; }
      }
      if (this.aim) return;
    }
    const [box] = focus.boxes, home = this.#home(box, most);
    this.aim = { box, zoom: most, clear: false, x: home.camX, y: home.camY };
  }
  /** Where a part of the room falls on the screen if the view leans in on it and stays inside the walls. */
  #home(box, zoom) {
    const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, camX = this.#inside(x, this.w / zoom / 2, WORLD_W), camY = this.#inside(y + .06 * this.h / zoom, this.h / zoom / 2, WORLD_H);
    return { camX, camY, x: (x - camX) * zoom + this.w / 2, y: (y - camY) * zoom + this.h / 2 };
  }
  /** The middle of a view this wide, moved so that little of it lies past the room. */
  #keepIn(v, wide, size) { const low = wide * (.5 - PAST), high = size - low; return low > high ? size / 2 : between(v, low, high); }
  #onScreen(box, { x, y, zoom }) { return [(box[0] - x) * zoom + this.w / 2, (box[1] - y) * zoom + this.h / 2, (box[2] - x) * zoom + this.w / 2, (box[3] - y) * zoom + this.h / 2]; }
  /** Would a panel cut across this part of the room? */
  hides(box) { return Boolean(this.aim && !this.focus?.all && this.panels.some(b => covered(this.#onScreen(box, this.aim), b) > .08)); }

  /** Keeps the middle of the view where little shows but the room. A view larger than the room stays still, with the room between the buttons. */
  #inside(v, half, size, past = 0, below = 0, above = 0) { let low = half - above, high = size + below - half; if (low > high) low = high = (low + high) / 2; return between(v, low - past, high + past); }
  #outside() { const hw = this.w / this.zoom / 2, hh = this.h / this.zoom / 2; return { x: Math.abs(this.x - this.#inside(this.x, hw, WORLD_W)), y: Math.abs(this.y - this.#inside(this.y, hh, WORLD_H)) }; }

  /** Where the view belongs while somebody walks about. It stays where it is until they come near its edge, and once they stop. */
  #follow(dt, target, hw, hh, below, above) {
    const at = [target.x, target.y - 60], size = [WORLD_W, WORLD_H], v = [target.vx, target.vy / .78], limits = [[hw, WORLD_W - hw], [hh - above, WORLD_H + below - hh]];
    this.anchor ||= [at[0] + (WORLD_W / 2 - at[0]) * INWARD, at[1] + (WORLD_H / 2 - at[1]) * INWARD * 1.4];
    const out = at.map((p, i) => {
      const [low, high] = limits[i];
      if (high - low < LITTLE) return this.anchor[i] = high < low ? (low + high) / 2 : low + (high - low) * between(p / size[i] * 2 - .5, 0, 1); // all the way over by a quarter of the room from the wall
      const way = target.walking && Math.abs(v[i]) > 45 ? Math.sign(v[i]) : 0;
      this.oneWay[i] = way && way === Math.sign(this.oneWay[i] || way) ? this.oneWay[i] + way * dt : 0;
      if (Math.abs(this.oneWay[i]) > AHEAD_AFTER && !this.calm) this.ahead[i] += (way * AHEAD - this.ahead[i]) * (1 - Math.exp(-dt * 3));
      const free = this.calm ? DEAD_CALM : DEAD[i] * (1 - Math.abs(this.ahead[i]) / AHEAD), seen = p + this.ahead[i];
      return this.anchor[i] = between(between(this.anchor[i], seen - free, seen + free), low, high);
    });
    return { x: out[0], y: out[1] };
  }
  /** A critically damped spring: it sets off gently, and comes to rest without going past. */
  #spring(axis, to, dt) {
    const w = 2 / (SPRING + .5 * this.linger), k = w * dt, e = 1 / (1 + k + .48 * k * k + .235 * k ** 3), off = this[axis] - to, t = (this.speed[axis] + w * off) * dt;
    this.speed[axis] = (this.speed[axis] - w * t) * e; this[axis] = to + (off + t) * e;
  }

  update(dt, target, snap = false) {
    const ease = k => snap ? 1 : 1 - Math.exp(-dt * k), { focus: f, aim } = this;
    this.hurry = Math.max(0, this.hurry - dt);
    this.now += ((aim ? aim.zoom : f ? Math.max(this.cover, this.near * this.push) : this.wanted) - this.now) * ease(this.hurry && !f ? 16 : 2.6);
    const zoom = this.now, hw = this.w / zoom / 2, hh = this.h / zoom / 2, unit = f ? 0 : this.ratio / zoom, below = this.foot * unit, above = this.head * unit;
    if (!f && this.glance) { if ((this.glance.left -= dt) < 0) { this.glance = null; this.linger = 1; } }
    const g = !f && this.glance; this.linger *= Math.exp(-dt * .9);
    const want = aim || g || (f ? { x: f.x, y: f.y + f.low * this.h / zoom } : { follow: true, ...this.#follow(dt, target, hw, hh, below, above) });
    // Someone standing before a doorway at the bottom sees the doorway, even on a screen too short to show much else.
    if (want.follow && this.exit) { const near = between((target.y - this.exit.y + 110) / 80, 0, 1), low = Math.min(this.exit.edge + below - hh, target.y - 204 + hh); want.y += Math.max(0, low - want.y) * near * near * (3 - 2 * near); }
    const wantX = aim ? want.x : this.#inside(want.x, hw, WORLD_W), wantY = aim ? want.y : this.#inside(want.y, hh, WORLD_H, 0, below, above);
    if (snap || !want.follow) { const k = ease(f ? 3 : 4.2 * (1 - .7 * this.linger)); this.x += (wantX - this.x) * k; this.y += (wantY - this.y) * k; this.speed.x = this.speed.y = 0; }
    else { this.#spring('x', wantX, dt); this.#spring('y', wantY, dt); }
    if (!aim) { this.past.x *= Math.exp(-dt * 3); this.past.y *= Math.exp(-dt * 3); this.x = this.#inside(this.x, hw, WORLD_W, this.past.x); this.y = this.#inside(this.y, hh, WORLD_H, this.past.y, below, above); }
    this.tremble *= Math.exp(-dt * 3.2); this.time = (this.time || 0) + dt;
    const j = this.tremble * 3.2, sx = Math.sin(this.time * 41) * j, sy = Math.sin(this.time * 53 + 1) * j;
    this.cam.setZoom(zoom).centerOn(this.x + sx, this.y + sy);
    // The painting ends softly where the view goes past it.
    [hh - this.y, this.x + hw - WORLD_W, this.y + hh - WORLD_H, hw - this.x].forEach((over, i) => { const e = this.edges[i]; e.setVisible(over > 1); if (over > 1) e.scaleY = Math.min(f ? SHADE : 30, over) / e.height; });
  }
}
