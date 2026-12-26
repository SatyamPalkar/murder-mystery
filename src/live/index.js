// The guests as living people: draws one of them over their still portrait, from the moment their figure has arrived.
// Loaded only when it is wanted, with three.js. Until then, and wherever it cannot be done well, the stills go on as before.
import * as THREE from '../../vendor/three/three.module.min.js';
import { fetchFigure, buildFigure } from './figure.js';
import { Performer } from './perform.js';
import { direct, unpack } from './direct.js';
import { idOf } from '../voice.js';

const CENTRE = { f: [0, 1.585, -.02], m: [0, 1.655, .045] }; // the middle of the picture, as the stills have it
const EYE = [-.66, .04, 2.05], AIM = [.02, -.06, 0], FOV = 15.53;
const BACK = [1.22, 1.08];            // once they are talking, the picture is a little wider, for their hands: on a large screen, and on a small one
const LEAST = 1, SLOW_MS = 42, HOPELESS_MS = 75; // how long one picture may take

const SLOW_KEY = 'blackmere-remake-stills'; // this visit has shown that the device cannot keep up
function tooSlow() { try { return Boolean(sessionStorage.getItem(SLOW_KEY)); } catch { return false; } }

let stage = null, now = null, trouble = tooSlow(), raf = 0, last = 0;
const figures = new Map(); // guest -> promise of {performer, figure, lips}, or null if it could not be made

/** Camera, lamps, and the soft reflections of a lamplit room. */
function makeStage() {
  const canvas = document.createElement('canvas'); canvas.className = 'portrait-live';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); giveUp(); });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 400 / 480, .5, 8);
  // Reflections: a dark room, a warm lamp, a cold window.
  const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(8, 24, 16), new THREE.MeshBasicMaterial({ color: '#0b0d16', side: THREE.BackSide })));
  const card = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  card('#ffb46a', 14, 1.3, 1.6, 2.6, 1.3, 3.4); card('#7fa4ff', 7, 1.6, 3, -4.4, 1.8, -2.4); card('#ffcf9a', 1.6, 5, 2, 0, -3.5, 3); card('#6f7fb8', 1.1, 4, 4, -4, 1, 4);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02).texture; scene.environmentIntensity = .55; pm.dispose();
  const c = new THREE.Vector3(0, 1.58, 0), lights = [];
  const spot = (color, power, x, y, z, hair, shadow) => {
    const l = new THREE.SpotLight(color, power, 0, .42, .8, 2); l.position.set(c.x + x, c.y + y, c.z + z); l.target.position.copy(c); l.userData.hair = hair;
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(shadow, shadow); l.shadow.camera.near = .4; l.shadow.camera.far = 5; l.shadow.bias = -.0004; l.shadow.normalBias = .006; l.shadow.radius = 4; }
    scene.add(l, l.target); lights.push(l);
  };
  spot('#ffd6b4', 9, .85, .42, 1.55, 1.5, 1024); spot('#86a8ff', 22, -1.05, .75, -1.0, 1.5, 512); spot('#a4afd6', 2.4, -1.5, .15, 1.6, .4, 0); spot('#ffe2c0', 2.2, -.2, .1, 2.2, .25, 0);
  scene.add(new THREE.HemisphereLight('#7d8fc4', '#3a2a20', .30));
  return { canvas, renderer, scene, camera, lights, ratio: Math.min(2, devicePixelRatio || 1), pictures: 0, taking: 16 };
}

/** Fetches and builds a guest, once. Resolves with null if that cannot be done here. */
function figureOf(id) {
  if (!figures.has(id)) figures.set(id, (async () => {
    const [parts, lips] = await Promise.all([fetchFigure(id), fetch(`art/live/${id}.lips.json`).then(r => (r.ok ? r.json() : {})).catch(() => ({}))]);
    stage ||= makeStage();
    const figure = await buildFigure(parts, { lights: stage.lights, strands: matchMedia('(pointer: coarse)').matches ? .65 : 1 }), c = CENTRE[parts.man.sex];
    figure.root.position.set(0, CENTRE.f[1] - c[1], CENTRE.f[2] - c[2]); figure.root.visible = false; stage.scene.add(figure.root);
    const performer = new Performer(figure); performer.step(1 / 30, stage.camera.position);
    await stage.renderer.compileAsync(figure.root, stage.camera, stage.scene).catch(() => {}); // so that the first picture does not stop the game
    return { performer, figure, lips };
  })().catch(error => { console.warn(`${id} stays a picture:`, error.message); return null; }));
  return figures.get(id);
}
const settled = async () => (await Promise.all([...figures.values()].map(p => Promise.race([p, null])))).filter(Boolean).map(g => g.figure);

function giveUp() { trouble = true; try { sessionStorage.setItem(SLOW_KEY, '1'); } catch { /* it will be found out again */ } now?.leave(); now = null; cancelAnimationFrame(raf); raf = 0; }

function draw(time) {
  raf = 0;
  if (!now) return;
  if (!now.el.isConnected) { const gone = now; now = null; gone.leave(); return; }
  raf = requestAnimationFrame(draw);
  if (document.hidden) { last = time; return; }
  const real = time - last, dt = Math.min(.5, real / 1000); last = time;
  const { canvas, renderer, scene, camera } = stage, { figure, performer } = now.guest;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (Math.round(w * stage.ratio) !== canvas.width || Math.round(h * stage.ratio) !== canvas.height) { renderer.setPixelRatio(stage.ratio); renderer.setSize(w, h, false); camera.aspect = w / h; }
  now.seen += dt; const push = performer.push.step(dt), far = (1 + (BACK[h > 420 ? 0 : 1] - 1) * Math.min(1, now.seen / 3) ** 2 * (3 - 2 * Math.min(1, now.seen / 3))) * (1 - push * .5), t = performer.t, [x, y, z] = CENTRE.f;
  camera.position.set(x + EYE[0] * far + .006 * Math.sin(t * .41), y + EYE[1] + .006 * Math.sin(t * .53 + 1), z + EYE[2] * far); camera.lookAt(x + AIM[0], y + AIM[1] - (far - 1) * .30, z + AIM[2]); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  for (let left = dt; left > 1e-4; left -= 1 / 30) performer.step(Math.min(left, 1 / 30), camera.position); // a slow machine skips pictures, never movements
  figure.relight(camera, canvas.height); renderer.render(scene, camera);
  if (now.seen > .1 && !canvas.classList.contains('here')) { canvas.classList.add('here'); now.arrived(); }
  // A slow machine gets fewer dots first, and then the still pictures back.
  if (++stage.pictures > 20 && real < 1000) {
    stage.taking = stage.taking * .94 + real * .06;
    if (stage.pictures % 30 === 0 && !window.BLACKMERE_LIVE_ALWAYS) {
      const hopeless = stage.taking > HOPELESS_MS;
      if (hopeless && stage.ratio <= LEAST) return giveUp();
      if (stage.taking > SLOW_MS && stage.ratio > LEAST) { stage.ratio = hopeless ? LEAST : Math.max(LEAST, stage.ratio - .4); stage.taking = 25; }
    }
  }
}

/** Fetches a guest before they are needed. */
export const prepare = id => { if (!trouble) figureOf(id); };

/**
 * Puts a living guest over the still pictures in `el`. Resolves with a handle, or null if the stills should go on.
 * `arrived` is called once they can be seen, and `leave` if they have to go again.
 */
export async function appear(el, id, expr, { arrived, leave }) {
  if (trouble) return null;
  const guest = await figureOf(id);
  if (!guest || trouble || !el.isConnected) return null;
  for (const f of await settled()) f.root.visible = f === guest.figure;
  const { performer, lips } = guest;
  if (now && now.el !== el) now.leave();
  performer.reset(expr);
  stage.canvas.classList.remove('here'); el.append(stage.canvas);
  const mine = now = { el, id, guest, seen: 0, arrived, leave };
  last = performance.now(); if (!raf) raf = requestAnimationFrame(draw);
  const here = () => now === mine;
  let began = 0;
  return {
    mood(next) { if (here() && !performer.line) performer.cue({ mood: next }); },
    /** They say something aloud: `clock` tells how far into the recording it is. */
    speak(line, { clock, level }) {
      if (!here()) return;
      const heard = unpack(lips[idOf(id, line.text)]), dur = heard.dur || Math.max(1, line.text.length * .06);
      performer.start({ cues: direct(id, line, { ...heard, dur }), shapes: heard.shapes, dur, clock, level });
    },
    /** The same with no sound: they keep pace with the words as they are typed. */
    mime(line) {
      if (!here()) return;
      const dur = Math.max(1, line.text.length * .06); began = performer.t + .3;
      performer.start({ cues: direct(id, line, { rests: [], dur }), shapes: [], dur, clock: () => performer.t - began, level: () => .14 });
    },
    letter(c) { if (here()) performer.letter(c); },
    hush() { if (here()) performer.stop(); },
  };
}

/** For tests. */
export const look = () => ({ here: now?.id || null, trouble, pictures: stage?.pictures || 0, performer: now?.guest.performer, stage });
