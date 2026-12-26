// Every sound in the house, made on the spot with WebAudio. Nothing plays, and nothing fails, before unlock().
import { renderNocturne, cough, SIDE } from './nocturne.js';

// How each room hears the weather, the record and itself. tone and muffle are the highest hertz that get through.
const ROOMS = {
  hall: { rain: .16, tone: 850, wind: .15, music: .42, muffle: 850, echo: .5 },
  music: { rain: .11, tone: 700, wind: .09, music: 1, muffle: 7000, echo: .3 },
  study: { rain: .24, tone: 1500, wind: .22, music: .24, muffle: 480, echo: .16, fire: 1, tick: 1 },
  garden: { rain: .5, tone: 2600, wind: .3, music: .4, muffle: 1000, echo: .42, water: 1, drip: 1 },
  gallery: { rain: .15, tone: 700, wind: .24, music: .26, muffle: 420, echo: .46 },
  cloakroom: { rain: .13, tone: 620, wind: .1, music: .2, muffle: 460, echo: .1 },
};
const PIANO = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 };

let ctx = null, master, sfx, music, beds, voices, echo, noise, brown, bed = {}, record = null, recordOn = true, recordBuffer = null, coughAt = 0, room = 'hall', nextTick = 0;
let volumes = { sound: .8, music: .6, voice: .9 }, ducked = 0; // how much of the record is left while something else matters, or 0
let hushed = false; // somebody is speaking aloud
let gale = false;   // a window is open on the storm

const now = () => ctx.currentTime;
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filter = (type, f, q = .7, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
const glide = (param, v, s = .8) => { param.cancelScheduledValues(now()); param.setTargetAtTime(v, now(), s / 3); };

function loop(buffer, to) { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(0, Math.random() * buffer.duration); return s; }

/** One shaped note. freq may be [from, to]. */
function tone(freq, { at = 0, len = .3, vol = .2, type = 'sine', attack = .005, to = sfx, wet = 0 } = {}) {
  const t = now() + at, o = ctx.createOscillator(), g = gain(0, to), [a, b] = [].concat(freq);
  o.type = type; o.frequency.setValueAtTime(a, t); if (b) o.frequency.exponentialRampToValueAtTime(b, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g); if (wet) g.connect(gain(wet, echo)); o.start(t); o.stop(t + len + .05);
}
/** One shaped breath of noise through a band. freq may be [from, to]. */
function puff(freq, { at = 0, len = .1, vol = .2, q = 1, type = 'bandpass', attack = .003, src = noise, to = sfx, wet = 0 } = {}) {
  const t = now() + at, s = ctx.createBufferSource(), [a, b] = [].concat(freq), g = gain(0, to), f = filter(type, a, q, g);
  s.buffer = src; s.loop = true; if (b) { f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  s.connect(f); if (wet) g.connect(gain(wet, echo)); s.start(t, Math.random() * 2); s.stop(t + len + .05);
}
function pianoNote(midi, vol = .3, at = 0) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  [[1, 1, 2.4], [2, .32, 1.5], [3, .12, .9], [4.02, .05, .5]].forEach(([k, a, len]) => tone(f * k, { at, vol: vol * a, len, attack: .006, wet: .35 }));
  puff(260, { at, vol: vol * .35, len: .05, type: 'lowpass' });
}

const sounds = {
  page: () => { puff([1400, 4200], { len: .2, vol: .13, q: .6, attack: .07 }); puff([3000, 1500], { at: .13, len: .16, vol: .08, q: .8, attack: .03 }); },
  paper: () => { for (let i = 0; i < 5; i++) puff(2200 + Math.random() * 2600, { at: i * .035 + Math.random() * .02, len: .05, vol: .08, q: 1.2 }); },
  click: () => { puff(1900, { len: .03, vol: .13, q: 2 }); tone(420, { len: .05, vol: .04 }); },
  clue: () => [76, 83, 88].forEach((m, i) => { tone(440 * 2 ** ((m - 69) / 12), { at: i * .11, len: 1.5 - i * .2, vol: .075, wet: .6 }); }),
  seal: () => { puff([500, 180], { len: .28, vol: .3, type: 'lowpass', attack: .05 }); tone([130, 70], { at: .12, len: .22, vol: .3 }); puff(2600, { at: .02, len: .2, vol: .03, attack: .1 }); },
  lock_turn: () => { puff(2700, { len: .025, vol: .22, q: 4 }); puff(1300, { at: .03, len: .03, vol: .15, q: 4 }); },
  lock_open: () => { [0, .08, .19].forEach((at, i) => puff(1800 - i * 350, { at, len: .05, vol: .25, q: 4 })); tone([190, 120], { at: .19, len: .2, vol: .22 }); puff([700, 380], { at: .3, len: .5, vol: .05, q: 6, attack: .2 }); },
  wrong: () => { tone([150, 118], { len: .3, vol: .25, type: 'triangle' }); tone([158, 112], { at: .02, len: .34, vol: .13, type: 'triangle' }); },
  stamp: () => { tone([110, 48], { len: .2, vol: .5 }); puff(800, { len: .07, vol: .3, type: 'lowpass' }); },
  gavel: () => [0, .34].forEach(at => { tone([240, 170], { at, len: .13, vol: .42, type: 'triangle', wet: .5 }); puff(1500, { at, len: .05, vol: .3, wet: .5 }); }),
  heartbeat: () => [[0, .5], [.23, .34]].forEach(([at, vol]) => tone([62, 38], { at, len: .2, vol, attack: .02 })),
  sting_reveal: () => { [39, 46, 51, 54, 60].forEach((m, i) => tone(440 * 2 ** ((m - 69) / 12), { at: i * .03, len: 3.4, vol: .13, type: i < 2 ? 'triangle' : 'sine', attack: .03, wet: .6 })); pianoNote(75, .18, .5); pianoNote(78, .14, .85); },
  thunder: ({ near = .6 } = {}) => {
    if (near > .75) puff([3200, 500], { len: .5, vol: .4 * near, q: .4, wet: .5 });
    puff([240, 60], { len: 4.6, vol: 1.1 * near, type: 'lowpass', src: brown, attack: near > .75 ? .03 : .5 });
    [.5, 1.1, 1.9].forEach(at => puff([170, 55], { at: at + Math.random() * .4, len: 2.2, vol: .65 * near, type: 'lowpass', src: brown, attack: .25 }));
  },
  gunshot: () => { puff([5000, 300], { len: .45, vol: .7, q: .3, wet: 1 }); tone([180, 36], { len: .5, vol: .63, wet: .5 }); for (let i = 0; i < 9; i++) puff(3500 + Math.random() * 3500, { at: .12 + Math.random() * .7, len: .07, vol: .09, q: 7 }); },
  needle: () => { puff([900, 4200], { len: .5, vol: 1.1, q: 2.5, attack: .02, wet: .3 }); puff(700, { at: .55, len: .05, vol: 1 }); },
  hum: () => [[67, 0, .9], [65, .85, .35], [67, 1.15, .4], [65, 1.5, 1], [63, 2.45, .8]].forEach(([m, at, len]) => { const f = 440 * 2 ** ((m - 81) / 12); tone(f, { at, len, vol: .1, type: 'triangle', attack: .12, wet: .7 }); }),
  door: () => { puff([420, 260], { len: .5, vol: .07, q: 9, attack: .2 }); tone([95, 60], { at: .42, len: .18, vol: .26, wet: .4 }); puff(500, { at: .42, len: .06, vol: .14, wet: .3 }); },
  crash: () => { tone([120, 45], { len: .35, vol: .7, wet: .4 }); puff([1400, 300], { len: .3, vol: .6, q: .5, wet: .5 }); for (let i = 0; i < 6; i++) puff(700 + Math.random() * 1800, { at: .06 + Math.random() * .3, len: .06, vol: .16, q: 5 }); },
  cough: () => cough(ctx, now(), 1.2, sfx),
  gust: () => { puff([260, 760], { len: 1.5, vol: .9, q: .8, src: brown, attack: .35, type: 'lowpass' }); puff([700, 1700], { at: .1, len: 1.1, vol: .1, q: 1.6, attack: .4 }); sounds.paper(); },
  shove: ({ hard = false } = {}) => { tone([hard ? 120 : 95, 48], { len: .2, vol: hard ? .6 : .34, wet: .3 }); puff([900, 260], { len: .13, vol: hard ? .4 : .2, q: .5, wet: .3 }); if (hard) for (let i = 0; i < 3; i++) puff(900 + Math.random() * 1800, { at: .02 + Math.random() * .14, len: .04, vol: .13, q: 6 }); },
  step: ({ floor = 'wood', vol = 1, foot = 0 } = {}) => {
    const v = vol * (.8 + Math.random() * .4), p = (foot ? 1.02 : .98) * (.95 + Math.random() * .1);
    if (floor === 'soft') { puff(260 * p, { len: .09, vol: .4 * v, type: 'lowpass' }); return; }
    if (floor === 'wood') { tone([150 * p, 85], { len: .08, vol: .15 * v }); puff(520 * p, { len: .045, vol: .12 * v, wet: .15 }); if (Math.random() < .06) puff([330, 270], { at: .06, len: .22, vol: .025, q: 14, attack: .08 }); return; }
    tone([210 * p, 130], { len: .05, vol: .16 * v }); puff((floor === 'tile' ? 1500 : 1150) * p, { len: .035, vol: .3 * v, q: 1.4, wet: .4 });
    if (floor === 'tile') puff(2600, { at: .02, len: .06, vol: .07 * v, attack: .02 });
  },
};
for (const [k, m] of Object.entries(PIANO)) sounds[`piano_${k}`] = () => pianoNote(m);

function build() {
  const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.connect(ctx.destination);
  master = gain(0, out); sfx = gain(1, master); beds = gain(1, master); music = gain(0, master); voices = gain(0, master);
  const seconds = 4, rate = ctx.sampleRate;
  noise = ctx.createBuffer(1, rate * seconds, rate); brown = ctx.createBuffer(1, rate * seconds, rate);
  const n = noise.getChannelData(0), b = brown.getChannelData(0); let y = 0;
  for (let i = 0; i < n.length; i++) { n[i] = Math.random() * 2 - 1; y = (y + .02 * n[i]) / 1.02; b[i] = y * 3.5; }
  for (let i = 0, f = rate * .1; i < f; i++) { const k = i / f; b[i] = b[i] * k + b[b.length - Math.floor(f) + i] * (1 - k); } // no click where the brown noise loops
  const hall = ctx.createBuffer(2, rate * 1.9, rate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; lp += (Math.random() * 2 - 1 - lp) * (.5 - t * .2); d[i] = lp * Math.exp(-t * 3.6); } }
  const verb = ctx.createConvolver(); verb.buffer = hall; echo = gain(.4, verb); verb.connect(gain(.9, master)); bed.voiceEcho = gain(1, echo);

  bed.rain = gain(0, beds); bed.rainTone = filter('lowpass', 900, .4, bed.rain); loop(noise, filter('highpass', 260, .3, bed.rainTone));
  bed.wind = gain(0, beds); const howl = filter('bandpass', 320, 5, bed.wind); loop(brown, howl); loop(brown, filter('lowpass', 190, .5, gain(.5, bed.wind)));
  for (const [f, depth, param] of [[.07, 130, howl.frequency], [.043, .05, bed.wind.gain]]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(depth); o.connect(g); g.connect(param); o.start(); }
  bed.fire = gain(0, beds); loop(brown, filter('lowpass', 420, .4, gain(.55, bed.fire)));
  bed.water = gain(0, beds); loop(noise, filter('bandpass', 1300, .7, gain(.07, bed.water))); loop(noise, filter('bandpass', 520, 2, gain(.06, bed.water)));
  // The horn: thin, boxy, and heard through however many walls there are.
  bed.muffle = filter('lowpass', 900, .5, music); bed.musicEcho = gain(.3, echo); music.connect(bed.musicEcho);
  bed.horn = filter('highpass', 150, .5, filter('peaking', 1300, .8, bed.muffle));
}

async function startRecord() {
  if (!recordOn || record) return;
  record = {}; // claimed while the pianist is still being recorded
  if (!recordBuffer) { const { rate, samples, coughAt: at } = await renderNocturne(); coughAt = at; recordBuffer = ctx.createBuffer(1, samples.length, rate); recordBuffer.getChannelData(0).set(samples); }
  if (!recordOn) { record = null; return; }
  const level = gain(0, bed.horn), src = ctx.createBufferSource(); src.buffer = recordBuffer; src.loop = true; src.connect(level); src.start();
  const wow = ctx.createOscillator(); wow.frequency.value = .56; const depth = gain(5); wow.connect(depth); depth.connect(src.detune || src.playbackRate); if (!src.detune) depth.gain.value = .003; wow.start();
  const hiss = loop(noise, filter('bandpass', 2600, .5, gain(.012, level)));
  record = { level, cough: now() + coughAt, stop: () => [src, wow, hiss].forEach(s => s.stop(now() + .25)) };
  glide(level.gain, 1.5, 2);
}

function applyRoom(seconds) {
  const r = ROOMS[room]; if (!ctx || !r) return;
  glide(bed.rain.gain, r.rain * (gale ? 1.3 : .5), seconds); glide(bed.rainTone.frequency, gale ? 3400 : r.tone, seconds); glide(bed.wind.gain, r.wind * (gale ? 2.4 : 1), seconds);
  glide(bed.fire.gain, r.fire ? .5 : 0, seconds); glide(bed.water.gain, r.water ? 1 : 0, seconds); glide(echo.gain, r.echo, seconds);
  glide(bed.muffle.frequency, r.muffle, seconds); applyLevels(seconds);
}
function applyLevels(seconds = .4) {
  if (!ctx) return;
  glide(master.gain, document.hidden ? 0 : 1, document.hidden ? .1 : seconds); glide(sfx.gain, volumes.sound, .1); glide(voices.gain, volumes.voice, .1);
  glide(beds.gain, volumes.sound * (ducked || hushed ? .5 : 1), seconds);
  glide(music.gain, volumes.music * ROOMS[room].music * Math.min(ducked || 1, hushed ? .2 : 1), seconds);
}

/** The small irregular sounds: sparks, drips on the glass, the mantel clock. */
function tick() {
  if (ctx.state !== 'running' || document.hidden) return;
  const r = ROOMS[room];
  if (record?.stop && now() > record.cough - .5) { if (now() < record.cough) cough(ctx, record.cough, .3, record.level); record.cough += SIDE; }
  if (r.fire) for (let i = 0; i < 3; i++) if (Math.random() < .4) puff(900 + Math.random() * 3200, { at: Math.random() * .25, len: .015 + Math.random() * .03, vol: .05 + Math.random() ** 3 * .22, q: 2, to: beds });
  if (Math.random() < r.rain * .9) tone([1300 + Math.random() * 900, 700], { at: Math.random() * .2, len: .05, vol: .012 + Math.random() * .012, to: beds });
  if (r.drip && Math.random() < .16) tone([900, 1500 + Math.random() * 500], { len: .07, vol: .05, to: beds, wet: 1 });
  if (r.tick && now() > nextTick) { nextTick = Math.max(nextTick + 1, now()); const odd = Math.round(nextTick) % 2; puff(odd ? 2300 : 1900, { at: Math.max(0, nextTick - now() - .75), len: .02, vol: .05, q: 6, to: beds }); }
}

export const audio = {
  /** Call from a tap or key press: browsers allow no sound before one. */
  unlock() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      // An iPhone with its silent switch on plays no sound from a page unless the page says that sound is what it is for (iOS 17).
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* then the switch decides */ }
      try { ctx = new Ctx(); } catch { return; }
      build(); applyRoom(2); setInterval(tick, 250);
      startRecord().catch(() => { record = null; });
      document.addEventListener('visibilitychange', () => { applyLevels(); if (!document.hidden) ctx.resume(); else setTimeout(() => document.hidden && ctx.suspend(), 250); });
    }
    if (ctx.state === 'suspended') ctx.resume();
  },
  /** Unknown names are ignored, so a missing sound never stops the game. */
  play(name, options) { if (ctx && ctx.state === 'running' && !document.hidden) sounds[name]?.(options); },
  room(id) { if (ROOMS[id]) { room = id; applyRoom(1.2); } },
  storm(on) { gale = on; applyRoom(on ? .4 : 1.4); },
  /** Hold the record down behind a voice. A number says how much of it is left. */
  duck(on) { ducked = on === true ? .45 : on || 0; applyLevels(); },
  /** The same, for as long as somebody speaks aloud. */
  hush(on) { if (hushed === on) return; hushed = on; applyLevels(on ? .5 : 1.6); },
  get canSpeak() { return Boolean(ctx) && volumes.voice > 0; },
  async decode(path) {
    const file = await fetch(path); if (!file.ok) throw new Error(`${path}: ${file.status}`);
    const bytes = await file.arrayBuffer();
    return new Promise((resolve, reject) => { ctx.decodeAudioData(bytes, resolve, reject)?.catch?.(reject); }); // older Safari has no promise here
  },
  /** Plays a recorded line. The narrator is close by; a guest is in the room. `level` below 1 is a voice further off. Returns {over, stop, level, time}, or null. */
  speak(buffer, { narrator = true, level = 1 } = {}) {
    if (!this.canSpeak) return null;
    const src = ctx.createBufferSource(), out = gain(level, voices), ear = ctx.createAnalyser(), heard = new Uint8Array(512);
    src.buffer = buffer; ear.fftSize = 512; src.connect(ear); src.connect(out);
    if (!narrator) out.connect(gain(.14, bed.voiceEcho));
    if (level === 1) this.hush(true); // the music gives way, but not to a mutter
    let end; const over = new Promise(r => { end = r; }), began = now(), late = ctx.outputLatency || ctx.baseLatency || 0;
    src.onended = end; src.start();
    return {
      over,
      stop() { glide(out.gain, 0, .12); src.stop(now() + .16); end(); },
      /** How much of it has been heard, in seconds. */
      time: () => now() - began - late,
      level() { ear.getByteTimeDomainData(heard); let sum = 0; for (const v of heard) sum += (v - 128) ** 2; return Math.sqrt(sum / heard.length) / 128; },
    };
  },
  setVolumes(to = {}) {
    const next = Object.fromEntries(Object.keys(volumes).map(k => [k, Number(to[k] ?? volumes[k])]));
    if (Object.keys(next).every(k => next[k] === volumes[k])) return;
    volumes = next; applyLevels(.1);
  },
  /** The gramophone. Once the story lifts the needle it stays lifted, until a new case begins. */
  setRecord(on) {
    recordOn = Boolean(on); if (!ctx) return;
    if (!recordOn && record?.stop) { glide(record.level.gain, 0, .06); record.stop(); record = null; }
    if (recordOn) startRecord().catch(() => { record = null; });
  },
  /** For tests. */
  get state() { return { unlocked: Boolean(ctx), running: ctx?.state, record: Boolean(record?.stop), room, ducked, hushed, volumes, seconds: recordBuffer?.duration }; },
  names: Object.keys(sounds),
};
