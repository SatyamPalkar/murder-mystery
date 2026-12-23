// Fills any shape of screen with the room, keeps people a readable size, leads the way they walk, and leans in to talk.
import { WORLD_W, WORLD_H } from './rooms.js';

const INWARD = .16;

export class Lens {
  constructor(scene) { this.cam = scene.cameras.main; this.x = WORLD_W / 2; this.y = WORLD_H / 2; this.lead = { x: 0, y: 0 }; this.push = 1; this.pushNow = 1; this.focus = null; this.tremble = 0; this.calm = false; this.resize(1); }

  /** ratio: canvas pixels per CSS pixel. */
  resize(ratio) {
    const w = this.cam.scene.scale.width, h = this.cam.scene.scale.height;
    this.ratio = ratio; this.w = w; this.h = h;
    this.cover = Math.max(w / WORLD_W, h / WORLD_H);
    this.base = Math.max(this.cover, ratio * Math.max(.98, Math.min(1.9, Math.sqrt(w * h) / ratio / 850)));
  }
  get zoom() { return this.cam.zoom; }

  /** Lean in on a point, or null to go back to following. `low` leaves room under it for a panel. */
  closeUp(point, strength = 1.45, low = .1) { this.focus = point && { ...point, low }; this.push = point ? (this.calm ? 1.15 : strength) : 1; }
  shake(k) { if (!this.calm) this.tremble = Math.max(this.tremble, k); }
  snap(target) { this.lead.x = this.lead.y = 0; this.pushNow = this.push; this.update(0, target, true); }

  update(dt, target, snap = false) {
    const ease = k => snap ? 1 : 1 - Math.exp(-dt * k);
    this.lead.x += (target.vx * .42 - this.lead.x) * ease(1.6); this.lead.y += (target.vy * .36 - this.lead.y) * ease(1.6);
    this.pushNow += (this.push - this.pushNow) * ease(2.6);
    const zoom = Math.max(this.cover, this.base * this.pushNow), f = this.focus;
    // Near a wall the view leans back into the room, where there is something to see.
    const wantX = f ? f.x : target.x + (WORLD_W / 2 - target.x) * INWARD + (this.calm ? 0 : this.lead.x), wantY = f ? f.y + f.low * this.h / zoom : target.y - 60 + (WORLD_H / 2 - target.y) * INWARD * 1.4 + (this.calm ? 0 : this.lead.y);
    this.x += (wantX - this.x) * ease(f ? 3 : 4.2); this.y += (wantY - this.y) * ease(f ? 3 : 4.2);
    const hw = this.w / zoom / 2, hh = this.h / zoom / 2, clamp = (v, half, size) => half * 2 >= size ? size / 2 : Math.max(half, Math.min(size - half, v));
    this.x = clamp(this.x, hw, WORLD_W); this.y = clamp(this.y, hh, WORLD_H);
    this.tremble *= Math.exp(-dt * 3.2); this.time = (this.time || 0) + dt;
    const j = this.tremble * 3.2, sx = Math.sin(this.time * 41) * j, sy = Math.sin(this.time * 53 + 1) * j;
    this.cam.setZoom(zoom).centerOn(clamp(this.x + sx, hw, WORLD_W), clamp(this.y + sy, hh, WORLD_H));
  }
}
