// One guest, in real time: a skinned figure with a face of shapes, combed hair and recorded movements.
// Read from art/live/<guest>.fig, which tools/live/export.py writes.
import * as THREE from '../../vendor/three/three.module.min.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const TYPES = { f: Float32Array, H: Uint16Array, h: Int16Array, I: Uint32Array, B: Uint8Array, b: Int8Array };
const breathe = () => new Promise(r => setTimeout(r)); // long work is cut up, so that the game goes on meanwhile

// ------------------------------------------------------------------------------------------------- materials
// Light goes a little way into skin, and comes out redder.
const SKIN = /* glsl */`
  vec3 wrapBy = vec3(.34, .15, .09);
  vec3 soft = clamp((vec3(dot(geometryNormal, directLight.direction)) + wrapBy) / (1. + wrapBy), 0., 1.);
  reflectedLight.directDiffuse += soft * directLight.color * BRDF_Lambert(material.diffuseColor);`;
function skin(params) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .52, specularIntensity: .55, sheen: .25, sheenRoughness: .5, sheenColor: new THREE.Color('#ffb08a'), ...params });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
      .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', SKIN));
  };
  return m;
}
const CLOTH = { vera: { roughness: .56, sheen: .6, sheenRoughness: .45, sheenColor: '#39344a', bumps: .22 }, felix: { roughness: .82, sheen: .5, sheenRoughness: .5, sheenColor: '#3a4058', bumps: .7 }, iris: { roughness: .88, sheen: .4, sheenRoughness: .6, sheenColor: '#5a6270', bumps: .8 } };
function materialsFor({ id, materials }, tex) {
  const { bumps, sheenColor, ...cloth } = CLOTH[id], v2 = n => new THREE.Vector2(n, n);
  const made = {
    head: skin({ map: tex.head, normalMap: tex.head_n, normalScale: v2(.85) }),
    eye: new THREE.MeshPhysicalMaterial({ map: tex.head, color: '#d9d2cb', roughness: .16, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .9 }),
    body: new THREE.MeshPhysicalMaterial({ map: tex.body, normalMap: tex.body_n, normalScale: v2(bumps), ...cloth, sheenColor: new THREE.Color(sheenColor) }),
    chest: tex.chest && skin({ map: tex.chest, normalMap: tex.chest_n, normalScale: v2(.6) }),
  };
  for (const [name, m] of Object.entries(materials)) {
    made[name] = m.kind === 'glass' ? new THREE.MeshPhysicalMaterial({ color: '#dfe9ff', transparent: true, opacity: .10, roughness: .04, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide })
      : new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...m.color), roughness: Math.max(.1, m.rough), metalness: m.metal, clearcoat: m.coat, clearcoatRoughness: .1, sheen: m.sheen, sheenRoughness: .4, sheenColor: new THREE.Color('#39344a'), side: THREE.DoubleSide });
  }
  return made;
}

/** Felix's jacket has silver chevrons at the cuff. They are stitched on the sleeve that can be seen; he keeps the other one out of sight. */
function silverCuff(material, wrist, elbow) {
  const up = elbow.clone().sub(wrist).normalize(), side = new V3().crossVectors(up, new V3(0, 0, 1)).normalize(), front = new V3().crossVectors(side, up);
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { wrist: { value: wrist }, up: { value: up }, side: { value: side }, front: { value: front } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSewn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSewn = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vSewn; uniform vec3 wrist, up, side, front;')
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
        vec3 arm = vSewn - wrist; float along = dot(arm, up), round = atan(dot(arm, front), dot(arm, side)) / 6.2832;
        float peak = abs(fract(round * 9.) - .5) * .020, thick = .0021, blur = fwidth(along) + .0003;
        float silver = max(1. - smoothstep(thick, thick + blur, abs(along - .030 - peak)), 1. - smoothstep(thick, thick + blur, abs(along - .041 - peak)));
        silver *= step(length(arm - up * along), .075) * step(dot(diffuseColor.rgb, vec3(1.)), .45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .80, .84), silver); metalnessFactor = mix(metalnessFactor, .75, silver); roughnessFactor = mix(roughnessFactor, .34, silver);`);
  };
}

const HAIR_V = /* glsl */`
  attribute vec3 along; attribute float side, tone, tip;
  uniform float width, px; uniform vec3 centre;
  varying vec3 vT, vN, vP; varying float vTone, vTip, vSide;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.);
    vec3 t = normalize((modelViewMatrix * vec4(along, 0.)).xyz);
    vec3 s = normalize(cross(t, normalize(p.xyz)));
    float dot1 = px * -p.z; // never thinner than the screen can draw, or it breaks into dots
    p.xyz += s * side * max(width * (1. - .7 * tip * tip) * smoothstep(-.06, .10, tip), .62 * dot1);
    vT = t; vN = normalize((modelViewMatrix * vec4(position - centre, 0.)).xyz); vP = p.xyz; vTone = tone; vTip = tip; vSide = side;
    gl_Position = projectionMatrix * p;
  }`;
const HAIR_F = /* glsl */`
  uniform vec3 dark, brown, silver, ambient; uniform vec3 ldir[4]; uniform vec3 lcol[4];
  varying vec3 vT, vN, vP; varying float vTone, vTip, vSide;
  void main() {
    vec3 base = vTone < .3 ? mix(dark, brown, vTone / .3) : mix(brown, silver, smoothstep(.3, 1., vTone));
    vec3 T = normalize(vT), V = normalize(-vP), N = normalize(vN); vec3 col = ambient * base * 1.4;
    for (int i = 0; i < 4; i++) {
      vec3 L = ldir[i], H = normalize(L + V); float tl = dot(T, L);
      float lit = smoothstep(-.35, .75, dot(N, L)), diff = sqrt(max(0., 1. - tl * tl));
      float a = dot(normalize(T + N * -.12), H), b = dot(normalize(T + N * .16), H);
      float s1 = pow(max(0., 1. - a * a), 90.), s2 = pow(max(0., 1. - b * b), 26.);
      col += lcol[i] * lit * (base * diff * .75 + vec3(.045) * s1 + base * s2 * .9);
    }
    col *= .72 + .28 * (1. - vSide * vSide);
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// ------------------------------------------------------------------------------------------------- reading
/** Fetches what a guest is made of. Rejects if any of it cannot be had. */
export async function fetchFigure(id) {
  const file = await fetch(`art/live/${id}.fig`);
  if (!file.ok) throw new Error(`${id}: ${file.status}`);
  const bin = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const length = new DataView(bin).getUint32(0, true), man = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, length)));
  const loader = new THREE.TextureLoader(), tex = {};
  await Promise.all(man.tex.map(async name => {
    const t = tex[name] = await loader.loadAsync(`art/live/${id}/${name}.webp`);
    t.colorSpace = name.endsWith('_n') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  }));
  return { man, tex, bin: bin.slice(4 + length) };
}

// ------------------------------------------------------------------------------------------------- building
/** `strands`: how much of the hair to draw, 0 to 1. */
export async function buildFigure({ man, bin, tex }, { lights, strands = 1 }) {
  const arr = ([o, n, t]) => new TYPES[t](bin, o, n), one = new V3(1, 1, 1);
  const root = new THREE.Group(), bones = man.bones.map((n, i) => { const b = new THREE.Bone(), r = man.rest[i]; b.name = n; b.quaternion.set(r[0], r[1], r[2], r[3]); b.position.set(r[4], r[5], r[6]); return b; });
  man.parents.forEach((p, i) => (p < 0 ? root : bones[p]).add(bones[i]));
  root.updateMatrixWorld(true);
  // The clothes were shaped with the hands at rest, so that is the pose they hang from; the face was shaped before any pose.
  const plain = new THREE.Skeleton(bones), posed = new THREE.Skeleton(bones, bones.map((b, i) => { const r = man.bind[i]; return r ? new THREE.Matrix4().compose(new V3(r[4], r[5], r[6]), new Q(r[0], r[1], r[2], r[3]), one).invert() : plain.boneInverses[i].clone(); }));
  const at = Object.fromEntries(man.bones.map((n, i) => [n, i])), mats = materialsFor(man, tex);
  if (man.id === 'felix') { const place = n => new V3().setFromMatrixPosition(posed.boneInverses[at[n]].clone().invert()); silverCuff(mats.body, place('R Hand'), place('R Forearm')); }
  let face;
  for (const d of man.meshes) {
    const packed = arr(d.pos), vid = arr(d.vid), n = vid.length, index = arr(d.index), si = arr(d.si), sw = arr(d.sw), uv = arr(d.uv);
    const src = new Float32Array(packed.length); for (let i = 0; i < src.length; i++) src[i] = d.lo[i % 3] + packed[i] / 65535 * (d.hi[i % 3] - d.lo[i % 3]);
    const pos = spread(src, vid), UV = new Float32Array(n * 2), SI = new Uint8Array(n * 4), SW = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const v = vid[i] * 4, sum = sw[v] + sw[v + 1] + sw[v + 2] + sw[v + 3]; // rounded weights no longer add up to one, and would grow spikes
      for (let c = 0; c < 4; c++) { SI[i * 4 + c] = si[v + c]; SW[i * 4 + c] = sw[v + c] / sum; }
      for (let c = 0; c < 2; c++) UV[i * 2 + c] = d.ulo[c] + uv[i * 2 + c] / 65535 * (d.uhi[c] - d.ulo[c]);
    }
    const g = new THREE.BufferGeometry(), set = (name, a, size) => g.setAttribute(name, new THREE.BufferAttribute(a, size));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    set('position', pos, 3); set('uv', UV, 2); set('skinIndex', SI, 4); set('skinWeight', SW, 4);
    const base = normals(src, vid, index);
    set('normal', spread(base, vid), 3);
    d.groups.forEach(([s, c], i) => g.addGroup(s, c, i));
    const own = d.groups.map(x => mats[x[2]]), mesh = new THREE.SkinnedMesh(g, own.length > 1 ? own : own[0]);
    if (!d.posed) {
      face = mesh; g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = [];
      const moved = new Float32Array(src.length), step = new Float32Array(src.length);
      for (const [i, [name, scale, ref]] of man.morphs.entries()) {
        const q = arr(ref); for (let k = 0; k < src.length; k++) { step[k] = q[k] / 32767 * scale; moved[k] = src[k] + step[k]; }
        const turned = normals(moved, vid, index); for (let k = 0; k < src.length; k++) turned[k] -= base[k];
        for (const [kind, a] of [['position', step], ['normal', turned]]) { const b = new THREE.BufferAttribute(spread(a, vid), 3); b.name = name; g.morphAttributes[kind].push(b); }
        if (i % 4 === 3) await breathe();
      }
      mesh.updateMorphTargets();
    }
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = !own.some(m => m.transparent);
    root.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(d.posed ? posed : plain, new THREE.Matrix4());
    await breathe();
  }

  // Hair: each strand a thin ribbon that always faces the viewer, carried by the head.
  const H = man.hair, K = H.k, some = Math.floor(H.n * strands), nv = some * K * 2, step = arr(H.p), tone = arr(H.c), at3 = new Float32Array(some * K * 3);
  for (let c = 0; c < 3; c++) for (let s = 0; s < some; s++) for (let k = 0, x = 0; k < K; k++) { x += step[(c * K + k) * H.n + s]; at3[(s * K + k) * 3 + c] = H.lo[c] + x / 16383 * (H.hi[c] - H.lo[c]); }
  const P = new Float32Array(nv * 3), A = new Float32Array(nv * 3), S = new Float32Array(nv), T = new Float32Array(nv), E = new Float32Array(nv), I = new Uint32Array(some * (K - 1) * 6);
  for (let s = 0, o = 0; s < some; s++) for (let k = 0; k < K; k++) {
    const a = (s * K + Math.max(0, k - 1)) * 3, b = (s * K + Math.min(K - 1, k + 1)) * 3, p = (s * K + k) * 3, v = (s * K + k) * 2;
    for (let j = 0; j < 2; j++) { for (let c = 0; c < 3; c++) { P[(v + j) * 3 + c] = at3[p + c]; A[(v + j) * 3 + c] = (at3[b + c] - at3[a + c]) * 40; } S[v + j] = j ? 1 : -1; T[v + j] = tone[s] / 255; E[v + j] = k / (K - 1); }
    if (k < K - 1) { I.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], o); o += 6; }
  }
  const hg = new THREE.BufferGeometry(); hg.setIndex(new THREE.BufferAttribute(I, 1));
  for (const [name, a, size] of [['position', P, 3], ['along', A, 3], ['side', S, 1], ['tone', T, 1], ['tip', E, 1]]) hg.setAttribute(name, new THREE.BufferAttribute(a, size));
  const colour = c => ({ value: new THREE.Color(c) });
  const hairMat = new THREE.ShaderMaterial({ vertexShader: HAIR_V, fragmentShader: HAIR_F, side: THREE.DoubleSide, uniforms: { width: { value: H.width / Math.sqrt(strands) }, px: { value: .0004 }, centre: { value: new V3(...H.centre) }, dark: colour(H.dark), brown: colour(H.brown), silver: colour(H.grey), ambient: { value: new THREE.Color(.10, .12, .17) }, ldir: { value: lights.map(() => new V3()) }, lcol: { value: lights.map(() => new THREE.Color()) } } });
  const head = bones[at.Head], carry = o => { o.updateMatrix(); o.applyMatrix4(head.matrixWorld.clone().invert()); head.add(o); };
  const hair = new THREE.Mesh(hg, hairMat); hair.frustumCulled = false; carry(hair);
  if (man.core) { // what is under a coil of hair, so that nothing shows through it
    const [r, thick, x, y, z, flat] = man.core, core = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 12, 28), new THREE.MeshStandardMaterial({ color: '#0f0b0a', roughness: .7 }));
    core.position.set(x, y, z); core.scale.z = flat; core.castShadow = true; carry(core);
  }
  const clips = Object.fromEntries(Object.entries(man.clips).map(([k, c]) => [k, { fps: c.fps, n: c.n, q: arr(c.q), h: arr(c.h), dur: (c.n - 1) / c.fps, from: c.from || [0] }]));
  const toView = new V3();
  return {
    id: man.id, root, bones, at, mesh: face, dict: face.morphTargetDictionary, clips, nb: man.parents.length - 2, names: man.bones, parents: man.parents, rest: man.rest, eyes: man.eyes,
    /** The hair is lit by hand: tells it where the lamps are, and how large a dot on the screen is. */
    relight(camera, height) {
      hairMat.uniforms.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height;
      lights.forEach((l, i) => { toView.copy(l.position).sub(l.target.position).normalize().transformDirection(camera.matrixWorldInverse); hairMat.uniforms.ldir.value[i].copy(toView); hairMat.uniforms.lcol.value[i].copy(l.color).multiplyScalar(l.userData.hair); });
    },
  };
}
function spread(a, vid) { const out = new Float32Array(vid.length * 3); for (let i = 0; i < vid.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = a[vid[i] * 3 + c]; return out; }
function normals(p, vid, idx) {
  const N = new Float32Array(p.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = vid[idx[i]] * 3, b = vid[idx[i + 1]] * 3, c = vid[idx[i + 2]] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

/** Reads a movement at a time (seconds, looping there and back) into `out`, as local turns of each joint. */
export function readClip(c, t, nb, out, hip) {
  let f = Math.max(0, t) * c.fps; const L = c.n - 1; if (L > 0) { f %= 2 * L; if (f > L) f = 2 * L - f; } else f = 0;
  const i = Math.floor(f), j = Math.min(L, i + 1), u = f - i, { q, h } = c;
  for (let k = 0; k < nb; k++) {
    const x = (i * nb + k) * 4, y = (j * nb + k) * 4, d = (q[x] * q[y] + q[x + 1] * q[y + 1] + q[x + 2] * q[y + 2] + q[x + 3] * q[y + 3] < 0 ? -1 : 1) * u, e = 1 - u;
    out[k].set(q[x] * e + q[y] * d, q[x + 1] * e + q[y + 1] * d, q[x + 2] * e + q[y + 2] * d, q[x + 3] * e + q[y + 3] * d).normalize();
  }
  hip.set(h[i * 3] * (1 - u) + h[j * 3] * u, h[i * 3 + 1] * (1 - u) + h[j * 3 + 1] * u, h[i * 3 + 2] * (1 - u) + h[j * 3 + 2] * u);
}
