// Where a person may stand, and how to get from one place to another.
// One bitmap of 8 px cells, already shrunk by the size of a pair of feet, answers both questions.
import { WORLD_W, WORLD_H } from './rooms.js';

const CELL = 8, W = WORLD_W / CELL, H = WORLD_H / CELL;
const FOOT_X = 32, FOOT_Y = 9;      // how far feet stay from a wall or a table: half a body to the side, so that it covers nothing it stands beside
const GUEST_X = 40, GUEST_Y = 22;   // how close feet may come to a guest

const inside = (p, x, y) => {
  let hit = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
  }
  return hit;
};

export class Nav {
  /** guests() returns the feet of everyone who is standing still: [{x, y}]. */
  constructor(room, guests) {
    this.guests = guests;
    const open = new Uint8Array(W * H);
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      const x = (cx + .5) * CELL, y = (cy + .5) * CELL;
      if (inside(room.floor, x, y) && !room.solid.some(p => inside(p, x, y))) open[cy * W + cx] = 1;
    }
    const rx = Math.ceil(FOOT_X / CELL), ry = Math.ceil(FOOT_Y / CELL), walk = new Uint8Array(W * H);
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      let ok = open[cy * W + cx];
      for (let dy = -ry; ok && dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
        if ((dx * CELL / FOOT_X) ** 2 + (dy * CELL / FOOT_Y) ** 2 > 1) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !open[ny * W + nx]) { ok = 0; break; }
      }
      walk[cy * W + cx] = ok;
    }
    // Keep only the ground that is joined to the way in, so nobody can be sent to an island behind a table.
    this.walk = new Uint8Array(W * H);
    const [ax, ay] = Object.values(room.doors)[0].arrive, start = this.#cell(ax, ay), queue = [start];
    this.walk[start] = 1;
    while (queue.length) { const c = queue.pop(); for (const n of [c - 1, c + 1, c - W, c + W]) if (walk[n] && !this.walk[n]) { this.walk[n] = 1; queue.push(n); } }
  }

  #cell(x, y) { return Math.floor(y / CELL) * W + Math.floor(x / CELL); }
  #crowded(x, y, from) {
    return this.guests().some(g => {
      const d = ((x - g.x) / GUEST_X) ** 2 + ((y - g.y) / GUEST_Y) ** 2;
      // Someone already too close may still step away.
      return d < 1 && !(from && d > ((from.x - g.x) / GUEST_X) ** 2 + ((from.y - g.y) / GUEST_Y) ** 2);
    });
  }
  /** Is this floor to walk on, whoever is standing there? */
  floor(x, y) { return x > 0 && y > 0 && x < WORLD_W && y < WORLD_H && this.walk[this.#cell(x, y)] === 1; }
  free(x, y, from) { return this.floor(x, y) && !this.#crowded(x, y, from); }

  /** The nearest place to stand. */
  nearest(x, y) {
    if (this.free(x, y)) return { x, y };
    let best = null, d = Infinity;
    for (let c = 0; c < this.walk.length; c++) {
      if (!this.walk[c]) continue;
      const px = (c % W + .5) * CELL, py = (Math.floor(c / W) + .5) * CELL, q = (px - x) ** 2 + (py - y) ** 2;
      if (q < d && !this.#crowded(px, py)) { d = q; best = { x: px, y: py }; }
    }
    return best;
  }

  /** Move by (dx, dy), sliding along whatever is in the way. `through`: past guests as if they were not there. */
  step(p, dx, dy, through = false) {
    let len = Math.hypot(dx, dy); if (!len) return p;
    if (!this.floor(p.x, p.y)) { // put down in a place where nobody can stand: the only way is out
      const n = this.nearest(p.x, p.y), d = n ? Math.hypot(n.x - p.x, n.y - p.y) : 0; if (!d) return p;
      len = Math.min(len, d); return { x: p.x + (n.x - p.x) / d * len, y: p.y + (n.y - p.y) / d * len };
    }
    const a = Math.atan2(dy, dx);
    for (const t of [0, .5, -.5, .95, -.95, 1.35, -1.35]) {
      const k = len * Math.cos(t), x = p.x + Math.cos(a + t) * k, y = p.y + Math.sin(a + t) * k;
      if (through ? this.floor(x, y) : this.free(x, y, p)) return { x, y };
    }
    return p;
  }

  clear(a, b, through = false) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n; if (!(through ? this.floor(x, y) : this.free(x, y, a))) return false; }
    return true;
  }

  /** Where somebody who is led must head now to get to `to`: straight there, or to the next corner if furniture is between. Keeps the way on `a`. */
  lead(a, to) {
    if (this.clear(a, to, true)) { a.way = null; return to; }
    if (!a.way?.path.length || Math.hypot(to.x - a.way.to.x, to.y - a.way.to.y) > 40) a.way = { to: { x: to.x, y: to.y }, path: this.path(a, to) || [] };
    const { path } = a.way;
    while (path.length && Math.hypot(path[0].x - a.x, path[0].y - a.y) < 8) path.shift();
    return path[0] || to;
  }

  /** A* over the bitmap, then every corner that can be cut is cut. Returns points to walk to, or null. */
  path(from, to) {
    to = this.nearest(to.x, to.y); from = this.free(from.x, from.y) ? from : this.nearest(from.x, from.y);
    if (!to || !from) return null;
    if (this.clear(from, to)) return [to];
    const start = this.#cell(from.x, from.y), goal = this.#cell(to.x, to.y), gx = goal % W, gy = Math.floor(goal / W);
    const cost = new Float32Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
    const blocked = new Uint8Array(W * H);
    for (const g of this.guests()) for (let y = g.y - GUEST_Y; y <= g.y + GUEST_Y; y += CELL) for (let x = g.x - GUEST_X; x <= g.x + GUEST_X; x += CELL) if (this.#crowded(x, y)) blocked[this.#cell(x, y)] = 1;
    blocked[start] = blocked[goal] = 0;
    const heap = [[0, start]], push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
    cost[start] = 0;
    while (heap.length) {
      const c = pop()[1]; if (done[c]) continue; done[c] = 1; if (c === goal) break;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = c + dy * W + dx; if (n === c || !this.walk[n] || blocked[n]) continue;
        if (dx && dy && (!this.walk[c + dx] || !this.walk[c + dy * W])) continue;
        const g = cost[c] + (dx && dy ? 1.414 : 1);
        if (g < cost[n]) { cost[n] = g; came[n] = c; push([g + Math.hypot(n % W - gx, Math.floor(n / W) - gy), n]); }
      }
    }
    if (!done[goal]) return null;
    const raw = [to]; for (let c = came[goal]; c !== start && c >= 0; c = came[c]) raw.unshift({ x: (c % W + .5) * CELL, y: (Math.floor(c / W) + .5) * CELL });
    const out = []; let at = from, i = 0;
    while (i < raw.length) { let j = raw.length - 1; while (j > i && !this.clear(at, raw[j])) j--; out.push(at = raw[j]); i = j + 1; }
    return out;
  }
}
