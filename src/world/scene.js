// The one Phaser scene: builds a room, moves everybody in it, and works out what the player can reach.
import { game } from '../case.js';
import { bus } from '../bus.js';
import { audio } from '../audio.js';
import { clues, guests, events } from '../data/story.js';
import { atlas } from '../../art/sprites/atlas.js';
import { rooms, props, circle } from './rooms.js';
import { masks, pieces } from './masks.js';
import { load, makeShapes, addBlend } from './assets.js';
import { Nav } from './nav.js';
import { Actor } from './actor.js';
import { Lights } from './light.js';
import { Weather } from './weather.js';
import { Lens } from './camera.js';
import { input } from './input.js';
import { hudBoxes, hudDepth, covered } from './frame.js';
import { online } from '../net/online.js';

const DEPTH = { floor: -10, flat: -3, sign: 5300, mark: -2 };
const REACH = { stand: 74, object: 96, guest: 124, door: 104 };
const FADE = 280;
const PATIENCE = 500; // ms in the dark before the player is told what is being fetched
const FORWARD = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
const LOOK = 1.7, LOOK_CALM = .8;   // seconds spent on a room's key object on a first visit
const LOOK_AGAIN = 160; // ms between readings of what the screens cover
const PLACES = [78, 140, 200], ASIDE = 26, SET_OFF = .15; // companions: how far behind, how far to the side, and seconds after one another
const ROOM_EACH = [56, 56];     // how far apart people come to rest, across and in depth
const LEAVE_BE = 90;            // room pixels the leader may go before they follow
const WALK_IN = 56;             // room pixels walked while a new room fades in
const TURN_AWAY = 1200;         // ms before the door just come in by is offered again
const TOUCH_WAIT = 50;          // ms before feet follow a finger, which may turn out to be the first of two
const BEFORE_PANEL = .12, BEFORE_PANEL_STANDING = .06, PANEL_BY = .45; // seconds
const EARSHOT = 900;
const PASSING = 235, PASSING_EVERY = 400; // room pixels within which a guest may mutter, and ms between offers
const TELL = 90, STILL = 2000; // online, ms between words of where this detective is, moving and standing
const FONT = '"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif';
const between = (v, a, b) => Math.max(a, Math.min(b, v));
const outside = (x, y, [x0, y0, x1, y1]) => Math.hypot(x - between(x, x0, x1), y - between(y, y0, y1));

export class WorldScene extends window.Phaser.Scene {
  constructor() { super('world'); }

  create() {
    makeShapes(this.textures); this.glow = addBlend(this.game.renderer);
    this.lights2 = new Lights(this, this.glow); // `lights` belongs to Phaser
    this.lens = new Lens(this);
    this.weather = new Weather(this, this.lights2, k => this.lens.shake(k), this.glow);
    this.controls = false; this.wanted = false; this.staging = false; this.busy = false; this.near = null; this.actors = new Map(); this.guestIds = new Set(); this.party = [];
    this.scenery = []; this.glints = []; this.signs = []; this.laid = []; this.trail = [];
    this.friends = new Set(); this.meeting = new Set(); this.everyone = false; this.sentAt = 0; this.sent = ''; // friends: the other players' detectives in this room
    this.murmur = null; this.passedAt = 0; // murmur: {a, text, until}, what a guest is muttering
    this.script = null; // while the opening is played: {things: id -> {at, stand, face, name}, verb, guests: id -> {x, y, view}}, in place of the clues, doors and guests of the case
    this.gathered = null; // id -> [x, y] while everybody stands in the hall
    this.hud = []; this.readAt = 0; this.intent = null; this.leaving = null; this.waitUntil = 0; // intent: what the detective is turning to look at; leaving: the way out they are walking
    this.ring = this.add.image(0, 0, 'ring').setDepth(DEPTH.mark).setTint(0xffdca0).setBlendMode(this.glow).setAlpha(0);
    this.input2 = input(this);
    this.cameras.main.setBackgroundColor(0x05060a); this.cameras.main.fadeOut(0);
  }

  // ------------------------------------------------------------------------------------------------ rooms

  /**
   * Bring the party into a room by the door that leads back to `from`.
   * `spots` (id -> {x, y, view}) puts people exactly there instead, and does not count as a visit; `gathered` holds them there. `at` is where the leader stands instead of at a door.
   */
  async enter(roomId, from, { spots = null, gathered = null, at = null } = {}) {
    this.busy = true; this.setNear(null); this.input2.clear(); this.intent = null;
    const cam = this.cameras.main, cast = [...this.party, ...guests.map(g => g.id).filter(id => gathered || this.#roomOf(id) === roomId)];
    const ready = load(this.textures, [`room:${roomId}`, 'sheet:props', ...cast.map(id => `sheet:${id}`)]); ready.catch(() => {}); // reported below, once the light is out
    if (this.roomId) { audio.play('door'); await this.fade('Out'); }
    const late = setTimeout(() => bus.emit('waiting', { id: roomId }), PATIENCE);
    try { await ready; } finally { clearTimeout(late); }
    this.#clear(); this.gathered = gathered; this.leaving = null;
    const room = this.room = rooms[roomId]; this.roomId = roomId;
    this.scenery.push(this.add.image(0, 0, `room:${roomId}`).setOrigin(0).setDepth(DEPTH.floor));
    for (const piece of masks[roomId]) {
      const { box: [, y], strips } = pieces(piece);
      strips.forEach(([x, , near], i) => this.scenery.push(this.add.image(x, y, `cut:${roomId}:${piece[0]}`, i).setOrigin(0).setDepth(near)));
    }
    this.nav = new Nav(room, () => this.#standing());
    this.lights2.setRoom(room); this.lights2.list.forEach(l => { l.power = 1; }); this.weather.setRoom(room);
    for (const [to, door] of Object.entries(room.doors)) this.signs.push({ to, door, lift: 0, text: this.#sign(...door.label), arrow: this.add.image(0, 0, 'arrow').setDepth(DEPTH.sign).setAlpha(0) });

    const way = from ? this.#doorTowards(from) : Object.values(room.doors)[0], [ox, oy] = at && this.nav.floor(at.x, at.y) ? [at.x, at.y] : [];
    this.party.forEach((id, i) => {
      // The leader comes in first; the others spread out behind, never in front of anyone.
      // Online each keeps to a place of their own, so that friends who come in together do not stand inside one another.
      const place = game.online && !this.everyone ? game.ids.indexOf(id) : i;
      const [fx, fy] = FORWARD[way.face], [back, side] = this.party.length > 1 || game.online ? [[-34, 0], [20, -1], [26, 1], [64, .25]][place] : [0, 0], lateral = side * 84;
      const [nx, ny] = [[0, 0], [-62, 8], [62, 12], [-20, 62]][i], spot = ox ? this.nav.nearest(ox + nx, oy + ny) : this.nav.nearest(way.arrive[0] - fx * back + (fx ? 0 : lateral), way.arrive[1] - fy * back * .7 + (fx ? lateral * .6 : 0));
      const start = !spots && from && !this.calm ? this.#behind(spot, fx, fy, way.zone) : spot, a = new Actor(this, id, spots?.[id] || { ...start, view: ox && at.view ? at.view : way.face });
      this.actors.set(id, a); if (start !== spot) a.follow([spot]);
    });
    const exit = Object.values(room.doors).find(d => d.face === 'back');
    this.lens.exit = exit && { y: exit.arrive[1], edge: exit.zone[3] };
    this.trail = []; this.cameBy = from; this.cameAt = this.time.now; this.ring.at = null;
    this.refresh(true);
    this.lens.closeUp(null);
    const first = !spots && !this.script && !game.beenTo(roomId);
    if (first) this.lens.lookAt(room.key, this.calm ? LOOK_CALM : LOOK);
    this.lens.snap(this.player);
    audio.room(roomId);
    cam.fadeIn(FADE + 140, 5, 6, 10);
    this.busy = false;
    if (!spots && !this.script) bus.emit('room', { id: roomId, first });
    this.#preloadNext();
  }

  /** People are still walking when a room comes into view: a place a few steps back, if there is floor and it is not the doorway itself. */
  #behind(spot, fx, fy, zone) {
    for (let k = WALK_IN; k >= 24; k -= 8) { const q = { x: spot.x - fx * k, y: spot.y - fy * k * .78 }; if (outside(q.x, q.y, zone) > 6 && this.nav.clear(spot, q, true)) return q; }
    return spot;
  }

  fade(way) {
    return new Promise(done => { const cam = this.cameras.main; cam.once(`camerafade${way.toLowerCase()}complete`, done); cam[`fade${way}`](FADE, 5, 6, 10); });
  }

  #clear() {
    [...this.scenery, ...this.glints.map(g => g.star), ...this.signs.flatMap(s => [s.text, s.arrow])].forEach(o => o.destroy());
    this.murmur?.text.destroy(); this.murmur = null;
    this.actors.forEach(a => a.destroy());
    this.friends.forEach(id => this.actors.get(id)?.tag?.destroy());
    this.scenery = []; this.glints = []; this.signs = []; this.laid = []; this.actors.clear(); this.guestIds.clear(); this.friends.clear();
  }

  /** The rooms next door, and whoever is in them, are fetched while the player looks round. */
  #preloadNext() {
    const next = Object.keys(this.room.doors).flatMap(r => [`room:${r}`, ...guests.map(g => g.id).filter(id => game.guestRoom(id) === r).map(id => `sheet:${id}`)]);
    this.time.delayedCall(900, () => load(this.textures, next).catch(() => {})); // it is asked for again, and reported, on the way in
  }

  #sign(x, y) {
    return this.add.text(x, y, '', { fontFamily: FONT, fontSize: '34px', fontStyle: 'italic', color: '#ffe7bd', stroke: '#0a0806', strokeThickness: 7 }).setOrigin(.5).setDepth(DEPTH.sign).setAlpha(0);
  }

  // ------------------------------------------------------------------------------------------------ the case

  get player() { return this.actors.get(this.party[0]); }
  #standing() { return [...this.guestIds].map(id => this.actors.get(id)).filter(a => a && !a.path && a.alpha > .5); }

  /** Who walks: the active detective first, then the rest in seat order. */
  setParty(leader) {
    // Online, the others are led by their own players, except while everyone stands in the hall.
    const others = game.online && !this.everyone ? [] : (game.ids || []).filter(id => id !== leader);
    const ids = [leader, ...others].filter(id => atlas[id]);
    this.party = ids;
  }

  /** What there is to look at here, and where people are: the case says, or the opening while it is played. */
  get #things() { return this.script ? this.script.things || {} : this.room.clues; }
  #roomOf(id) { return this.script ? (this.script.guests?.[id] ? this.roomId : null) : game.guestRoom(id); }
  /** Sets what the opening puts in the room, or hands the room back to the case. */
  play(script) { this.script = script; this.refresh(); }

  /** Read the case again: clues, doors, guests, settings. */
  refresh(arriving = false) {
    if (!this.room) return;
    const { settings } = game, calm = Boolean(settings.reducedMotion);
    this.calm = calm; this.lens.calm = calm; this.lights2.calm = calm;
    if (this.weather.calm !== calm) { this.weather.calm = calm; this.weather.setRoom(this.room); }
    audio.setVolumes(settings);
    const over = events.some(e => e.effects.music === 'stop' && game.flags.has(e.id));
    audio.setRecord(!(over || this.silenced));

    const old = new Map(this.glints.map(g => [g.id, g])); // those that stay are left alone, or they would all blink
    this.glints = Object.entries(this.#things).filter(([id]) => (this.script || !game.found.has(id)) && this.#offered(id)).map(([id, c]) => Object.assign(old.get(id) || {
      id, c, seed: Math.random() * 6,
      star: this.add.image(c.at[0], c.at[1], 'sheet:props', 'clue_glint').setBlendMode(this.glow).setDepth(DEPTH.sign).setAlpha(0),
    }, { marked: Boolean(this.script) || game.flags.has(`mark_${id}`) }));
    old.forEach((g, id) => { if (!this.glints.includes(g)) g.star.destroy(); });
    this.laid.forEach(o => o.destroy());
    this.laid = (props[this.roomId] || []).filter(p => !p.until || !game.found.has(p.until)).map(p => {
      const { w, h, anchor } = atlas.props.size[p.prop];
      return this.add.image(p.x, p.y, 'sheet:props', p.prop).setOrigin(...anchor).setScale((p.scale || 1) * w / (w * 2), (p.scale || 1) * h / (h * 2)).setDepth(p.flat ? DEPTH.flat : p.depth ?? p.y);
    });
    this.scenery.push(...this.laid);
    const doors = this.script ? [] : game.doors(this.roomId);
    for (const s of this.signs) { const d = doors.find(q => q.to === s.to); s.open = Boolean(d?.open); s.label = d?.label || ''; s.text.setText(s.label); }
    for (const { id } of guests) this.#placeGuest(id, arriving);
    this.setNear(null);
  }

  /** Two clues may share one object: the piano shows its drawer only after its keys. */
  #offered(id) { return this.script ? Boolean(this.script.things?.[id]) : game.canInspect(id) && !(id === 'piano_keys' && game.found.has('piano_keys')); }

  async #placeGuest(id, arriving) {
    const held = this.gathered?.[id], here = held || this.#roomOf(id) === this.roomId, spot = held || this.script?.guests?.[id] || game.guestSpot(id), roomId = this.roomId; let a = this.actors.get(id);
    if (here && !a) {
      await load(this.textures, [`sheet:${id}`]);
      if (this.roomId !== roomId || this.actors.has(id)) return;
      const door = !arriving && this.#doorTowards(null), at = door ? { x: door.arrive[0], y: door.arrive[1], view: door.face } : spot;
      a = new Actor(this, id, at); this.actors.set(id, a); this.guestIds.add(id); a.view0 = spot.view || 'front';
      if (door) { a.alpha = 0; this.tweens.add({ targets: a, alpha: 1, duration: 500 }); this.#send(a, spot); }
    } else if (here && a) {
      a.view0 = spot.view || 'front';
      if (!a.leaving && Math.hypot(a.x - spot.x, a.y - spot.y) > 40 && !a.path) this.#send(a, spot);
    } else if (a && !a.leaving) this.sendAway(id, this.script ? null : game.guestRoom(id));
  }
  #send(a, spot) {
    const path = this.nav.path(a, spot);
    if (path) a.follow(path, ok => { if (!ok && !a.leaving) { a.x = spot.x; a.y = spot.y; } a.face(a.view0); });
    else { a.x = spot.x; a.y = spot.y; }
  }
  /** The door that leads (first) towards a room; with no room given, the hall side, where people come from. */
  #doorTowards(target) {
    const seen = new Set([this.roomId]), queue = Object.entries(this.room.doors).map(([to, d]) => [to, d]);
    if (!target) return this.room.doors.hall || queue[0][1];
    while (queue.length) { const [r, d] = queue.shift(); if (r === target) return d; if (seen.has(r)) continue; seen.add(r); Object.keys(rooms[r].doors).forEach(n => queue.push([n, d])); }
    return Object.values(this.room.doors)[0];
  }
  /** A guest walks out of the room. */
  sendAway(id, target) {
    const a = this.actors.get(id); if (!a || a.leaving) return Promise.resolve();
    const [x, y] = this.#doorTowards(target).arrive; a.leaving = true;
    return new Promise(done => a.follow(this.nav.path(a, { x, y }) || [], () => this.tweens.add({ targets: a, alpha: 0, duration: 400, onComplete: () => { if (this.actors.get(id) === a) { this.actors.delete(id); this.guestIds.delete(id); a.destroy(); } done(); } })));
  }
  /** A guest comes in and walks to a spot. */
  async bringIn(id, spot) {
    if (this.actors.has(id)) return;
    await load(this.textures, [`sheet:${id}`]); if (this.actors.has(id)) return;
    const d = this.#doorTowards(null), a = new Actor(this, id, { x: d.arrive[0], y: d.arrive[1], view: d.face });
    a.alpha = 0; a.view0 = 'front'; this.actors.set(id, a); this.guestIds.add(id); this.tweens.add({ targets: a, alpha: 1, duration: 500 }); this.#send(a, spot);
  }

  // ------------------------------------------------------------------------------------------------ reaching things

  // While a staged moment plays, a request to hand back control waits until the moment is over.
  setControls(on) { this.wanted = on; on = on && !this.staging && !this.gathered; this.controls = on; if (!on) { this.input2.clear(); this.player?.halt(); this.intent = null; this.setNear(null); } }

  setNear(next) {
    const key = n => n && `${n.kind}:${n.id}`;
    if (key(next) === key(this.near)) return;
    this.near = next; bus.emit('near', next && { ...next, verb: this.script?.verb });
  }

  #findNear() {
    if (this.lens.glance) { this.setNear(null); return; } // nothing to offer while the camera is elsewhere
    const p = this.player; let best = null, score = 1;
    const offer = (kind, id, label, s) => { if (s < score) { score = s; best = { kind, id, label }; } };
    for (const [id, c] of Object.entries(this.#things)) {
      if (!this.#offered(id)) continue;
      const d = Math.min(Math.hypot(p.x - c.stand[0], (p.y - c.stand[1]) * 1.2) / REACH.stand, Math.hypot(p.x - c.at[0], p.y - c.at[1]) / REACH.object);
      offer('clue', id, this.script ? c.name : clues.find(q => q.id === id)?.object || '', d + (game.found.has(id) ? .4 : 0));
    }
    for (const id of this.guestIds) { const a = this.actors.get(id); if (!a.leaving) offer('guest', id, guests.find(g => g.id === id).name, Math.hypot(p.x - a.x, (p.y - a.y) * 1.3) / REACH.guest); }
    for (const s of this.signs) if (s.open && !(s.to === this.cameBy && this.time.now - this.cameAt < TURN_AWAY)) offer('door', s.to, s.label, outside(p.x, p.y, s.door.zone) / REACH.door + .1);
    this.setNear(best);
  }

  /** Do what the prompt offers. */
  interact(target = this.near, wait = BEFORE_PANEL_STANDING) {
    if (!target || this.busy || this.intent) return;
    const p = this.player;
    if (target.kind === 'door') { // they walk on while the light fades
      const [fx, fy] = FORWARD[this.room.doors[target.id].face]; this.leaving = [-fx, -fy];
      this.enter(target.id, this.roomId).catch(this.recover); return;
    }
    p.halt(); this.input2.clear(); // keys still held do not walk off again
    if (target.kind === 'guest') { const a = this.actors.get(target.id); if (!a) return; a.halt(); p.look(a.x, a.y); }
    else { const c = this.#things[target.id]; if (!c) return; p.look(c.at[0], c.at[1] + 40); }
    this.intent = { target, wait, left: PANEL_BY, since: 0 };
  }
  /** Turn to it, breathe, and only then look. */
  #intend(dt) {
    const { intent: n, player: p } = this, { kind, id } = n.target; n.left -= dt; n.since += dt;
    if (kind === 'guest' && n.since > .15) this.actors.get(id)?.look(p.x, p.y, false);
    if (!p.walking && p.view === p.wanted) n.wait -= dt;
    if (n.wait > 0 && n.left > 0) return;
    this.intent = null; bus.emit(kind === 'guest' ? 'talk' : 'inspect', { id });
  }
  /** A room that will not load leaves the player where they were, not in the dark. */
  recover = error => { console.error(error); this.busy = false; this.leaving = null; this.player?.halt(); this.cameras.main.fadeIn(FADE, 5, 6, 10); };

  /** What lies under a tap, generously. `slack` is a finger's width in room pixels. */
  targetAt(x, y, slack) {
    let best = null, score = Infinity;
    const offer = (d, size, target) => { if (d <= Math.max(size, slack) && d < score) { score = d; best = target; } };
    for (const id of this.guestIds) { const a = this.actors.get(id); if (!a.leaving) offer(outside(x, y, [a.x - 26, a.y - 185, a.x + 26, a.y + 6]) * .8, 14, { kind: 'guest', id }); }
    for (const [id, c] of Object.entries(this.#things)) if (this.#offered(id)) offer(Math.hypot(x - c.at[0], y - c.at[1]) * (game.found.has(id) ? 1.4 : 1), 46, { kind: 'clue', id });
    for (const s of this.signs) if (s.open) { const [lx, ly] = s.door.label; const near = [s.door.zone, [lx - 60, ly - 22, lx + 60, ly + 22], ...(s.text.alpha > .3 ? [s.area] : [])].map(b => outside(x, y, b)); offer(8 + Math.min(...near), 20, { kind: 'door', id: s.to }); }
    return best;
  }

  /** Walk to something and use it, or just walk. */
  goTowards(target, x, y, { held = false, touch = false } = {}) {
    const p = this.player; let to = { x, y };
    if (target?.kind === 'clue') { const [sx, sy] = this.#things[target.id].stand; to = { x: sx, y: sy }; }
    if (target?.kind === 'guest') { const a = this.actors.get(target.id), side = p.x < a.x ? -1 : 1; to = this.nav.free(a.x + side * 82, a.y + 6) ? { x: a.x + side * 82, y: a.y + 6 } : { x: a.x - side * 82, y: a.y + 6 }; }
    if (target?.kind === 'door') { const [x0, y0, x1, y1] = this.room.doors[target.id].zone; to = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; }
    const path = this.nav.path(p, to); if (!path) return;
    const end = path.at(-1), away = Math.hypot(p.x - end.x, p.y - end.y), again = !held && p.path && this.ring.at && Math.hypot(end.x - this.ring.at.x, end.y - this.ring.at.y) < 40;
    if (held && away < 24) return;
    this.intent = null;
    if (target && away < 10) { this.interact(target); return; }
    p.follow(path, ok => { if (ok && target && this.controls) this.interact(target, BEFORE_PANEL); });
    p.hurry = Boolean(again); this.waitUntil = touch && !p.walking ? this.time.now + TOUCH_WAIT : 0;
    this.#mark(end, held);
  }
  /** One ring on the floor shows where the detective is going to stand. */
  #mark(at, held) {
    const r = this.ring; if (!held || !r.at) { r.setPosition(at.x, at.y).setAlpha(this.calm ? .35 : .7).setScale(this.calm ? .42 : .12); }
    r.at = at; r.quiet = held;
  }
  #showRing(dt) {
    const r = this.ring, on = r.at && this.player.path && !this.busy, k = Math.min(1, dt * 12); if (!on) r.at = null; else r.setPosition(r.x + (r.at.x - r.x) * k, r.y + (r.at.y - r.y) * k);
    r.alpha += ((on ? (r.quiet ? .25 : .38) : 0) - r.alpha) * k; r.setScale(r.scaleX + (.42 - r.scaleX) * k);
  }

  // ------------------------------------------------------------------------------------------------ every frame

  update(time, ms) {
    if (!this.room || !this.player) return;
    const dt = Math.min(ms, 50) / 1000, p = this.player;
    const move = (a, dx, dy) => this.nav.step(a, dx, dy), glide = (a, dx, dy) => this.nav.step(a, dx, dy, true); // glide: guests do not hold these people up, furniture does
    for (const a of this.actors.values()) a.still = this.calm;
    let [ix, iy] = this.controls && !this.busy ? this.input2.direction() : [0, 0];
    if (ix || iy) { if (p.path) p.halt(); this.intent = null; p.hurry = this.input2.shift; }
    else if (this.busy && this.leaving && !p.path) [ix, iy] = this.leaving;
    else if (time >= this.waitUntil) [ix, iy] = p.steer();
    p.update(dt, ix, iy, move); this.#hear(p, 1);
    if (this.intent) this.#intend(dt);
    if (this.gathered) for (const id of this.party.slice(1)) this.#walk(this.actors.get(id), dt, glide, .3); else if (!game.online) this.#followers(time, dt, move, glide);
    if (game.online) this.#online(time, dt, glide);
    for (const id of this.guestIds) { const a = this.actors.get(id); if (!a) continue; this.#walk(a, dt, glide, .45); if (this.gathered) { if (!a.path) a.face(a.view0); } else if (!a.path && !a.leaving) this.#notice(a, dt); }
    if (this.controls && !this.busy) this.#idle(time, dt);
    this.#showRing(dt);
    const lanterns = [...new Set([...this.party, ...this.friends])].filter(id => this.actors.has(id)).map((id, i) => { const l = this.actors.get(id).lantern; l.power += ((i ? .34 : .92) * this.lights2.level - l.power) * Math.min(1, dt * 5); l.r = i ? 230 : 400; return l; });
    for (const a of this.actors.values()) a.castShadow(this.lights2.strongest(a.x, a.y, lanterns, a.lantern), dt);
    if (time > this.readAt) { this.readAt = time + LOOK_AGAIN; this.#readScreens(); }
    for (const a of this.actors.values()) a.veil += ((this.lens.hides(a.box) ? 0 : 1) - a.veil) * Math.min(1, dt * 6);
    this.lights2.update(time / 1000, lanterns); this.weather.update(dt); this.lens.update(dt, p);
    this.#signs(time / 1000, dt); if (this.murmur) this.#murmur(dt);
    if (!this.controls || this.busy) return;
    this.#findNear();
    // Walking into an open doorway goes through it; a door the player has just come in by must be left first.
    for (const s of this.signs) if (s.open && outside(p.x, p.y, s.door.zone) === 0 && p.walking) { this.interact({ kind: 'door', id: s.to }); break; }
  }

  #floorAt(x, y) { return this.room.soft.some(r => outside(x, y, r) === 0) ? 'soft' : this.room.ground; }

  /** Other people's steps are quieter the further off they are. */
  #hear(a, vol) { if (a.stepped) audio.play('step', { floor: this.#floorAt(a.x, a.y), vol: vol * a.stepped * Math.max(.2, 1 - Math.hypot(a.x - this.player.x, a.y - this.player.y) / EARSHOT), foot: a.side }); }
  #walk(a, dt, glide, vol) { a.update(dt, ...a.steer(), glide); this.#hear(a, vol); }

  /** A guest looks round a moment after somebody comes near, and turns to them only if they stay. */
  #notice(a, dt) {
    const p = this.player, d = Math.hypot(a.x - p.x, (a.y - p.y) * 1.3);
    if (d < PASSING && p.walking && this.controls && !this.murmur && this.time.now > this.passedAt) { this.passedAt = this.time.now + PASSING_EVERY; bus.emit('passed', { id: a.id }); }
    if (d < 185) { a.seen = (a.seen || 0) + dt; a.lost = 0; a.late ||= .25 + Math.random() * .35; } else if (d > 230) { a.lost = (a.lost || 0) + dt; a.seen = 0; }
    if (a.seen > .5 && d < 124) a.look(p.x, p.y, false); else if (a.seen > a.late) a.glance(p.x, p.y, a.view0);
    else if (a.lost > 1.5 && !a.away) { a.face(a.view0); a.late = 0; }
  }

  /** Nobody stands like a statue: now and then one person looks aside, and a detective left alone looks at what is in reach. */
  #idle(time, dt) {
    const p = this.player; p.idling = p.walking ? 0 : (p.idling || 0) + dt;
    if (p.idling > 2.5 && p.idling - dt <= 2.5) { const c = this.near?.kind === 'clue' && this.#things[this.near.id]?.at, g = this.near?.kind === 'guest' && this.actors.get(this.near.id); if (c) p.look(c[0], c[1] + 40); else if (g) p.look(g.x, g.y); }
    if (this.calm) return;
    if (this.aside) { const { a, back, view, until } = this.aside; if (time > until) { if (!a.walking && a.wanted === view) a.face(back); a.away = false; this.aside = null; } return; }
    this.asideAt ||= time + 9000;
    if (time < this.asideAt) return;
    this.asideAt = time + 9000 + Math.random() * 7000;
    const able = [...this.party, ...this.guestIds].map(id => this.actors.get(id)).filter(a => a && a.gait === 'stand' && !a.path && !a.leaving && !a.seen && (a !== p || (p.idling > 4 && !this.near))), a = able[Math.floor(Math.random() * able.length)];
    if (a) { const back = a.wanted, view = Actor.beside(back, Math.random() < .5 ? 1 : -1); this.aside = { a, back, view, until: time + 1400 }; a.away = true; a.face(view); }
  }

  /** The other detectives keep to the leader's footsteps, a loose group a little way back. */
  #followers(time, dt, move, glide) {
    const p = this.player, t = this.trail, last = t.at(-1), resting = [];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 12) { t.push({ x: p.x, y: p.y }); if (t.length > 60) t.shift(); }
    this.party.slice(1).forEach((id, i) => {
      const a = this.actors.get(id);
      if (a.path) a.update(dt, ...a.steer(), glide); // on the way in from the door
      else {
        // A step or two to and fro by the leader sets nobody else in motion.
        if (p.walking && a.rest && Math.hypot(p.x - a.from.x, p.y - a.from.y) < LEAVE_BE) a.after = 0;
        else if (p.walking) { a.rest = null; a.after = (a.after || 0) + dt; } else a.after = 0;
        const goal = a.rest || this.#place(i), away = Math.hypot(goal.x - a.x, goal.y - a.y), close = Math.abs(p.x - a.x) < ROOM_EACH[0] && Math.abs(p.y - a.y) < ROOM_EACH[1];
        if (!p.walking && (!a.rest || Math.abs(p.x - a.rest.x) < ROOM_EACH[0] && Math.abs(p.y - a.rest.y) < ROOM_EACH[1])) { a.rest = this.#clearSpot(a, i, resting); a.from = { x: p.x, y: p.y }; }
        // A leader who comes back is given way to.
        if (p.walking && close && !a.walking && !a.asideTo) { const n = Math.hypot(p.vx, p.vy) || 1; a.asideTo = [40, -40, 64, -64].map(k => ({ x: a.x - p.vy / n * k, y: a.y + p.vx / n * k })).find(q => this.nav.clear(a, q)); }
        const to = a.asideTo || goal, off = Math.hypot(to.x - a.x, to.y - a.y), rests = Boolean(a.asideTo || a.rest || !p.walking);
        const go = a.walking || (rests ? off > 5 : away > 34 && a.after > SET_OFF * (i + 1));
        a.led = Math.max(150, p.speed); const was = { x: a.x, y: a.y };
        a.update(dt, ...(go ? a.chase(this.nav.lead(a, to), to, rests ? 1 : between(off / 24, .3, 1.25), rests) : [0, 0]), a.held > .4 ? glide : move);
        a.held = go && a.walking && Math.hypot(a.x - was.x, a.y - was.y) < .3 ? (a.held || 0) + dt : Math.max(0, (a.held || 0) - dt * .5);
        if (a.asideTo && (off < 6 || !a.walking && a.since > .3)) { a.asideTo = null; if (a.rest) a.rest = { x: a.x, y: a.y }; }
        if (away > 400 || a.held > 1.5) this.#hop(a, goal);
        // Each turns to the leader in their own time.
        if (a.walking || p.walking) a.lookIn = .3 + Math.random() * .6; else if ((a.lookIn -= dt) < 0 && !a.away) a.look(p.x, p.y, false);
      }
      resting.push(a.rest || a);
      if (a.stepped && time > (this.quietUntil || 0)) { this.quietUntil = time + 120; this.#hear(a, .3); } // four detectives do not sound like a crowd
    });
  }
  /** Where companion number i walks: a way back along the trail, and a little to one side. */
  #place(i, aside = i % 2 ? 1 : -1) {
    const t = this.trail, n = Math.max(0, t.length - 1 - Math.round(PLACES[i] / 12)), at = t[n], to = t[Math.min(t.length - 1, n + 3)], d = Math.hypot(to.x - at.x, to.y - at.y) || 1;
    const side = { x: at.x - (to.y - at.y) / d * ASIDE * aside, y: at.y + (to.x - at.x) / d * ASIDE * aside };
    return this.nav.floor(side.x, side.y) ? side : at;
  }
  /** Where they come to rest: near their place, but not inside anybody, nor in a doorway. */
  #clearSpot(a, i, others) {
    const p = this.player, goal = this.trail.length * 12 > PLACES[i] ? this.#place(i) : { x: a.x, y: a.y };
    const good = q => this.nav.free(q.x, q.y) && [p, ...others].every(o => Math.abs(o.x - q.x) >= ROOM_EACH[0] || Math.abs(o.y - q.y) >= ROOM_EACH[1]) && this.signs.every(s => outside(q.x, q.y, s.door.zone) > 10);
    for (const [dx, dy] of [[0, 0], [60, 0], [-60, 0], [0, 34], [0, -34], [60, 34], [-60, 34], [60, -34], [-60, -34], [120, 0], [-120, 0], [0, 68], [0, -68]]) { const q = { x: goal.x + dx, y: goal.y + dy }; if (good(q)) return q; }
    return goal;
  }
  /** Somebody who is much too far away fades out there and in here. */
  #hop(a, to) {
    if (a.hopping) return; a.hopping = true;
    this.tweens.add({ targets: a, alpha: 0, duration: 160, onComplete: () => { a.x = to.x; a.y = to.y; a.way = a.rest = a.asideTo = null; a.held = 0; this.tweens.add({ targets: a, alpha: 1, duration: 160, onComplete: () => { a.hopping = false; } }); } });
  }

  /** Online: tells the others where this detective is, and walks theirs to where their players last were. */
  #online(time, dt, glide) {
    const p = this.player;
    if (!this.busy && !this.gathered && time > this.sentAt) {
      const at = { room: this.roomId, x: Math.round(p.x), y: Math.round(p.y), view: p.wanted, go: p.walking }, key = Object.values(at).join();
      if (key !== this.sent || time > this.sentAt + STILL) { this.sent = key; this.sentAt = time + TELL; bus.emit('at', at); }
    }
    if (this.gathered || this.busy) return;
    for (const [id, at] of online.places) {
      const a = this.actors.get(id), present = at.room === this.roomId && online.here(id) && id !== p.id;
      if (present && !a) this.#meet(id);
      else if (!present && a && this.friends.has(id) && !a.leaving) { // out by the door they took, if it can be known
        a.leaving = true; const { arrive: [x, y] } = this.#doorTowards(at.room !== this.roomId && rooms[at.room] ? at.room : null), gone = () => this.tweens.add({ targets: a, alpha: 0, duration: 300, onComplete: () => this.#part(id, a) });
        if (at.room !== this.roomId && Math.hypot(x - a.x, y - a.y) < 260) a.follow(this.nav.path(a, { x, y }) || [], gone); else gone();
      }
    }
    for (const id of [...this.friends]) {
      const a = this.actors.get(id), at = online.places.get(id), away = Math.hypot(at.x - a.x, at.y - a.y);
      if (!a.goal || a.goal.x !== at.x || a.goal.y !== at.y) { a.goal = at; a.goalAt = time; }
      if (a.leaving) { this.#walk(a, dt, glide, .35); a.tag.setPosition(a.x, a.box[1]).setAlpha(a.shown); continue; }
      const rests = !at.go || time - a.goalAt > 600, go = a.walking || away > 5; // round the furniture, not through it
      if (away > 320) this.#hop(a, at);
      a.led = 150 + between(away - 30, 0, 60);
      a.update(dt, ...(go ? a.chase(this.nav.lead(a, at), at, rests ? 1 : between(away / 26, .3, 1.3), rests) : [0, 0]), glide);
      if (!a.walking) a.face(at.view);
      this.#hear(a, .35);
      const unit = this.lens.ratio / this.lens.zoom;
      if (a.saidUntil < time) { a.saidUntil = Infinity; a.tag.setText(game.nameOf(id)); }
      a.tag.setPosition(a.x, Math.max(a.box[1] - 4 * unit, this.lens.view.y + (this.lens.head + 34) * unit)).setScale(.5 * unit).setAlpha(a.shown * (this.controls || a.saidUntil < Infinity ? .95 : 0));
    }
  }
  /** Words over a guest's head for a few seconds. */
  mutter(id, words, seconds) {
    const a = this.actors.get(id); if (!a || a.leaving) return;
    this.murmur?.text.destroy();
    this.murmur = { a, until: this.time.now + seconds * 1000, text: this.add.text(a.x, a.y, `“${words}”`, { fontFamily: FONT, fontSize: '34px', fontStyle: 'italic', color: '#f0e6cf', stroke: '#0a0806', strokeThickness: 7, align: 'center', wordWrap: { width: 460 } }).setOrigin(.5, 1).setDepth(DEPTH.sign).setAlpha(0) };
  }
  #murmur(dt) {
    const { a, text, until } = this.murmur, v = this.lens.view, unit = this.lens.ratio / this.lens.zoom, half = text.width * .25 * unit, on = this.time.now < until && this.controls && !this.busy && !a.leaving;
    text.setScale(.5 * unit).setPosition(between(a.x, v.x + half + 8 * unit, v.x + v.w - half - 8 * unit), Math.max(a.box[1] - 6 * unit, v.y + (this.lens.head + 16) * unit + text.height * .5 * unit));
    text.alpha += ((on ? 1 : 0) - text.alpha) * Math.min(1, dt * 7);
    if (!on && text.alpha < .03) { text.destroy(); this.murmur = null; }
  }
  async #meet(id) {
    const { roomId } = this;
    if (this.meeting.has(id)) return;
    this.meeting.add(id);
    try { await load(this.textures, [`sheet:${id}`]); } catch { return; } finally { this.time.delayedCall(500, () => this.meeting.delete(id)); }
    const at = online.places.get(id);
    if (this.roomId !== roomId || this.busy || this.gathered || this.actors.has(id) || at?.room !== roomId) return;
    const a = new Actor(this, id, at); a.alpha = 0; this.tweens.add({ targets: a, alpha: 1, duration: 300 });
    a.tag = this.add.text(at.x, at.y, game.nameOf(id), { fontFamily: FONT, fontSize: '32px', color: '#ffe7bd', stroke: '#0a0806', strokeThickness: 7, align: 'center', wordWrap: { width: 520 } }).setOrigin(.5, 1).setDepth(DEPTH.sign);
    a.saidUntil = Infinity;
    this.actors.set(id, a); this.friends.add(id);
  }
  #part(id, a) { a.tag.destroy(); a.destroy(); if (this.actors.get(id) === a) { this.actors.delete(id); this.friends.delete(id); } }
  /** Words over a friend's head for a few seconds, if they are in the room. */
  speech(id, words) { const a = this.friends.has(id) && this.actors.get(id); if (a) { a.tag.setText(`${game.nameOf(id)}\n“${words.length > 90 ? `${words.slice(0, 88)}…` : words}”`); a.saidUntil = this.time.now + 3500 + words.length * 45; } }

  /** Clue glints brighten as the lantern nears; door names sit quietly until somebody is close. */
  #signs(t, dt) {
    const p = this.player, unit = this.lens.ratio / this.lens.zoom, show = this.controls && !this.busy, bodies = [...this.actors.values()].map(a => a.box);
    for (const g of this.glints) {
      const near = 1 - between((Math.hypot(p.lantern.x - g.c.at[0], p.y - 40 - g.c.at[1]) - 70) / 330, 0, 1), beat = this.calm ? .7 : .6 + .4 * Math.sin(t * 2.2 + g.seed);
      const behind = bodies.some(([x0, y0, x1, y1]) => g.c.at[0] > x0 && g.c.at[0] < x1 && g.c.at[1] > y0 && g.c.at[1] < y1 - 20); // somebody stands in front of it
      const want = show && !behind ? (g.marked ? .75 + .25 * beat : (.24 + .7 * near) * beat) : 0;
      g.star.alpha += (want - g.star.alpha) * Math.min(1, dt * 6);
      g.star.setScale(Math.max(1, unit * .85) * (g.marked ? .85 : .36 + .34 * near) * (.88 + .12 * beat)).setAngle(this.calm ? 0 : Math.sin(t * .7 + g.seed) * 12);
    }
    const v = this.lens.view, W = v.w / v.unit, H = v.h / v.unit;
    const people = [...this.actors.values()].map(a => a.box.map((q, i) => (q - (i % 2 ? v.y : v.x)) / v.unit)), taken = [...this.hud];
    for (const s of this.signs) {
      const on = this.near?.kind === 'door' && this.near.id === s.to, [x, y] = s.door.label.map((q, i) => (q - (i ? v.y : v.x)) / v.unit);
      // A doorway out of view has its name at the edge of the screen on that side, with an arrow.
      const overX = Math.max(-x, x - W), overY = Math.max(-y, y - H), away = Math.max(overX, overY) > 0, dx = away && overX >= overY ? Math.sign(x) : 0, dy = away && !dx ? Math.sign(y) : 0;
      const half = s.text.width / 4, hw = half + (dx ? 20 : 4), hh = 15 + (dy ? 14 : 0), cx = between(x, hw + 8, W - hw - 8), cy = between(y, hh + 8, H - hh - 8);
      s.lift += (this.#clearOf(dx ? [...taken, ...people] : taken, cx, cy, hw, hh, H) - cy - s.lift) * (s.text.alpha < .05 ? 1 : Math.min(1, dt * 14));
      if (s.open) taken.push([cx - hw, cy + s.lift - hh, cx + hw, cy + s.lift + hh]);
      const sy = cy + s.lift, put = (o, px, py) => o.setPosition(v.x + px * v.unit, v.y + py * v.unit);
      put(s.text, cx - dx * 10, sy - dy * 7).setScale(.5 * v.unit);
      put(s.arrow, cx + dx * (half + 6), sy + dy * 14).setScale(.5 * v.unit).setRotation(Math.atan2(dy, dx));
      s.area = [v.x + (cx - hw) * v.unit, v.y + (sy - hh) * v.unit, v.x + (cx + hw) * v.unit, v.y + (sy + hh) * v.unit];
      const hidden = covered(s.area, [p.x - 40, p.y - 190, p.x + 40, p.y]) > .05 // never across the player's face
        || this.hud.some(b => covered([cx - hw, sy - hh, cx + hw, sy + hh], b) > .02); // nor across words that have just come up: it fades, and comes back clear of them
      s.text.alpha += ((s.open && show && !hidden && !on ? (away ? .8 : .62) : 0) - s.text.alpha) * Math.min(1, dt * 6);
      s.arrow.setAlpha(away ? s.text.alpha : 0);
    }
  }

  /** The height at which a name of this size misses every one of these boxes. */
  #clearOf(boxes, x, y, hw, hh, H) {
    for (let pass = 0; pass < 4; pass++) for (const b of boxes) if (covered([x - hw, y - hh, x + hw, y + hh], b)) y = b[1] + b[3] > H ? b[1] - hh - 6 : b[3] + hh + 6;
    return y;
  }

  #readScreens() {
    if (this.lens.focus) { this.lens.reframe(); return; }
    if (!this.controls) return;
    this.hud = hudBoxes();
    const { head, foot } = hudDepth(); // the deepest seen is kept, so the view does not bob
    this.lens.head = Math.max(this.lens.head, head); this.lens.foot = Math.max(this.lens.foot, foot);
  }

  // ------------------------------------------------------------------------------------------------ showing people

  /** Lean in on a guest or a clue, beside whatever panel opens over the room. */
  closeUp(id) {
    const a = this.actors.get(id), p = this.player, at = this.room.clues[id]?.at, join = (q, r) => [Math.min(q[0], r[0]), Math.min(q[1], r[1]), Math.max(q[2], r[2]), Math.max(q[3], r[3])];
    if (a) this.lens.frame([join(a.box, p.box)]);
    else if (at) this.lens.frame([join([at[0] - 40, at[1] - 30, at[0] + 40, at[1] + 30], p.box), p.box]);
    else this.lens.closeUp(null);
  }

  /** Everybody in the hall, guests on one side and detectives on the other. Resolves once they are standing there. */
  async gather() {
    if (this.gathered) return;
    this.before = this.room && { roomId: this.roomId, spots: Object.fromEntries(this.party.map(id => { const { x, y, wanted } = this.actors.get(id); return [id, { x, y, view: wanted }]; })) };
    const { wanted } = this; this.setControls(false); this.wanted = wanted;
    this.everyone = true; this.setParty(this.party[0]);
    const { heart } = circle, ring = circle.detectives[this.party.length], spots = {}, held = {};
    this.party.forEach((id, i) => { held[id] = { x: ring[i][0], y: ring[i][1] }; });
    for (const [id, [x, y]] of Object.entries(circle.guests)) held[id] = { x, y };
    // They are seen coming the last few steps, unless movement is to be kept down.
    const back = game.settings.reducedMotion ? 0 : 110;
    for (const [id, h] of Object.entries(held)) {
      const side = Math.abs(h.x - heart.x) > Math.abs(h.y - heart.y) * 1.1; h.view = side ? (h.x > heart.x ? 'left' : 'right') : 'front';
      spots[id] = { x: h.x + Math.sign(h.x - heart.x) * back, y: h.y, view: h.x > heart.x ? 'left' : 'right' };
    }
    await this.enter('hall', null, { spots, gathered: held });
    while (Object.keys(held).some(id => !this.actors.has(id))) await new Promise(done => this.events.once('update', done));
    const everyone = Object.entries(held).map(([id, h]) => ({ a: Object.assign(this.actors.get(id), { x: spots[id].x, y: spots[id].y }), h }));
    const xs = Object.values(held).map(h => h.x), ys = Object.values(held).map(h => h.y);
    this.lens.frame([[Math.min(...xs) - 46, Math.min(...ys) - 196, Math.max(...xs) + 46, Math.max(...ys) + 14]], { all: true, strength: 1.3 });
    this.lens.snap(this.player); if (!this.calm) this.lens.now = Math.max(this.lens.cover, this.lens.now * .93);
    await Promise.all(everyone.map(({ a, h }) => new Promise(done => a.follow([h], () => { a.x = h.x; a.y = h.y; a.view0 = h.view; a.face(h.view); done(); }))));
    await new Promise(done => this.time.delayedCall(this.calm ? 100 : 500, done));
  }

  /** Put everybody back where they were before gather(). */
  async disperse() {
    if (!this.gathered) return;
    const { before } = this; this.before = null; this.everyone = false; this.setParty(this.party[0]);
    if (before) { await this.enter(before.roomId, null, { spots: before.spots }); this.setControls(this.wanted); return; }
    await this.fade('Out'); this.#clear(); this.gathered = null; this.room = this.roomId = null; this.lens.closeUp(null);
  }
}
