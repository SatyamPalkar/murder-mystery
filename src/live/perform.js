// How a guest behaves: where they look, when they blink, how they breathe, what their hands do, and the shapes their lips make.
// What happens during a line comes from direct.js, as a list of timed cues.
import { Quaternion, Vector3 } from '../../vendor/three/three.module.min.js';
import { readClip } from './figure.js';

const RAD = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rand = (a, b) => a + Math.random() * (b - a);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Slow, smooth, never repeating: for all the small movements nobody makes on purpose. */
const drift = (t, seed) => Math.sin(t * .73 + seed) * .5 + Math.sin(t * 1.31 + seed * 2.1) * .3 + Math.sin(t * 2.17 + seed * 3.7) * .2;
/** A value that follows its target the way a body does: with weight, and without overshooting. */
class Follow {
  constructor(x = 0, speed = 8) { this.x = x; this.v = 0; this.to = x; this.speed = speed; }
  step(dt) { const w = this.speed, a = w * w * (this.to - this.x) - 2 * w * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }
}

// ------------------------------------------------------------------------------------------------- expressions
const both = (name, v, w = v) => ({ [`${name}Left`]: v, [`${name}Right`]: w });
const REST = {
  vera: { ...both('EyeSquint', .14), ...both('EyeBlink', .10), ...both('MouthSmile', .26, .20), MouthClose: .16, BrowInnerUp: .14 },
  felix: { ...both('EyeSquint', .12), ...both('EyeBlink', .06), MouthClose: .10, ...both('MouthSmile', .14, .04) },
  iris: { ...both('EyeSquint', .06), ...both('EyeBlink', .04), MouthClose: .14, BrowInnerUp: .16 },
};
const MOODS = {
  calm: { ...both('MouthSmile', .16, .10) },
  wry: { ...both('MouthSmile', .48, .18), MouthDimpleLeft: .35, BrowOuterUpRight: .42, ...both('EyeSquint', .30, .26) },
  guarded: { ...both('BrowDown', .40, .26), ...both('EyeSquint', .30), ...both('MouthPress', .45), MouthDimpleLeft: .2 },
  proud: { ...both('BrowOuterUp', .30), ...both('EyeBlink', .26), ...both('MouthSmile', .14, .04), MouthShrugLower: .15 },
  recalling: { ...both('BrowDown', .16, .10), ...both('EyeSquint', .30), ...both('MouthPress', .18) },
  soft: { BrowInnerUp: .62, ...both('MouthSmile', .26, .20), ...both('EyeSquint', .28), ...both('EyeBlink', .18) },
  shaken: { BrowInnerUp: .95, ...both('BrowOuterUp', .06), ...both('EyeWide', .10), ...both('MouthStretch', .18), ...both('MouthFrown', .42, .36), ...both('MouthPress', .22), MouthShrugLower: .25 },
  angry: { ...both('BrowDown', .85, .80), ...both('EyeSquint', .22), ...both('EyeWide', .30), ...both('NoseSneer', .34, .26), ...both('MouthFrown', .34), ...both('MouthPress', .42), JawForward: .22 },
};
const FELT = 1.35; // how plainly a mood shows
// Where they look: degrees to their left, and up, from you.
export const LOOKS = { you: [0, 0], aside: [24, -2], recall: [16, 9], down: [9, -15], own: [9, -21], away: [-20, -6], others: [28, 1] };
const PACE = { calm: [13, 1], wry: [13, 1], proud: [12, 1], guarded: [14, .9], recalling: [12, 1.1], soft: [12, 1.25], shaken: [20, 1.5], angry: [22, 1.6] }; // breaths a minute, and how deep
// How each of them is when nobody is speaking: how much they move, and how long between one thing and the next.
const NATURE = { vera: { still: 1, wait: [2.6, 5.5], fidget: .14 }, felix: { still: .8, wait: [1.8, 4.2], fidget: .16 }, iris: { still: 1.2, wait: [2.4, 4.8], fidget: .22 } };

export const VISEME = { PP: 1, FF: .95, TH: .8, DD: .7, KK: .65, CH: .85, SS: .75, nn: .7, RR: .75, aa: .78, E: .75, I: .75, O: .9, U: .9 };
export const LETTERS = { a: 'aa', e: 'E', i: 'I', y: 'I', o: 'O', u: 'U', w: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', t: 'DD', d: 'DD', k: 'KK', g: 'KK', c: 'KK', s: 'SS', z: 'SS', n: 'nn', l: 'nn', r: 'RR', j: 'CH' };

export class Performer {
  constructor(figure) {
    const names = figure.names;
    this.a = figure; this.t = 0; this.nb = figure.nb; this.parents = figure.parents; this.nature = NATURE[figure.id];
    // Which part of the body each joint belongs to, and how late it joins a movement: the shoulder first, the fingers last.
    this.part = names.map(n => (/Clavicle|UpperArm|Forearm|Hand|Finger/.test(n) ? 'arm' : /Spine|Neck|Head/.test(n) ? 'trunk' : 'hips'));
    if (figure.id === 'felix') names.forEach((n, i) => { if (/^L (UpperArm|Forearm|Hand|Finger)/.test(n)) this.part[i] = 'kept'; }); // the cuff that he does not want looked at
    this.late = names.map(n => (/Finger/.test(n) ? .16 : /Hand/.test(n) ? .11 : /Forearm/.test(n) ? .05 : 0));
    const set = () => names.map(() => new Quaternion());
    this.q = set(); this.idle = set(); this.arms = set(); this.from = set(); this.last = set(); this.hip = new Vector3(); this.hip0 = new Vector3();
    this.kept = set(); readClip(figure.clips.rest, 0, this.nb, this.kept, this.hip);
    this.face = {}; this.pose = { rest: REST[figure.id] };
    const chain = []; for (let i = figure.at.Head; i >= 0; i = figure.parents[i]) chain.unshift(i);
    this.headRest = new Quaternion(); for (const k of chain) this.headRest.multiply(new Quaternion(...figure.rest[k].slice(0, 4))); this.headRestInv = this.headRest.clone().invert();
    this.reset('calm');
  }
  /** As they are when somebody walks up to them. */
  reset(mood) {
    const t = this.t;
    this.source = { clip: 'rest', at: 0, speed: 0 }; this.changed = t - 9; this.took = .01; this.mood = mood; this.trunk = 0;
    this.look = { yaw: new Follow(0, 7), pitch: new Follow(0, 7), eyeYaw: 0, eyePitch: 0, to: LOOKS.you, jy: 0, jp: 0, next: 0 };
    for (const [k, speed] of [['tilt', 4], ['chin', 5], ['nod', 11], ['brow', 9], ['lean', 4.5], ['push', 2], ['speech', 12]]) this[k] = new Follow(0, speed);
    this.blinkAt = t - 9; this.blinkLen = .27; this.nextBlink = t + 1.2; this.phase = Math.random(); this.gulp = -9; this.sip = 0;
    this.ambient = t + 3; this.settling = this.fiddle = 0; this.line = null; this.fired = 0; this.typed = null; this.face = {};
  }
  /** Takes up a held pose, or starts a recorded movement, from whatever the arms are doing now. */
  hands(clip, { at = 0, speed = 0, took = .8 } = {}) { this.arms.forEach((q, i) => this.from[i].copy(q)); this.source = { clip, at, speed }; this.changed = this.t; this.took = took; }
  cue(c) {
    if (c.mood) this.mood = c.mood;
    if (c.look) { const old = this.look.to, to = this.look.to = LOOKS[c.look]; if (Math.hypot(old[0] - to[0], old[1] - to[1]) > 14 && Math.random() < .75) this.blink(); this.look.jy = this.look.jp = 0; this.look.next = this.t + .5; }
    if (c.hands && (c.hands !== 'rest' || this.source.clip !== 'rest')) this.hands(c.hands, { took: c.took || .8 });
    if (c.move) { const [clip, at, speed = 1] = c.move, { from } = this.a.clips[clip]; this.hands(clip, { at: from[Math.floor(at * from.length) % from.length], speed, took: c.took || .55 }); }
    for (const k of ['tilt', 'chin', 'lean', 'push']) if (k in c) this[k].to = c[k];
    if (c.nod) this.nod.v += c.nod * 14;
    if (c.brow) this.brow.v += c.brow * 22;
    if (c.breathe) this.sip = c.breathe;
    if (c.blink) this.blink();
    if (c.slow) this.blink(.55);
    if (c.swallow) this.gulp = this.t;
    if (c.hold) this.nextBlink = this.t + c.hold;
  }
  blink(len = .27) { if (this.t - this.blinkAt < .3) return; this.blinkAt = this.t; this.blinkLen = len; this.nextBlink = this.t + (Math.random() < .14 ? .42 : rand(2, 5.6) * (this.mood === 'shaken' ? .55 : 1)); }
  /** Begins a line: {cues, shapes, dur}, and a clock that says how far into it we are, in seconds. `level` says how loud it is just then. */
  start(line) { this.line = line; this.fired = 0; this.settling = 0; this.fiddle = 0; this.typed = null; }
  stop() { if (!this.line) return; this.line = null; this.typed = null; this.ambient = this.t + 2.6; this.settling = this.t + 1.6; }
  /** A letter has been typed, where there is no voice to hear. */
  letter(c) { const v = LETTERS[c.toLowerCase()]; this.typed = v ? { v, at: this.t } : null; }

  step(dt, eye) { // eye: where the viewer is, in the room
    dt = Math.min(dt, .05); this.t += dt; const t = this.t, { line } = this;
    let level = 0, heard = null, time = 0;
    if (line) {
      time = line.clock();
      while (this.fired < line.cues.length && line.cues[this.fired][0] <= time) this.cue(line.cues[this.fired++][1]);
      if (time >= 0 && time < line.dur) { heard = line; level = clamp(line.level() / .2, 0, 1.2); }
    } else this.idleAway(t);
    this.speech.to = heard ? 1 : 0; const talking = clamp(this.speech.step(dt), 0, 1);
    this.body(dt, t); this.head(dt, t, talking, level, eye); this.expression(dt, t, talking, level, heard, time);
  }

  /** Nobody is talking: they are still somewhere, thinking something. */
  idleAway(t) {
    if (this.settling && t > this.settling) { this.settling = 0; this.cue({ look: 'you', tilt: 2, chin: 0, lean: 0, push: 0, hands: 'rest', took: 1.2 }); }
    if (this.fiddle && t > this.fiddle) { this.hands('own2', { took: .7 }); this.fiddle = 0; }
    if (t < this.ambient) return;
    const w = Math.random(), { fidget } = this.nature; this.ambient = t + rand(...this.nature.wait);
    if (this.look.to !== LOOKS.you) this.cue({ look: 'you', tilt: rand(-3, 4) });
    else if (w < fidget) { if (this.source.clip === 'rest') { this.cue({ hands: 'own', took: 1.2, look: 'own' }); this.fiddle = t + 1.3; this.ambient = t + 2.2; this.settling = t + 4.4; } }
    else if (w < .42) this.cue({ look: 'aside', tilt: rand(-4, 4) });
    else if (w < .60) this.cue({ look: 'down', breathe: 1 });
    else if (w < .72) this.cue({ look: 'others' });
    else if (w < .82) this.cue({ look: 'recall' });
    else this.cue({ tilt: rand(-5, 5), breathe: .8 });
  }

  body(dt, t) {
    const { a, nb, q, idle, arms, source } = this, c = a.clips;
    readClip(c.idle, t, nb, idle, this.hip);
    const reading = c[source.clip], since = t - this.changed; readClip(reading, Math.min(source.at + since * source.speed, reading.dur), nb, q, this.hip0);
    const isMove = source.speed > 0; this.trunk = lerp(this.trunk, isMove ? .55 * ease(since / this.took) : 0, 1 - Math.exp(-dt * 6));
    for (let i = 0; i < nb; i++) {
      const b = a.bones[i].quaternion;
      if (this.part[i] === 'kept') b.copy(this.kept[i]);
      else if (this.part[i] === 'arm') { arms[i].copy(this.from[i]).slerp(q[i], ease((since - this.late[i]) / this.took)); b.copy(arms[i]); }
      else { b.copy(idle[i]); if (this.part[i] === 'trunk') { if (isMove) this.last[i].copy(q[i]); if (this.trunk > .001) b.slerp(this.last[i], this.trunk); } }
    }
    a.bones[0].position.copy(this.hip);
    // ---- breath: the ribs open, the shoulders ride up on them
    const [rate, deep] = PACE[this.mood]; this.phase += dt * rate / 60 * (this.sip > 0 ? 2.6 : 1); this.sip = Math.max(0, this.sip - dt * 1.8);
    const b = (.5 - .5 * Math.cos(this.phase * 2 * Math.PI)) * deep + this.sip * .35;
    const w = this.world = []; for (let i = 0; i < nb; i++) { const p = this.parents[i]; w[i] = p < 0 ? a.bones[i].quaternion.clone() : w[p].clone().multiply(a.bones[i].quaternion); }
    const lean = this.lean.step(dt), more = 1 / this.nature.still;
    this.turn('Spine1', X, (lean * .5 - 1.0 * b + .5 * more * drift(t * .5, 3)) * RAD); this.turn('Spine1', Y, 1.2 * more * drift(t * .33, 8) * RAD); this.turn('Spine2', X, (lean * .5 - 1.5 * b) * RAD); this.turn('L Clavicle', Z, 4.2 * b * RAD); this.turn('R Clavicle', Z, -4.2 * b * RAD);
  }
  /** Turns a joint about an axis of the room, and what hangs from it. */
  turn(name, axis, angle) { const i = this.a.at[name]; this.setWorld(i, new Quaternion().setFromAxisAngle(axis, angle).multiply(this.world[i])); }
  setWorld(i, Q) {
    const p = this.parents[i], P = p < 0 ? new Quaternion() : this.world[p]; this.a.bones[i].quaternion.copy(P.clone().invert().multiply(Q));
    this.world[i] = Q; for (let k = i + 1; k < this.nb; k++) if (this.parents[k] >= 0) this.world[k] = this.world[this.parents[k]].clone().multiply(this.a.bones[k].quaternion);
  }

  head(dt, t, talking, level, eye) {
    const { a, look } = this, more = 1 / this.nature.still; a.root.updateMatrixWorld(true);
    const at = new Vector3().setFromMatrixPosition(a.bones[a.at.Head].matrixWorld); at.y += .09; at.z += .06; const d = eye.clone().sub(at).normalize(), yaw0 = Math.atan2(d.x, d.z) / RAD, pitch0 = Math.asin(d.y) / RAD;
    if (t > look.next) { look.next = t + rand(.3, look.to === LOOKS.you ? 1.5 : .9); const s = look.to === LOOKS.you ? 1.5 : 3; look.jy = rand(-s, s); look.jp = rand(-s, s) * .6; }
    // The eyes arrive first; the head follows with part of the way.
    const k = 1 - Math.exp(-dt * 38); look.eyeYaw += (look.to[0] + look.jy - look.eyeYaw) * k; look.eyePitch += (look.to[1] + look.jp - look.eyePitch) * k;
    look.yaw.to = look.to[0] * .58; look.pitch.to = look.to[1] * .5; this.nod.to = talking ? -2.6 * level : 0;
    const yaw = yaw0 + look.yaw.step(dt) + more * (1.5 * drift(t * .6, 1) + talking * 1.6 * drift(t * 1.5, 5)), pitch = pitch0 * .8 - 3 + look.pitch.step(dt) - this.nod.step(dt) + this.chin.step(dt) + more * (1.0 * drift(t * .55, 2) + talking * drift(t * 1.7, 6)), roll = this.tilt.step(dt) + more * 1.1 * drift(t * .45, 4);
    const want = new Quaternion().setFromAxisAngle(Y, yaw * RAD).multiply(new Quaternion().setFromAxisAngle(X, -pitch * RAD)).multiply(new Quaternion().setFromAxisAngle(Z, roll * RAD)).multiply(this.headRest);
    const H = a.at.Head, N = a.at.Neck, off = want.clone().multiply(this.world[H].clone().invert()); this.setWorld(N, new Quaternion().slerp(off, .42).multiply(this.world[N])); this.setWorld(H, want);
    // ---- the eyes, inside the head
    const carried = want.clone().multiply(this.headRestInv), g = new Quaternion().setFromAxisAngle(Y, (yaw0 + look.eyeYaw) * RAD).multiply(new Quaternion().setFromAxisAngle(X, -(pitch0 + look.eyePitch) * RAD)), f = Z.clone().applyQuaternion(g).applyQuaternion(carried.clone().invert());
    const y = clamp(Math.atan2(f.x, f.z) / RAD, -27, 27), p = clamp(Math.asin(f.y) / RAD, -20, 14); this.gaze = [y, p];
    ['EyeL', 'EyeR'].forEach((n, i) => { const e = carried.clone().multiply(new Quaternion().setFromAxisAngle(Y, (y + (i ? 1.1 : -1.1)) * RAD)).multiply(new Quaternion().setFromAxisAngle(X, -p * RAD)); a.bones[a.at[n]].quaternion.copy(want.clone().invert().multiply(e)); });
  }

  expression(dt, t, talking, level, heard, time) {
    const { a } = this, want = { ...this.pose.rest }, mood = MOODS[this.mood];
    for (const k in mood) want[k] = Math.max(want[k] || 0, Math.min(1.05, mood[k] * FELT));
    const add = (k, v) => { want[k] = (want[k] || 0) + v; };
    const br = this.brow.step(dt) + talking * level * .10; add('BrowInnerUp', br * .6); add('BrowOuterUpLeft', br * .7); add('BrowOuterUpRight', br * .7);
    if (this.mood === 'shaken') { add('MouthFrownLeft', .10 * drift(t * 7, 1)); add('MouthShrugLower', .16 * Math.max(0, drift(t * 6, 2))); }
    add('BrowDownLeft', .03 * drift(t, 9)); add('MouthSmileLeft', .03 * drift(t * .8, 11));
    const g = t - this.gulp; if (g < .7) { const s = Math.sin(Math.PI * clamp(g / .7, 0, 1)); want.MouthPressLeft = want.MouthPressRight = .6 * s; want.JawForward = .1 * s; }
    add('NoseSneerLeft', this.sip * .06); if (!talking) add('JawOpen', this.sip * .06);
    for (const k of ['MouthClose', 'MouthPressLeft', 'MouthPressRight', 'MouthShrugLower']) want[k] = (want[k] || 0) * (1 - .85 * talking);
    for (const k of ['MouthSmileLeft', 'MouthSmileRight', 'MouthFrownLeft', 'MouthFrownRight']) want[k] = (want[k] || 0) * (1 - .30 * talking);
    // Lids go with the eyes.
    const [y, p] = this.gaze, dn = clamp(-p / 22, 0, 1), up = clamp(p / 22, 0, 1);
    for (const s of ['Left', 'Right']) { want[`EyeLookDown${s}`] = dn; want[`EyeLookUp${s}`] = up; want[`EyeLookOut${s}`] = clamp((s === 'Left' ? y : -y) / 30, 0, 1); want[`EyeLookIn${s}`] = clamp((s === 'Left' ? -y : y) / 30, 0, 1); }
    const f = this.face; for (const k in want) (f[k] ||= new Follow(want[k], k.startsWith('Eye') ? 16 : k.startsWith('Brow') ? 9 : 7.5)).to = want[k];
    const inf = a.mesh.morphTargetInfluences, { dict } = a; inf.fill(0);
    for (const k in f) { if (!(k in want)) f[k].to = 0; inf[dict[k]] = clamp(f[k].step(dt), -.2, 1.1); }
    // ---- a blink: quick to shut, slower to open
    if (t > this.nextBlink) this.blink();
    const b = t - this.blinkAt, L = this.blinkLen, shut = b < L * .28 ? smooth(0, L * .28, b) : 1 - smooth(L * .42, L, b);
    for (const s of ['Left', 'Right']) { const i = dict[`EyeBlink${s}`]; inf[i] += (1 - inf[i]) * shut; inf[dict[`EyeSquint${s}`]] *= 1 - shut; inf[dict[`EyeWide${s}`]] *= 1 - shut; }
    // ---- the lips: every sound has its shape, and each shape leans into the next
    if (heard) this.lips(this.typed ? this.spelling() : heard.shapes, time, level, inf, dict);
  }
  /** With no voice to hear, the mouth goes by the letters as they are typed. */
  spelling() { const { v, at } = this.typed, ago = this.t - at; return ago > .16 ? [] : [[-1, 1e9, v, 1 - smooth(.06, .16, ago)]]; }
  lips(shapes, time, level, inf, dict) {
    const w = {};
    for (const [x, y, v, g] of shapes) {
      if (time < x - .09) break; if (time > y + .10) continue;
      const lip = v === 'PP' || v === 'FF', k = smooth(x - (lip ? .05 : .08), x + .02, time) * (1 - smooth(y - (lip ? .01 : .02), y + (lip ? .05 : .09), time)) * g; w[v] = Math.max(w[v] || 0, k);
    }
    const press = Math.max(w.PP || 0, w.FF || 0); let sum = 0; for (const v in w) { if (v !== 'PP' && v !== 'FF') w[v] *= 1 - .85 * press; sum += w[v]; }
    const strong = .62 + .38 * clamp(level, 0, 1); for (const v in w) inf[dict[`V_${v}`]] = w[v] / Math.max(1, sum) * VISEME[v] * (v === 'PP' || v === 'FF' ? 1 : strong);
    inf[dict.JawOpen] += .10 * level * (1 - press);
  }
}
