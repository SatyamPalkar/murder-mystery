// Edmund's record: the opening of Chopin's Nocturne Op. 9 No. 2 (1832), with a plain middle section and close of our own,
// played on a felted piano and rendered once into a buffer. The record is three minutes long: the piece twice over, with
// somebody's small cough once in every three minutes, which audio.js puts in as it comes round.
const RATE = 22050, BPM = 54;                 // dotted-quarter beats a minute; four to a bar, three quavers to a beat
const TAIL = .8;                               // seconds a note takes to die once it is let go
const COUGH_BEAT = 22;                        // from the first bar
export const SIDE = 180;                       // seconds of the record before it begins again

// Left hand, one entry a beat: [bass, lower pair, upper pair]
const L = {
  Eb: [39, [55, 58], [58, 63]], Bb7d: [38, [56, 58], [58, 65]], C7: [40, [55, 58], [58, 60]], Fm: [41, [56, 60], [60, 65]],
  Bb7: [34, [56, 62], [62, 65]], G7: [35, [55, 59], [59, 65]], Cm: [36, [55, 60], [60, 63]], Ad: [33, [54, 60], [60, 63]],
  EbB: [34, [55, 58], [58, 63]], Bb: [34, [53, 58], [58, 62]], Gm: [43, [55, 58], [58, 62]], F7: [41, [57, 60], [60, 63]], Low: [27, [51, 55], [58, 63]],
};
const theme = ['Eb', 'Eb', 'Bb7d', 'Eb', 'C7', 'C7', 'Fm', 'Fm', 'Bb7', 'G7', 'Cm', 'Ad', 'EbB', 'Bb7', 'Eb', 'Eb'];
const harmony = [...theme, ...theme, 'Bb', 'Bb', 'F7', 'F7', 'Bb', 'Gm', 'F7', 'Bb', 'Cm', 'Cm', 'G7', 'G7', 'F7', 'F7', 'Bb7', 'Bb7', ...theme, 'Eb', 'Bb7d', 'Eb', 'Low'];

// Right hand: [midi note, length in quavers]. It begins with a one-quaver upbeat.
const first = [[70, 1], [79, 4], [77, 1], [79, 1], [77, 3], [75, 2], [70, 1], [79, 2], [72, 1], [84, 2], [79, 1], [82, 3], [80, 2], [79, 1], [77, 3], [79, 2], [74, 1], [75, 3], [72, 3], [70, 1], [86, 1], [84, 1], [82, .5], [80, .5], [79, .5], [80, .5], [72, .5], [74, .5], [75, 5]];
const second = [[70, 1], [79, 3], [77, .5], [79, .5], [77, .5], [76, .5], [77, .5], [79, .5], [77, 3], [75, 2], [70, 1], [79, 2], [72, 1], [84, 2], [79, 1], [82, 3], [80, 2], [79, 1], [77, 2], [79, .5], [77, .5], [79, 2], [74, 1], [75, 3], [72, 3], [70, 1], [86, 1], [84, 1], [82, .5], [80, .5], [79, .5], [80, .5], [72, .5], [74, .5], [75, 6]];
const middle = [[74, 5], [75, 1], [77, 3], [72, 3], [74, 3], [70, 3], [72, 2], [74, 1], [70, 3], [75, 5], [74, 1], [71, 3], [79, 3], [77, 2], [75, 1], [72, 2], [69, 1], [70, 5]];
const close = [[70, 1], [75, 3], [74, 3], [75, 3], [87, 3]];
const melody = [...first, ...second, ...middle, ...first, ...close];

/** Seconds from the start for a place in beats; the player leans on the last beat of every second bar. */
function clock(beat) {
  const at = b => { const p = b % 8, lean = p > 6 ? (p - 6) ** 2 * .16 : 0; return Math.floor(b / 8) * (8 + .64) + p + lean; };
  return .9 + at(beat) * 60 / BPM;
}

const wave = (ctx, a) => ctx.createPeriodicWave(new Float32Array(a.length), new Float32Array(a));

/** One felted note: a soft hammer, a quick bloom, and a ring that is longer the lower it is. */
function strike({ ctx, out, low, high, felt }, { midi, t, hold, vol }) {
  const g = ctx.createGain(), ring = Math.min(1.5, 1.9 * 2 ** ((57 - midi) / 20)), end = t + hold;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012);
  g.gain.setTargetAtTime(vol * .55, t + .012, .09); g.gain.setTargetAtTime(0, t + .16, ring); g.gain.setTargetAtTime(0, end, .14);
  g.connect(out);
  const o = ctx.createOscillator(); o.setPeriodicWave(midi < 58 ? low : high); o.frequency.value = 440 * 2 ** ((midi - 69) / 12); o.detune.value = (midi * 37 % 7) - 3;
  o.connect(g); o.start(t); o.stop(end + TAIL);
  const n = ctx.createBufferSource(), ng = ctx.createGain(); n.buffer = felt; ng.gain.value = vol * .5; n.connect(ng).connect(out); n.start(t);
}

function score() {
  const notes = [];
  harmony.forEach((name, beat) => {
    const [bass, a, b] = L[name], t = clock(beat), len = clock(beat + 1) - t, held = beat >= harmony.length - 1 ? 2.2 : 0;
    notes.push({ midi: bass, t, hold: len * 1.02 + held, vol: .13 });
    a.forEach(midi => notes.push({ midi, t: t + len / 3, hold: len * .75 + held, vol: .042 }));
    b.forEach(midi => notes.push({ midi, t: t + len * 2 / 3, hold: len * .5 + held, vol: .046 }));
  });
  let q = -1; // the upbeat falls before the first bar
  for (const [midi, len] of melody) {
    const t = q < 0 ? .9 - 60 / BPM / 3 : clock(q / 3), arch = .5 + .5 * Math.sin(((q / 3) % 16) / 16 * Math.PI);
    notes.push({ midi, t: t + .014, hold: Math.max(.2, clock((q + len) / 3) - t) + .1, vol: .15 + .06 * arch + Math.max(0, midi - 80) * .004 - (midi > 86 ? .08 : 0) });
    q += len;
  }
  return notes;
}

/** Painted a few seconds at a time and joined, because one long pass keeps every note alive for the whole piece. */
export async function renderNocturne() {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext, notes = score();
  const total = new Float32Array(Math.ceil(SIDE / 2 * RATE)), PART = 4;
  for (let from = 0; from * RATE < total.length; from += PART) {
    const part = notes.filter(n => n.t >= from && n.t < from + PART); if (!part.length) continue;
    const ctx = new Offline(1, Math.ceil((Math.max(...part.map(n => n.t + n.hold)) + TAIL - from) * RATE), RATE);
    const out = ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 2700; out.Q.value = .3; out.connect(ctx.destination);
    const felt = ctx.createBuffer(1, RATE * .05, RATE), fd = felt.getChannelData(0);
    for (let i = 0, y = 0; i < fd.length; i++) { y += (Math.random() * 2 - 1 - y) * .12; fd[i] = y * Math.exp(-i / 180); }
    const kit = { ctx, out, felt, low: wave(ctx, [0, 1, .55, .3, .14, .08, .04]), high: wave(ctx, [0, 1, .3, .09, .035, .012]) };
    for (const n of part) strike(kit, { ...n, t: n.t - from });
    const d = (await ctx.startRendering()).getChannelData(0), start = Math.round(from * RATE);
    for (let i = 0; i < d.length && start + i < total.length; i++) total[start + i] += d[i];
  }
  return { rate: RATE, samples: total, coughAt: clock(COUGH_BEAT) };
}

/** A small dry cough: two puffs of breath with a little voice under them. */
export function cough(ctx, at, vol, out) {
  for (const [dt, k, len] of [[0, 1, .13], [.24, .62, .17]]) {
    const t = at + dt, size = Math.ceil(ctx.sampleRate * len), b = ctx.createBuffer(1, size, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < size; i++) { const s = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-s * 22) * (.6 + .4 * Math.sign(Math.sin(s * 2 * Math.PI * (190 - s * 300)))); }
    const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = b; g.gain.value = vol * k;
    for (const [f, Q] of [[720, 2.4], [1500, 3]]) { const p = ctx.createBiquadFilter(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = Q; n.connect(p).connect(g); }
    g.connect(out); n.start(t);
  }
}
