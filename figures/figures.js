// Death at Blackmere: human figures, portraits and small props, painted in code.
//
// BlackmereFigures.svg(id, {view, phase, walk, idle, blink, talk})  -> innards for viewBox "-60 -182 120 194", feet on y = 0
// BlackmereFigures.portrait(id, {expr, blink, talk})                -> innards for viewBox "0 0 400 480", transparent behind
// BlackmereFigures.prop(name)                                       -> {svg, viewBox, w, h, anchor}
//
// How it works. Everybody is a small 3D model. Heads, hair, hats and shoulders are sculpted from smooth
// solids and lit by a warm lantern and a cold moon, then written out as gradient strips ("render").
// Bodies are lofted tubes hung on a walking skeleton ("tube"). Eyes, lips, brows, strands of hair and
// tailoring are painted on top, on points that sit on the modelled surface. No DOM, no filters, no images.
const BlackmereFigures = (() => {
  // ---------------------------------------------------------------- small maths
  const { abs, max, min, sin, cos, sqrt, PI, hypot, round, floor, exp } = Math;
  const f1 = n => round(n * 10) / 10, f2 = n => round(n * 100) / 100;
  const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const table = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const t = (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return mix(T[i - 1][1], T[i][1], t * t * (3 - 2 * t)); } return T[T.length - 1][1]; };
  const rng = s => () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };
  const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
  const tone = v => { v = max(0, v); v = v * (1 + v * .12) / (1 + v * .62); return round(255 * cl(Math.pow(v, 1 / 2.2))); };
  const hex = c => '#' + ((1 << 24) | (tone(c[0]) << 16) | (tone(c[1]) << 8) | tone(c[2])).toString(16).slice(1);
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const norm = v => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  let uid = 0; const nid = () => 'bm' + (uid = (uid + 1) % 1e7).toString(36) + '_';

  // ---------------------------------------------------------------- solids
  const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
    const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz, k0 = sqrt(X * X + Y * Y + Z * Z), a = X / rx, b = Y / ry, c = Z / rz, k1 = sqrt(a * a + b * b + c * c);
    return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
  const cap = (ax, ay, az, bx, by, bz, r0, r1 = r0) => { // a rod with rounded ends that may taper
    const ux = bx - ax, uy = by - ay, uz = bz - az, L = ux * ux + uy * uy + uz * uz;
    return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, t = cl((px * ux + py * uy + pz * uz) / L), dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t; return sqrt(dx * dx + dy * dy + dz * dz) - r0 - (r1 - r0) * t; };
  };
  // list of [solid, blend, 'cut' to carve, 'x' when the solid is not mirrored]
  const solid = list => (x, y, z) => {
    const ax = abs(x); let d = 1e3;
    for (let i = 0; i < list.length; i++) { const p = list[i], e = p[0](p[3] ? x : ax, y, z); d = p[2] ? smax(d, -e, p[1]) : smin(d, e, p[1]); }
    return d;
  };

  // ---------------------------------------------------------------- camera and light
  // Model space: x to the viewer's right, y up, z towards the viewer. The lights stay fixed in screen space.
  function camera(yaw, pitch, scale, ox, oy, roll = 0) {
    const a = cos(yaw), b = sin(yaw), c = cos(pitch), d = sin(pitch), e = cos(roll), g = sin(roll);
    const R0 = [a, 0, b], U0 = [d * b, c, -d * a], F = [-c * b, d, c * a];
    const R = [0, 1, 2].map(i => R0[i] * e + U0[i] * g), U = [0, 1, 2].map(i => U0[i] * e - R0[i] * g);
    const pr = p => [ox + scale * (p[0] * R[0] + p[1] * R[1] + p[2] * R[2]), oy - scale * (p[0] * U[0] + p[1] * U[1] + p[2] * U[2])];
    const un = (u, v, w) => [R[0] * u + U[0] * v + F[0] * w, R[1] * u + U[1] * v + F[1] * w, R[2] * u + U[2] * v + F[2] * w];
    const depth = p => p[0] * F[0] + p[1] * F[1] + p[2] * F[2];
    return { R, U, F, pr, un, depth, scale, ox, oy };
  }
  const LIGHT = { key: [.8, .3, .5], keyC: [2.05, 1.5, 1.0], moon: [-.78, .38, -.42], moonC: [.42, .66, 1.15], amb: [.05, .048, .066], fill: [.2, .145, .125], fillD: [-.25, .1, .95] };
  function lights(cam, o = {}) { const l = { ...LIGHT, ...o }; return { ...l, K: norm(cam.un(...norm(l.key))), M: norm(cam.un(...norm(l.moon))), D: norm(cam.un(...norm(l.fillD))), V: cam.F }; }
  function shade(m, p, n, l, sh = 1, ao = 1) {
    const a = typeof m.a === 'function' ? m.a(p, n) : m.a, w = m.wrap || 0, V = l.V;
    const kl = n[0] * l.K[0] + n[1] * l.K[1] + n[2] * l.K[2], nv = cl(n[0] * V[0] + n[1] * V[1] + n[2] * V[2]);
    const dif = max(0, (kl + w) / (1 + w)) ** 1.15 * sh, ml = max(0, n[0] * l.M[0] + n[1] * l.M[1] + n[2] * l.M[2] + .25);
    const fl = max(0, .35 + .65 * (n[0] * l.D[0] + n[1] * l.D[1] + n[2] * l.D[2])), rim = (1 - nv) ** 2.2 * ml * (m.rim == null ? 1 : m.rim), H = norm([l.K[0] + V[0], l.K[1] + V[1], l.K[2] + V[2]]);
    const nh = max(0, n[0] * H[0] + n[1] * H[1] + n[2] * H[2]), sp = (m.spec || 0) * nh ** (m.gloss || 20) * sh, sheen = (m.sheen || 0) * (1 - nv) ** 3 * (.3 + dif);
    const bleed = m.sss ? m.sss * exp(-kl * kl * 14) * (.35 + .65 * sh) : 0, out = [0, 0, 0];
    for (let i = 0; i < 3; i++) out[i] = a[i] * (l.keyC[i] * dif + ao * (l.amb[i] + l.fill[i] * fl) + bleed * [.55, .13, .06][i]) + l.keyC[i] * (sp + sheen * .12) * (.4 + .6 * ao) + l.moonC[i] * rim * (.1 + a[i] * 1.1) * (.3 + .7 * ao);
      if (l.pool) { const k = mix(.4, 1, ss(-3, -1.5, p[1])); out[0] *= k; out[1] *= k; out[2] *= k; } // the lamp is held near the face, so light falls away down the coat
    if (l.ground) { const k = mix(.58, 1, ss(-10, 95, p[1])); out[0] *= k; out[1] *= k; out[2] *= k; } // and the floor of a dark room keeps the feet in shadow
    return out;
  }

  // ---------------------------------------------------------------- paths
  const pt = p => f1(p[0]) + ' ' + f1(p[1]);
  function curve(P, closed) { // smooth line through points
    const n = P.length; if (n < 2) return ''; let o = 'M' + pt(P[0]); const g = i => closed ? P[(i + n) % n] : P[cl(i, 0, n - 1)];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); o += `C${pt([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${pt([c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6])} ${pt(c)}`; }
    return o + (closed ? 'Z' : '');
  }
  const poly = P => 'M' + P.map(pt).join('L') + 'Z';
  const fill = (d, c, o = 1, more = '') => `<path d="${d}" fill="${c}"${o < 1 ? ` opacity="${f2(o)}"` : ''} ${more}/>`;
  const line = (d, c, w, o = 1, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f2(w)}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` opacity="${f2(o)}"` : ''} ${more}/>`;
  // feathered edges without a filter: the same shape several times with a wider and wider faint outline
  function soft(d, c, o, w, open) {
    const n = w > 12 ? 7 : w > 2 ? 5 : 3, a = f2(1 - (1 - min(.98, o)) ** (1 / n)), i = nid(); let s = '';
    for (let k = 1; k < n; k++) s += `<use href="#${i}" stroke-width="${f1(w * k / (n - 1))}"/>`;
    return `<g fill="${open ? 'none' : c}" stroke="${c}" stroke-opacity="${a}" fill-opacity="${a}" stroke-linejoin="round" stroke-linecap="round"><path id="${i}" d="${d}" ${open ? `stroke-width="${f2(w * .12)}"` : 'stroke-width="0"'}/>${s}</g>`.replace(`<path id="${i}" d="${d}" stroke-width="0"/>`, `<path id="${i}" d="${d}"/>`);
  }
  function taper(P, w0, w1, w2) { // a brush stroke that swells and thins
    const n = P.length, A = [], B = [];
    for (let i = 0; i < n; i++) { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, t = i / (n - 1), w = (t < .5 ? mix(w0, w1, t * 2) : mix(w1, w2, t * 2 - 1)) / 2; A.push([P[i][0] - dy / l * w, P[i][1] + dx / l * w]); B.unshift([P[i][0] + dy / l * w, P[i][1] - dx / l * w]); }
    return curve(A) + curve(B).replace('M', 'L') + 'Z';
  }

  // ---------------------------------------------------------------- sculpt -> gradient strips
  // L: {d: solid, m: material, clip: path, box: [x0,y0,x1,y1] in screen units}. Returns svg text and the outline path.
  function render(L, all, cam, l, box, step) {
    const [x0, y0, x1, y1] = L.box || box, nx = round((x1 - x0) / step) + 1, ny = round((y1 - y0) / step) + 1, S = cam.scale, d = L.d;
    const D = new Float32Array(nx * ny), D2 = L.hide ? new Float32Array(nx * ny) : null, C = new Array(nx * ny), F = cam.F, far = L.far || 2.1, shd = all.length ? (x, y, z) => { let q = 9; for (const g of all) q = min(q, g(x, y, z)); return q; } : null;
    const eps = far > 50 ? .05 : .004, e = far > 50 ? .3 : .012, aoK = far > 50 ? 45 : 1, c0 = L.c || [0, 0, 0], w0 = cam.depth(c0);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = (x0 + i * step - cam.ox) / S, v = (cam.oy - y0 - j * step) / S, o = cam.un(u, v, w0 + far); let t = 0, m = 9, hit = false, x, y, z;
      for (let k = 0; k < 56; k++) { x = o[0] - F[0] * t; y = o[1] - F[1] * t; z = o[2] - F[2] * t; const q = d(x, y, z); if (q < m) m = q; if (q < eps) { hit = true; break; } t += q * .88; if (t > far * 2) break; }
      const q = j * nx + i;
      if (!hit) { D[q] = max(m, .001); if (D2) D2[q] = D[q]; continue; } let behind = 0;
      if (L.hide) { // something else stands in front of this point
        let T = 0; for (let k = 0; k < 40 && T < t; k++) { const q2 = L.hide(o[0] - F[0] * T, o[1] - F[1] * T, o[2] - F[2] * T); if (q2 < eps) break; T += q2 * .9; }
        if (T < t - .004) behind = cl((t - T) * .5, .002, .07);
      }
      const b = d(x, y, z), n = norm([d(x + e, y, z) - b, d(x, y + e, z) - b, d(x, y, z + e) - b]), p = [x, y, z];
      let sh = 1, ao = 1;
      if (shd) {
        let s = .06 * aoK; const g = .03 * aoK; for (let k = 0; k < 14 && s < 2.2 * aoK; k++) { const h = shd(x + n[0] * g + l.K[0] * s, y + n[1] * g + l.K[1] * s, z + n[2] * g + l.K[2] * s); sh = min(sh, .5 + (L.soft || 3.4) * h / s); if (sh <= 0) break; s += cl(h, .05 * aoK, .25 * aoK); }
        sh = ss(0, 1, sh); let oc = 0, w = 1; for (let k = 1; k < 5; k++) { const h = .09 * k * aoK; oc += w * (h - shd(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / aoK; w *= .72; } ao = L.aoMin ? L.aoMin + (1 - L.aoMin) * cl(1 - oc * 1.7) : cl(1 - oc * 1.7, .16, 1);
      }
      D[q] = -.22 * max(.02, n[0] * F[0] + n[1] * F[1] + n[2] * F[2]) ** 2 - .0005; if (D2) D2[q] = behind || D[q]; C[q] = behind && L.frontOnly ? null : shade(L.m, p, n, l, max(sh, L.shMin || 0), ao);
    }
    const ray = (X, Y, hide) => { // does the solid show at this exact point? used to find crisp edges between samples
      const o = cam.un((X - cam.ox) / S, (cam.oy - Y) / S, w0 + far); let t = 0, ok = false; const go = (g, lim) => { let T = 0; for (let k = 0; k < 80 && T < lim; k++) { const q = g(o[0] - F[0] * T, o[1] - F[1] * T, o[2] - F[2] * T); if (q < eps) return T; T += q * .88; } return -1; };
      t = go(d, far * 2); if (t < 0) return false; if (!hide) return true; ok = go(L.hide, t - .004); return ok < 0;
    };
    const outline = contour(D, nx, ny, x0, y0, step, (X, Y) => ray(X, Y, false));
    if (L.blur) { const B = C.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, c = B[q]; if (!c) continue; const o = [c[0] * 4, c[1] * 4, c[2] * 4]; let w = 4; for (const [k, g] of [[-1, 2], [1, 2], [-nx, 2], [nx, 2], [-nx - 1, 1], [-nx + 1, 1], [nx - 1, 1], [nx + 1, 1]]) { const b = B[q + k]; if (b) { w += g; o[0] += b[0] * g; o[1] += b[1] * g; o[2] += b[2] * g; } } C[q] = mul(o, 1 / w); } }
    for (let r = 0; r < 2; r++) { const add = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; if (C[q]) continue; let c = null; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = i + a, Y = j + b; if (X >= 0 && Y >= 0 && X < nx && Y < ny && C[Y * nx + X]) { c = C[Y * nx + X]; break; } } if (c) add.push([q, c]); } for (const [q, c] of add) C[q] = c; }
    const at = (x, y) => { const i = cl(round((x - x0) / step), 0, nx - 1), j = cl(round((y - y0) / step), 0, ny - 1); return C[j * nx + i] || [.02, .02, .02]; };
    const id = nid(), ramp = nid(); let defs = '', body = '', first = true;
    for (let i = 0; i < nx; i++) {
      const st = []; for (let j = 0; j < ny; j++) if (C[j * nx + i]) st.push([j, C[j * nx + i]]);
      if (!st.length) { first = true; continue; }
      const keep = simplify(st, L.tol), a = st[0][0], b = max(a + 1, st[st.length - 1][0]), g = nid(), Y = y0 + a * step, H = (b - a) * step;
      defs += `<linearGradient id="${g}" x2="0" y2="1">${keep.map(s => `<stop offset="${round((s[0] - a) / (b - a) * 1e4) / 1e4}" stop-color="${hex(s[1])}"/>`).join('')}</linearGradient>`;
      body += `<path d="M${f2(x0 + (i - 1) * step)} ${f2(Y)}h${f2(step * 2 + .7)}v${f2(H)}h${f2(-step * 2 - .7)}z" fill="url(#${g})"${first ? '' : ` mask="url(#${ramp})"`}/>`; first = false;
    }
    const clip = L.clip ? `<clipPath id="${id}c"><path d="${L.clip}"/></clipPath>` : '';
    defs += `<linearGradient id="${ramp}g"><stop stop-color="#000"/><stop offset="${f2(step / (step * 2 + .7))}" stop-color="#fff"/></linearGradient><mask id="${ramp}" maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1"><path d="M0 0H1V1H0Z" fill="url(#${ramp}g)"/></mask><clipPath id="${id}"><path d="${outline}"/></clipPath>` + clip;
    const over = D2 ? contour(D2, nx, ny, x0, y0, step, (X, Y) => ray(X, Y, true)) : '';
    return { svg: `<defs>${defs}</defs>${clip ? `<g clip-path="url(#${id}c)">` : ''}<g clip-path="url(#${id})"><g id="${id}b">${body}</g></g>${clip ? '</g>' : ''}`, over: D2 ? `<clipPath id="${id}o"><path d="${over}"/></clipPath><g clip-path="url(#${id}o)"><use href="#${id}b"/></g>` : '', front: D2 ? `<defs>${defs}</defs><clipPath id="${id}o"><path d="${over}"/></clipPath>${clip ? `<g clip-path="url(#${id}c)">` : ''}<g clip-path="url(#${id}o)">${body}</g>${clip ? '</g>' : ''}` : '', dabs: (R, n, w, o, dir) => dabs(C, nx, ny, x0, y0, step, D2 ? id + 'o' : id, R, n, w, o, dir), outline, clip: id, at };
  }
  // loose brush marks that pick up the colour underneath, so the modelling reads as paint
  function dabs(C, nx, ny, x0, y0, step, id, R, n, w, op, dir) {
    let o = ''; for (let i = 0; i < n; i++) { const a = floor(R() * nx), b = floor(R() * ny), c = C[b * nx + a]; const near = [b * nx + a - 2, b * nx + a + 2, (b - 2) * nx + a, (b + 2) * nx + a].map(q => C[q]); if (!c || near.some(q => !q || abs(q[0] - c[0]) > .35 * (c[0] + .02))) continue; const x = x0 + a * step, y = y0 + b * step, t = dir + (R() - .5) * 1.5, l = w * (1.4 + R() * 2), k = .82 + R() * .4, W = w * (.5 + R() * .7); o += `<path d="M${f1(x)} ${f1(y)}q${f1(cos(t) * l * .5 + 1)} ${f1(sin(t) * l * .5 - 1)} ${f1(cos(t) * l)} ${f1(sin(t) * l)}" stroke="${hex(mul(c, k))}" stroke-width="${f1(W)}"/>`; }
    return `<g clip-path="url(#${id})" fill="none" stroke-linecap="round" opacity="${op}">${o}</g>`;
  }
  function simplify(st, tol = 3.2) { // drop stops a straight blend would give anyway
    const out = [st[0]]; let i = 0;
    while (i < st.length - 1) {
      let j = i + 1;
      for (let k = i + 2; k < st.length && k - i < 14; k++) {
        let ok = true; const A = st[i], B = st[k];
        for (let m = i + 1; m < k && ok; m++) { const t = (st[m][0] - A[0]) / (B[0] - A[0]); for (let c = 0; c < 3; c++) if (abs(tone(st[m][1][c]) - mix(tone(A[1][c]), tone(B[1][c]), t)) > tol) { ok = false; break; } }
        if (!ok) break; j = k;
      }
      out.push(st[j]); i = j;
    }
    return out;
  }
  function contour(D, nx, ny, x0, y0, s, test) { // marching squares, joined into loops
    const val = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? null : D[j * nx + i], next = new Map(), key = (i, j, h) => (j + 2) * (nx + 4) * 2 + (i + 2) * 2 + h, P = new Map();
    const V = (i, j) => { const v = val(i, j); return v == null ? .02 : v; };
    const edge = (i, j, h) => { const k = key(i, j, h); if (!P.has(k)) { const a = V(i, j), b = h ? V(i, j + 1) : V(i + 1, j), t = i < 0 || j < 0 || (h ? j : i) >= (h ? ny : nx) - 1 ? .5 : (() => { let lo = 0, hi = 1; const A = a < 0; for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (test(h ? x0 + i * s : x0 + (i + m) * s, h ? y0 + (j + m) * s : y0 + j * s) === A) lo = m; else hi = m; } return (lo + hi) / 2; })(); P.set(k, h ? [x0 + i * s, y0 + (j + t) * s] : [x0 + (i + t) * s, y0 + j * s]); } return k; };
    for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
      const a = V(i, j) < 0, b = V(i + 1, j) < 0, c = V(i + 1, j + 1) < 0, d = V(i, j + 1) < 0, n = a + b * 2 + c * 4 + d * 8; if (!n || n === 15) continue;
      const T = () => edge(i, j, 0), R = () => edge(i + 1, j, 1), B = () => edge(i, j + 1, 0), L = () => edge(i, j, 1), add = (p, q) => next.set(p, q);
      ({ 1: () => add(L(), T()), 2: () => add(T(), R()), 3: () => add(L(), R()), 4: () => add(R(), B()), 5: () => { add(L(), T()); add(R(), B()); }, 6: () => add(T(), B()), 7: () => add(L(), B()), 8: () => add(B(), L()), 9: () => add(B(), T()), 10: () => { add(T(), R()); add(B(), L()); }, 11: () => add(B(), R()), 12: () => add(R(), L()), 13: () => add(R(), T()), 14: () => add(T(), L()) })[n]();
    }
    let out = '';
    while (next.size) {
      const st = next.keys().next().value, loop = []; let k = st; while (next.has(k)) { loop.push(P.get(k)); const q = next.get(k); next.delete(k); k = q; }
      if (loop.length < 4) continue;
      const m = loop.map((p, i) => { const q = loop[(i + 1) % loop.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
      out += 'M' + pt(m[m.length - 1]) + loop.map((p, i) => `Q${pt(p)} ${pt(m[i])}`).join('') + 'Z';
    }
    return out || 'M0 0Z';
  }
  // ---------------------------------------------------------------- the cast
  // face: jw jaw width, ch chin, ck cheekbone, nl nose length, nw nose width, nb bridge height, br brow ridge, nk neck, sh shoulder width, age 0..1
  const cast = {
    ash:   { name: 'Ash', accent: '#e0a54c', yaw: -.42, skin: '#c08563', blush: '#b0573c', hair: '#3b271a', grey: .25, eye: '#5d6a62', cut: 'short', hat: 'fedora', wear: 'trench', cloth: '#8f7250', under: '#ddd3c0', tie: '#7d2a22', legs: '#3c3640', lantern: true, male: true, beard: .55, face: { jw: 1.1, ch: 1.12, ck: .95, nl: 1.05, nw: 1.12, nb: 1.15, br: 1.3, nk: .45, sh: 1.04, tilt: -.004, age: .75, hollow: .5, lip: .8, ew: .97 }, tall: 1.0 },
    reed:  { name: 'Reed', accent: '#5cbcb4', yaw: -.36, skin: '#e0ab8b', blush: '#c9644e', hair: '#7e3218', eye: '#4d6a4c', cut: 'bob', hat: 'cloche', wear: 'coat', cloth: '#1f4d4b', under: '#e2d5bd', tie: '#e2d5bd', legs: '#8d6a59', lantern: true, lips: '#98352f', freckles: true, face: { jw: .99, ch: .92, ck: 1.05, nl: .9, nw: .85, nb: .9, br: .45, nk: .345, sh: .86, tilt: .02, age: .12, hollow: 0, lip: 1.0, ew: 1.08 }, tall: .955 },
    third: { name: 'Cole', accent: '#b98ad6', yaw: -.4, skin: '#6f4229', blush: '#6e2f1e', hair: '#1a1413', grey: .5, eye: '#3a2114', cut: 'crop', hat: 'cap', wear: 'tweed', cloth: '#4b3a55', under: '#dcd3c2', tie: '#a07628', legs: '#453c4a', lantern: true, male: true, beard: 1, face: { jw: 1.12, ch: 1.05, ck: 1.1, nl: .98, nw: 1.38, nb: .85, br: 1.1, nk: .47, sh: 1.12, age: .55, hollow: .15, lip: 1.35, ew: 1.02 }, tall: 1.02 },
    fourth:{ name: 'Wren', accent: '#e07a5f', yaw: -.34, skin: '#c78a62', blush: '#b4553d', hair: '#1a1212', eye: '#4a2c18', cut: 'plait', hat: 'beret', wear: 'cape', cloth: '#74261f', under: '#e0d5c2', tie: '#2e2224', legs: '#40302f', lantern: true, lips: '#8b3a34', face: { jw: 1.04, ch: .9, ck: 1.2, nl: .84, nw: 1.08, nb: .8, br: .5, nk: .35, sh: .88, tilt: .03, age: .05, hollow: 0, lip: 1.2, ew: 1.12 }, tall: .95 },
    vera:  { name: 'Vera Vale', accent: '#d9b25f', yaw: .4, skin: '#e2b498', blush: '#c26a58', hair: '#1d1517', grey: .22, eye: '#4c5258', cut: 'updo', wear: 'gown', cloth: '#1b1720', legs: '#15121a', trim: '#d3a94f', lips: '#7f1f2a', pearls: true, face: { jw: .93, ch: .92, ck: 1.12, nl: 1.02, nw: .88, nb: 1.08, br: .5, nk: .335, sh: .86, tilt: -.006, age: .5, hollow: .15, lip: .95, ew: 1.06 }, tall: .985 },
    felix: { name: 'Felix Grey', accent: '#c3ccd6', yaw: .44, skin: '#d6a07c', blush: '#bd614a', hair: '#40281a', eye: '#4a5a66', cut: 'slick', wear: 'dinner', cloth: '#20212c', under: '#ece6d8', legs: '#23242e', trim: '#c9d2dc', male: true, moustache: true, beard: .15, face: { jw: 1.0, ch: 1.02, ck: 1.12, nl: 1.02, nw: .95, nb: 1.12, br: .95, nk: .4, sh: 1.0, tilt: .016, age: .28, hollow: .28, lip: .9, ew: 1.04 }, tall: 1.015 },
    iris:  { name: 'Iris Bell', accent: '#a9b1b8', yaw: .24, skin: '#a4694a', blush: '#97462f', hair: '#1c1210', eye: '#3b2215', cut: 'bun', wear: 'suit', cloth: '#6d747d', under: '#e2dbcc', legs: '#7a5341', trim: '#dfe5ea', glasses: true, book: true, lips: '#7d352f', face: { jw: .98, ch: .95, ck: 1.05, nl: 1.04, nw: .98, nb: 1.12, br: .55, nk: .335, sh: .84, tilt: .024, age: .2, hollow: 0, lip: 1.08, ew: 1.08 }, tall: .94 }
  };

  // ---------------------------------------------------------------- sculpting a head. Eyes at y = 0, chin at -1.15, crown at +1.15
  function skull(c) {
    const f = c.face, m = c.male ? 1 : 0, nl = f.nl, nt = -.4 * nl, a = [
      [ell(0, .3, -.14, .755, .85, .95), .1], [ell(0, -.12, .1, .61, .72, .64), .3], [ell(0, -.66, .13, .52 * f.jw, .4, .5), .22],
      [cap(.6 * f.jw, -.42, -.12, .2 * f.jw, -.99, .4, .1, .11), .3], [ell(0, -1.0, .52, .19 * f.ch, .135 * f.ch, .15), .17],
      [ell(.4, -.2, .4, .2, .15, .2 * f.ck), .34], [cap(.05, .2, .72, .4, .22, .55, .07 + .03 * f.br), .18],
      [ell(.3, .035, .93, .2, .105, .19), .16, 1], [ell(.315, -.01, .535, .165, .12, .155), .05]];
    if (f.hollow) a.push([ell(.6, -.58, .52, .1, .2, .13 * f.hollow + .02), .4, 1]);
    a.push([cap(0, .16, .76 + .03 * f.nb, 0, nt + .03, .93, .045, .07), .13], [ell(0, nt, .94, .085 * f.nw, .075, .08), .08], [ell(.1 * f.nw, nt - .03, .83, .062 * f.nw, .058, .1), .06], [ell(.065 * f.nw, nt - .1, .9, .035, .03, .06), .04, 1],
      [ell(0, -.7, .56, .27, .23, .25), .2], [ell(0, -.655, .795, .15, .035, .05 * f.lip), .07], [ell(0, -.755, .775, .13, .042, .055 * f.lip), .06], [ell(0, -.86, .84, .16, .04, .06), .1, 1], [ell(0, -.55, .87, .025, .07, .04), .06, 1]);
    // ears: a shell with a bowl carved into it
    a.push([ell(.79, -.1, -.1, .055, .245, .15), .06], [ell(.75, -.33, -.05, .05, .08, .07), .06], [ell(.86, -.06, -.07, .05, .14, .075), .04, 1]);
    // neck with its two front cords and, for men, an Adam's apple
    a.push([cap(0, -.8, -.22, 0, -2.1, -.34, f.nk, f.nk + .02), .16], [cap(f.nk * .98, -.72, -.2, .13, -1.86, .12, .085, .075), .16]);
    if (m) a.push([ell(0, -1.42, .18, .07, .12, .07), .12]);
    const s = f.sh, body = solid([[cap(0, -1.4, -.36, 1.2 * s, -2.06, -.36, .3, .27), .2], [ell(1.36 * s, -2.44, -.34, .36, .46, .4), .3], [cap(1.42 * s, -2.5, -.34, 1.56 * s, -4, -.2, .37, .33), .1], [ell(0, -3.05, -.2, 1.24 * s, 1.35, .72), .3], [cap(1.13 * s, -2.42, .42, 1.12 * s, -3.6, .62, .06, .14), .22, 1], [cap(.12, -1.9, .22, 1.05 * s, -1.83, -.08, .05), .12]]);
    const head = solid(a);
    const neck = cap(0, -.8, -.22, 0, -2.1, -.34, f.nk, f.nk + .02), trunk = (x, y, z) => smin(body(x, y, z), neck(x, y, z), .2);
    return { head, body, neck, trunk, skin: (x, y, z) => y > -1.1 ? head(x, y, z) : smin(head(x, y, z), body(x, y, z), .22) };
  }
  function skinTone(c) {
    const b = lin(c.skin), r = lin(c.blush), blue = c.male && c.beard < .9 ? mixc(mul(b, .55), [.08, .09, .1], .4) : null, k = c.beard || 0, lid = mixc(mul(b, .7), r, .3);
    return p => {
      const x = abs(p[0]), y = p[1], z = p[2]; let o = b;
      const cheek = exp(-(((x - .45) / .2) ** 2 + ((y + .27) / .17) ** 2)) * .28, nose = z > .8 ? exp(-((x / .14) ** 2 + ((y + .4) / .13) ** 2)) * .34 : 0, ear = x > .73 ? .35 : 0;
      o = mixc(o, r, cl(cheek + nose + ear, 0, .6));
      if (y > -.2 && y < .25 && z > 0) o = mixc(o, lid, exp(-(((x - .31) / .2) ** 2 + ((y - .02) / .13) ** 2)) * .6);
      if (blue) { const w = ss(-.42, -.56, y + .22 * ss(.35, .7, x) * -1) * ss(-1.5, -1.2, y) * ss(-.1, .15, z); o = mixc(o, blue, w * .62 * k); }
      return o;
    };
  }

  // hairline tables: how far forward (z) the hair reaches at each height y
  const LINES = {
    short: [[-.8, -1.6], [-.66, -.75], [-.45, -.3], [-.3, -.1], [-.22, .1], [.05, .2], [.25, .36], [.44, .44], [.6, .62], [.7, 1.2]],
    crop: [[-.8, -1.6], [-.66, -.75], [-.45, -.3], [-.3, -.1], [-.2, .12], [.05, .22], [.25, .38], [.46, .48], [.62, .64], [.7, 1.2]],
    slick: [[-.84, -1.6], [-.7, -.75], [-.5, -.3], [-.36, -.12], [-.28, .1], [.05, .2], [.25, .36], [.44, .42], [.6, .56], [.7, 1.2]],
    updo: [[-.9, -.8], [-.6, -.5], [-.35, -.25], [-.12, .08], [.1, .24], [.3, .36], [.46, .5], [.6, .68], [.7, 1.2]],
    bun: [[-.9, -.8], [-.6, -.5], [-.42, -.25], [-.22, .1], [.0, .3], [.2, .4], [.4, .5], [.55, .62], [.66, .8], [.72, 1.2]],
    plait: [[-.9, -.8], [-.6, -.4], [-.42, -.2], [-.22, .1], [.0, .3], [.2, .42], [.38, .54], [.52, .66], [.62, .8], [.68, 1.2]],
    bob: [[-1.2, .12], [-.6, .18], [-.2, .2], [.1, .3], [.3, .46], [.45, .56], [.6, .7], [.68, 1.2]]
  };
  function hairOf(c) {
    const T = LINES[c.cut], grow = { slick: .085, updo: .12, bob: .12, plait: .07, bun: .095, short: .06, crop: .035 }[c.cut];
    const vol = [[ell(0, .3, -.14, .755, .85, .95), .1], [ell(0, -.3, -.42, .62, .62, .56), .3]];
    if (c.cut === 'slick') vol.push([ell(0, .96, .1, .46, .2, .5), .4]);
    if (c.cut === 'bob') vol.push([ell(.72, -.34, -.1, .17, .56, .4), .2], [ell(.68, -.72, .02, .17, .17, .26), .2], [ell(0, -.45, -.62, .6, .56, .46), .3]);
    if (c.cut === 'plait') vol.push([ell(.64, .08, .0, .15, .4, .42), .2]);
    if (c.cut === 'bun') vol.push([ell(.64, .1, .0, .17, .4, .42), .2]);
    if (c.cut === 'updo') vol.push([ell(.62, .22, .02, .2, .36, .42), .25], [ell(.4, .72, .3, .3, .2, .24), .2]);
    const v = solid(vol), wave = c.cut === 'updo' ? (x, y, z) => .022 * sin(9 * y + 5 * z + 3 * abs(x)) : c.cut === 'bob' ? (x, y, z) => .014 * sin(26 * Math.atan2(z, abs(x))) : c.cut === 'bun' ? (x, y, z) => .012 * sin(11 * y - 6 * z) * ss(.2, .6, abs(x)) : c.cut === 'slick' ? (x, y, z) => .004 * sin(17 * x + 4 * z) : () => 0, soften = c.cut === 'bob' ? .12 : c.cut === 'crop' ? .2 : .5;
    const shell = (x, y, z) => { const t = ss(0, soften, table(T, y + (c.male ? .1 * ss(.1, .4, abs(x)) * ss(.3, .6, y) * (c.face.age + .3) : 0)) - z); return v(x, y, z) + .035 - (grow + .035 - wave(x, y, z)) * t; };
    const extra = [];
    if (c.cut === 'updo') extra.push(solid([[ell(0, 1.02, -.62, .5, .42, .46), .1], [ell(0, .3, -1.05, .42, .46, .3), .1]]));
    if (c.cut === 'bun') extra.push(solid([[ell(.0, .92, -.86, .42, .4, .36), .1]]));
    const all = extra.length ? (x, y, z) => { let d = shell(x, y, z); for (const e of extra) d = smin(d, e(x, y, z) + .016 * sin(30 * Math.atan2(y - (c.cut === 'bun' ? .92 : .5), x)), .05); return d; } : shell;
    return all;
  }
  // families of strands: two guide paths of directions from the middle of the head; the strands fill the space between
  const LOCKS = {
    short: [[[.1, .5, .86], [-.3, .95, 0], [-.2, .3, -1]], [[.8, .2, .5], [.95, .2, -.2], [.7, -.4, -.7]], [[-.1, .5, .86], [-.75, .5, .1], [-.7, -.3, -.7]], [[-.8, .2, .5], [-.97, 0, 0], [-.75, -.5, -.6]]],
    slick: [[[.42, .42, .8], [.34, .95, .15], [.2, .5, -.9]], [[-.2, .42, .88], [-.4, .95, .1], [-.4, .4, -.9]], [[-.2, .42, .88], [-.45, .9, .1], [-.4, .4, -.9]], [[-.82, .1, .5], [-.97, .15, -.15], [-.7, -.4, -.75]], [[.42, .42, .8], [.6, .85, .1], [.5, .3, -.9]], [[.82, .1, .5], [.97, .1, -.15], [.75, -.4, -.7]]],
    updo: [[[.05, .75, .68], [.55, .7, .5], [.92, .3, .2], [.75, .5, -.7]], [[.02, .36, .92], [.6, .2, .72], [.97, -.12, .15], [.75, -.1, -.8]], [[.02, .75, .68], [-.4, .8, .46], [-.9, .42, .2], [-.7, .5, -.7]], [[-.02, .36, .92], [-.62, .2, .7], [-.97, -.12, .15], [-.75, -.1, -.8]], [[.05, .7, .72], [.1, 1, .1], [.05, .95, -.7]], [[-.3, .75, .6], [-.35, 1, .1], [-.4, .9, -.7]]],
    bun: [[[.02, .8, .7], [.3, .95, .1], [.15, .9, -.6]], [[.02, .42, .92], [.75, .25, .55], [.98, -.1, .0], [.6, .2, -.8]], [[-.02, .8, .7], [-.3, .95, .1], [-.15, .9, -.6]], [[-.02, .42, .92], [-.75, .25, .55], [-.98, -.1, .0], [-.6, .2, -.8]]],
    plait: [[[-.25, .42, .88], [.1, .95, .2], [.6, .5, -.5]], [[-.2, .4, .9], [.6, .3, .7], [.95, -.2, -.1]], [[-.25, .42, .88], [-.6, .75, .2], [-.6, .4, -.7]], [[-.7, .1, .65], [-.97, -.05, .1], [-.7, -.4, -.6]]],
    bob: [[[.55, .5, .6], [.9, .1, .35], [.88, -.35, .3], [.72, -.68, .35]], [[.9, .3, 0], [1, 0, -.1], [.95, -.4, -.15], [.8, -.7, -.05]], [[-.55, .5, .6], [-.9, .1, .35], [-.88, -.35, .3], [-.72, -.68, .35]], [[-.9, .3, 0], [-1, 0, -.1], [-.95, -.4, -.15], [-.8, -.7, -.05]], [[-.9, .2, -.4], [-.8, 0, -.7], [-.7, -.45, -.65], [-.6, -.75, -.6]], [[.9, .2, -.4], [.8, 0, -.7], [.7, -.45, -.65], [.6, -.75, -.6]]]
  };
  LOCKS.crop = LOCKS.short;
  function strands(c, d, scene, cam, l, n, w, hairD) {
    const R = rng(c.name.length * 977 + 7), base = lin(c.hair), o0 = [0, .15, -.12], fam = LOCKS[c.cut], B = {}, G = lin('#a59c96'), m = { a: base, spec: .05, gloss: 14, rim: 1.2, wrap: .1 };
    for (let q = 0; q < fam.length; q += 2) for (let i = 0; i < n; i++) {
      const s = cl((i + R() * 1.6 - .3) / n), a = fam[q], b = fam[q + 1], T = a.length - 1, jit = (R() - .5) * .07, st = R() * .3, en = .75 + R() * .25; let P = [], lum = 0, cnt = 0;
      const flush = () => { if (P.length > 2) { const k = cl(round(sqrt(lum / cnt) * 10 * (.55 + R() * 1.0)), 0, 9), g = R() < (c.grey || 0) * .6 ? 'g' : ''; (B[k + g] = B[k + g] || []).push(curve(P)); } P = []; lum = cnt = 0; };
      for (let j = 0; j <= 9; j++) {
        const t = mix(st, en, j / 9) * T, k = min(T - 1, floor(t)), u = t - k, g = e => mix(mix(a[k][e], a[k + 1][e], u), lerpK(b, t / T, e), s) + (e === 0 ? jit : 0), v = norm([g(0), g(1), g(2)]);
        let r = 2.1, x, y, z; for (let e = 0; e < 26; e++) { x = o0[0] + v[0] * r; y = o0[1] + v[1] * r; z = o0[2] + v[2] * r; const h = d(x, y, z); if (h < .006) break; r -= h * .85; if (r < .5) break; }
        if (r < .5) { flush(); continue; }
        const h0 = d(x, y, z), e = .02, N = norm([d(x + e, y, z) - h0, d(x, y + e, z) - h0, d(x, y, z + e) - h0]), nv = N[0] * cam.F[0] + N[1] * cam.F[1] + N[2] * cam.F[2];
        let vis = nv > .06; for (let q2 = .12; vis && q2 < 1; q2 += .14) for (const S of scene) if (S(x + cam.F[0] * q2 + N[0] * .05, y + cam.F[1] * q2 + N[1] * .05, z + cam.F[2] * q2 + N[2] * .05) < -.01) { vis = false; break; }
        if (!vis || (hairD && hairD(x, y, z) > (i % 3 ? .012 : .034))) { flush(); continue; }
        const L = shade(m, [x, y, z], N, l); lum += (L[0] + L[1] + L[2]) / 3; cnt++; P.push(cam.pr([x, y, z]));
      }
      flush();
    }
    strands.n = Object.keys(B).map(k => k + ':' + B[k].length).join();
    return Object.keys(B).map(k => { const v = parseInt(k) / 9, cc = k.endsWith('g') ? mixc(mul(G, .1 + v * 1.1), mul(LIGHT.keyC, v * v * .16), .3) : [0, 1, 2].map(i => base[i] * (.12 + v * 2.6) + LIGHT.keyC[i] * v * v * .07); return line(B[k].join(''), hex(cc), w * (k.endsWith('g') ? 1 : .8 + .5 * R()), .62); }).join('');
  }

  // hats, each with its own tilt
  function hatOf(c, fine) {
    if (!c.hat) return null;
    const tilt = (ax, az, f) => { const a = cos(ax), b = sin(ax), e = cos(az), g = sin(az); return (x, y, z) => { const Y = y - .75, x1 = x * e + Y * g, y1 = -x * g + Y * e; return f(x1, y1 * a + z * b + .75, -y1 * b + z * a); }; };
    const col = lin(c.cloth), acc = lin(c.accent); let f, band, solid1, a = col;
    if (c.hat === 'fedora') {
      const cr = solid([[ell(0, .8, -.12, .87, .62, 1.0), .1], [ell(0, 1.2, -.12, .66, .46, .82), .3], [cap(0, 1.84, -.8, 0, 1.68, .5, .15), .26, 1], [ell(.5, 1.36, .72, .16, .34, .26), .22, 1]]); solid1 = cr;
      f = (x, y, z) => { const r = hypot(x / 1.24, (z + .06) / 1.42), h = .74 + .07 * x * x * ss(1.1, -.4, z) + .1 * ss(-.6, -1.4, z) - .16 * ss(.3, 1.4, z), br = max(abs(y - h) - (fine ? .028 : .055), (r - 1) * 1.15) * .62, k = max(cr(x, y, z), .72 - y); return smin(br, k, .05); };
      band = (x, y, z) => y > .77 + .12 * x * x && y < .99 && hypot(x / .95, (z + .08) / 1.1) < 1.02; a = lin('#7a5a37');
    } else if (c.hat === 'cloche') {
      const cr = solid([[ell(0, .35, -.14, .875, .87, 1.06), .1]]); solid1 = cr; const hem = (x, z) => .19 + .12 * z - .05 * x * x - (z < 0 ? -z * .16 : 0);
      f = (x, y, z) => { const h = hem(x, z); return smax(cr(x, y, z) - .13 * ss(h + .26, h - .02, y) ** 2 + .012 * sin(5 * x + 7 * y) * ss(.4, .9, y), (h - y) * .9, .03) * .85; };
      band = (x, y, z) => { const h = hem(x, z); return y > h + .12 && y < h + .34; }; f.band = '#d8c8a8';
    } else if (c.hat === 'cap') {
      const cr = solid([[ell(0, .86, -.02, .97, .34, 1.12), .1], [ell(0, .75, -.1, .82, .3, .98), .1]]), pk = ell(0, .66, .92, .56, .055, .36);
      f = (x, y, z) => smin(max(cr(x, y, z), .6 - y) + .006 * sin(14 * x), pk(x, y + .22 * x * x, z), .08);
      a = p => mul(col, .8 + .35 * (sin(p[0] * 34) * sin((p[1] + p[2]) * 34) > 0 ? 1 : 0) + .15 * sin(p[0] * 91 + p[2] * 57)); 
    } else {
      f = solid([[ell(.16, .98, -.1, 1.0, .3, 1.06), .12, 0, 1], [ell(0, .72, -.12, .8, .2, .98), .1, 0, 1], [cap(.14, 1.26, -.1, .15, 1.36, -.1, .025), .02, 0, 1], [ell(0, .45, 0, .9, .16, 1.1), .02, 1, 1]]);
      const g = f; f = (x, y, z) => g(x, y, z) + .008 * sin(9 * Math.atan2(z, x));
    }
    const T = { fedora: [.1, -.07], cloche: [.04, 0], cap: [.13, .06], beret: [-.05, .13] }[c.hat], base = f, d = tilt(T[0], T[1], base);
    const inv = (() => { let r; const t = tilt(T[0], T[1], (x, y, z) => { r = [x, y, z]; return 0; }); return p => { t(p[0], p[1], p[2]); return r; }; })();
    const bc = lin(base.band || '#2c1d14');
    const bandD = c.hat === 'fedora' ? tilt(T[0], T[1], (x, y, z) => smax(solid1(x, y, z) - .04, max(.74 - y, y - .95), .02)) : c.hat === 'cloche' ? tilt(T[0], T[1], (x, y, z) => { const h = .19 + .12 * z - .05 * x * x - (z < 0 ? -z * .16 : 0); return smax(solid1(x, y, z) - .035, max(h + .13 - y, y - h - .36), .02); }) : null;
    const mt = { wrap: .15, spec: .02, gloss: 8, sheen: .4, rim: 1 };
    return { d, m: { ...mt, a: typeof a === 'function' ? p => a(inv(p)) : a }, band: bandD, bm: { ...mt, a: bc, spec: .06 } };
  }

  // ---------------------------------------------------------------- faces
  // open/low eyelids, bi/bo inner and outer brow, sq frown, gx/gy gaze, mc mouth corners, mw width, op open, press lips, smirk
  const MOOD = {
    calm: { open: .9, low: .06, bi: 0, bo: 0, sq: 0, gx: 0, gy: 0, mc: 0, mw: 1, op: 0, press: 0, smirk: 0, fur: 0, yaw: 0, pitch: 0, roll: 0 },
    guarded: { open: .8, low: .22, bi: -.03, bo: .005, sq: .02, gx: -.35, gy: 0, mc: -.012, mw: .95, op: 0, press: .35, smirk: 0, fur: .3, yaw: .08, pitch: .03, roll: 0 },
    shaken: { open: 1.2, low: -.05, bi: .085, bo: -.02, sq: .025, gx: .1, gy: -.1, mc: -.04, mw: .92, op: .3, press: 0, smirk: 0, fur: .5, yaw: -.05, pitch: .07, roll: .04 },
    angry: { open: .84, low: .3, bi: -.06, bo: .012, sq: .045, gx: -.1, gy: .05, mc: -.045, mw: .98, op: .06, press: .5, smirk: 0, fur: 1, yaw: -.09, pitch: .1, roll: -.03 }
  };
  const HABIT = { // how each person wears a mood
    vera: { all: { bi: .035, open: -.14, mc: -.018, roll: .05, pitch: .04 }, calm: { gy: -.12 }, shaken: { bi: .02, op: .05 } },
    felix: { all: { roll: -.05 }, calm: { smirk: 1, open: -.05, mc: .02, low: .12, bo: .02 }, guarded: { smirk: .5, open: .1 }, shaken: { open: .1 } },
    iris: { all: { open: .06 }, calm: { bi: -.012, press: .2 }, guarded: { open: .05 } },
    ash: { all: { open: -.13, bi: -.015, low: .1 }, calm: { mc: -.012 } },
    reed: { all: { bo: .015 }, calm: { mc: .012, smirk: .35 } },
    third: { all: { low: .05 }, calm: { mc: .012 } },
    fourth: { all: { open: .03 }, calm: { mc: .008 } }
  };
  function mood(id, e) { const o = { ...(MOOD[e] || MOOD.calm) }, h = HABIT[id] || {}; for (const s of [h.all, h[e]]) for (const k in s || {}) o[k] += s[k]; return o; }

  // paints eyes, brows, mouth and lines onto the sculpt. fine = false for the small walking figures
  function face(id, c, k, cam, skinR, l, M, blink, talk, fine) {
    const u = cam.scale / 100, d = k.head, f = c.face, base = lin(c.skin), R = rng(id.length * 131 + 5), sh = c.male ? 0 : 1;
    const S = (x, y) => { let z = 1.4; for (let i = 0; i < 26; i++) { const q = d(x, y, z); if (q < .004) break; z -= q * .8; if (z < -.4) break; } return [x, y, z]; };
    const P = (x, y) => cam.pr(S(x, y)), lum = p => { const a = skinR.at(p[0], p[1]); return [a[0] / base[0], a[1] / base[1], a[2] / base[2]]; };
    const tint = (h, p, g = 1) => { const a = lin(h), b = lum(p); return hex([a[0] * b[0] * g, a[1] * b[1] * g, a[2] * b[2] * g]); };
    const dark = c.skin === '#6f4229' ? '#1c0b07' : '#4a2015', vis = (x, y, lim = .12) => { const p = S(x, y), e = .03, b = d(...p), n = norm([d(p[0] + e, p[1], p[2]) - b, d(p[0], p[1] + e, p[2]) - b, d(p[0], p[1], p[2] + e) - b]); if (n[0] * cam.F[0] + n[1] * cam.F[1] + n[2] * cam.F[2] < lim) return false; for (let t = .1; t < 1; t += .08) if (d(p[0] + cam.F[0] * t, p[1] + cam.F[1] * t, p[2] + cam.F[2] * t) < -.01) return false; return true; };
    let o = '';
    // lines of age and care
    const crease = (pts, w, a) => { if (a > .02 && vis(...pts[floor(pts.length / 2)], .32) && vis(...pts[0], .2)) o += fine ? soft(taper(pts.map(p => P(...p)), .3 * u, w * u, .3 * u), dark, a, 3.5 * u) : ''; };
    for (const s of [-1, 1]) {
      crease([[.15 * s * f.nw, -.4], [.25 * s, -.52], [.315 * s, -.66], [.32 * s, -.76]], 2.4, max(0, f.age - .15) * .42 + (M.fur * .1) + abs(M.smirk) * .08);
      if (f.age > .3) { crease([[.19 * s, -.105], [.25 * s, -.145], [.32 * s, -.16], [.39 * s, -.15], [.45 * s, -.12]], 2.6, f.age * .24); for (const q of [.03, -.03, -.08]) crease([[.52 * s, q * .7], [.575 * s, q * 1.3 + .005], [.62 * s, q * 2.1]], 1, f.age * .2); }
      crease([[(.25 + M.mw * .035) * s, -.7 + M.mc], [.3 * s, -.725 + M.mc * 1.4], [.31 * s, -.77 + M.mc]], 2.4, (f.age > .4 ? .12 : 0) + (M.mc < -.03 ? .2 : 0));
    }
    if (f.age > .3 || M.fur || M.bi > .05) { const q = max(f.age * .55, M.bi > .05 ? .75 : 0); for (const [y, w] of [[.42, .3], [.53, .34], [.64, .26]]) crease([[-w, y + .012], [-w * .4, y - .008 + max(0, M.bi) * .25], [0, y - .015], [w * .4, y - .008 + max(0, M.bi) * .25], [w, y + .012]], 1.7, q * .26); }
    if (M.fur) for (const s of [-1, 1]) crease([[.05 * s, .16], [.055 * s, .24], [.035 * s, .34]], 2.2, M.fur * .28);
    // eyes
    for (const s of [-1, 1]) {
      if (!vis(.3 * s, -.01)) continue;
      const w = .162 * f.ew, op = max(0, M.open * (1 - blink)), e = (a, b) => P(s * (.313 + a * w), .0 + b * .1 + a * (f.tilt == null ? .012 : f.tilt) + (f.age > .4 && a > .3 ? -.012 * a : 0));
      const U = [[-1, -.2], [-.62, .28 * op - .2 * (1 - op)], [-.1, .74 * op - .42 * (1 - min(1, op))], [.42, .66 * op - .4 * (1 - min(1, op))], [.8, .32 * op - .2 * (1 - min(1, op))], [1.03, .06]], lo = M.low * .28, D = [[.7, -.3 + lo], [.2, -.5 + lo], [-.35, -.46 + lo], [-.75, -.32 + lo * .6]];
      const up = U.map(q => e(...q)), dn = D.map(q => e(...q)), ctr = e(0, 0), open = op > .14;
      const hooded = f.age > .4 ? .2 : .32;
      if (open) {
        const id0 = nid(), shape = curve(up) + curve([up[up.length - 1], ...dn, up[0]]).replace('M', 'L') + 'Z', L = lum(e(0, -.55)), g = (L[0] + L[1] + L[2]) / 3, fw = hypot(...[0, 1].map(i => e(.5, 0)[i] - e(-.5, 0)[i])) / (w * 100 * u), r = 6.6 * u * (fine ? 1 : 1.12), ix = e(M.gx * .38 * s, .1 + M.gy * .7);
        const wh = q => hex([.4 * L[0] * q + .008, .36 * L[1] * q + .008, .33 * L[2] * q + .01]);
        o += `<defs><clipPath id="${id0}"><path d="${shape}"/></clipPath>`;
        if (fine) o += `<radialGradient id="${id0}i" cx=".42" cy=".68" r=".62"><stop stop-color="${hex(mul(lin(c.eye), .28 + g * 1.1))}"/><stop offset=".55" stop-color="${hex(mul(lin(c.eye), .12 + g * .55))}"/><stop offset=".85" stop-color="${hex(mul(lin(c.eye), .08 + g * .2))}"/><stop offset="1" stop-color="#0a0707"/></radialGradient><radialGradient id="${id0}w" gradientUnits="userSpaceOnUse" cx="${f1(ctr[0])}" cy="${f1(ctr[1])}" r="${f1(17 * u)}"><stop stop-color="${wh(1)}"/><stop offset=".6" stop-color="${wh(.82)}"/><stop offset="1" stop-color="${wh(.4)}"/></radialGradient>`;
        o += `</defs><g clip-path="url(#${id0})"><path d="${shape}" fill="${fine ? `url(#${id0}w)` : wh(.9)}"/><ellipse cx="${f1(ix[0])}" cy="${f1(ix[1])}" rx="${f2(r * min(1, fw * 1.05))}" ry="${f2(r)}" fill="${fine ? `url(#${id0}i)` : '#1a100c'}"/>`;
        if (fine) {
          const ip = nid(); let sp = ''; for (let i = 0; i < 26; i++) { const a = i / 26 * 2 * PI + R() * .1; sp += `M${f1(ix[0] + cos(a) * r * .42 * fw)} ${f1(ix[1] + sin(a) * r * .42)}L${f1(ix[0] + cos(a) * r * .8 * fw)} ${f1(ix[1] + sin(a) * r * .8)}`; }
          o += line(sp, hex(mul(lin(c.eye), .3 + g * 1.5)), .4 * u, .4) + `<ellipse cx="${f1(ix[0])}" cy="${f1(ix[1])}" rx="${f2(2.9 * u * fw)}" ry="${f2(2.9 * u)}" fill="#060404"/>`;
          o += soft(curve(up.map(q => [q[0], q[1] + 1 * u])), '#120806', .62, 7 * u, true);
          o += `<circle cx="${f1(ix[0] + 2.5 * u)}" cy="${f1(ix[1] - 2.3 * u)}" r="${f2(1.35 * u)}" fill="#fff3da"/><circle cx="${f1(ix[0] - 2.8 * u)}" cy="${f1(ix[1] + 1.6 * u)}" r="${f2(.8 * u)}" fill="#8fb4e6" opacity=".5"/>`;
          const tear = e(-.9, -.17); o += `<circle cx="${f1(tear[0])}" cy="${f1(tear[1])}" r="${f2(1.8 * u)}" fill="${tint(c.blush, ctr, 1.1)}" opacity=".7"/>`;
        }
        o += '</g>';
        if (fine) o += line(curve([...dn].reverse()), tint(c.blush, e(0, -.6), 1.25), 1.1 * u, .55) + line(curve(D.map(q => e(q[0], q[1] - .1)).reverse()), dark, .7 * u, .4);
      } else if (fine) o += soft(curve(up), dark, .4, 4 * u, true);
      const lash = open ? up : U.map(q => e(q[0], q[0] < -.95 ? -.2 : -.44 + .18 * abs(q[0]) ** 3 + lo * .5)), wing = sh ? [e(1.2, open ? .2 : -.2)] : [];
      o += fill(taper([...lash, ...wing], .5 * u, (sh ? 2.5 : 2.1) * u * (fine ? 1 : 1.5), .5 * u), '#140a08', fine ? .94 : .85);
      if (!fine) continue;
      if (sh) { let q = ''; for (let i = 0; i < 9; i++) { const t = .15 + i / 9 * .85, a = lerpP(lash, t), h = (1.5 + 2.6 * t) * u; q += `M${pt(a)}q${f1(s * (cam.F[0] * s < 0 ? 1 : .8) * h * .5)} ${f1(-h * .2 * (open ? 1 : -1))} ${f1(s * h * .85)} ${f1(-h * .75 * (open ? 1 : -.8))}`; } o += line(q, '#140a08', .65 * u, .8); }
      const cr = [[-.9, .1], [-.45, .74 * op + hooded], [.1, 1.02 * op + hooded], [.65, .78 * op + hooded], [1.1, .3]].map(q => e(q[0], q[1] + .1 * (1 - min(1, op))));
      o += soft(taper(cr, .4 * u, 2 * u, .4 * u), dark, .58, 3 * u);
    }
    // brows
    for (const s of [-1, 1]) {
      if (!vis(.28 * s, .2)) continue;
      const g = c.male ? 1.25 : .8, cock = M.smirk && s > 0 ? .02 * M.smirk : 0, hb = c.cut === 'crop' ? '#120c0b' : c.hair;
      const B = [[.1 - M.sq, .182 + M.bi], [.2 - M.sq * .6, .213 + M.bi * .62], [.34, .228 + sh * .008 + M.bo * .4 + cock], [.45, .215 + sh * .006 + M.bo + cock], [.545, .155 + M.bo * .8]].map(q => [q[0] * s, q[1]]);
      const bp = B.map(q => P(...q));
      if (!fine) { o += fill(taper(bp, 3 * u * g, 6 * u * g, 1.5 * u), hb, .85); continue; }
      o += soft(taper(bp, 3 * u * g, 4.2 * u * g, .8 * u), hb, .6, 3 * u); let q = '', q2 = '';
      for (let i = 0; i < 70; i++) { const t = R() ** .85, a = lerpP(bp, t), n = lerpP(bp, min(1, t + .08)), L = hypot(n[0] - a[0], n[1] - a[1]) || 1, dx = (n[0] - a[0]) / L, dy = (n[1] - a[1]) / L, up2 = mix(1.1, .18, t ** .6), h = (2.8 + R() * 2.2) * u * mix(1, .8, t), off = (R() - .35) * 3.4 * u * g * (1 - t * .7); const st = `M${f1(a[0])} ${f1(a[1] + off)}l${f1((dx + 0) * h * (1 - up2 * .4))} ${f1((dy - up2 * .7) * h)}`; if (R() < .75) q += st; else q2 += st; }
      o += line(q, hex(mul(lin(hb), .55)), .75 * u * g, .75) + line(q2, tint(c.grey > .4 ? '#8d837c' : hb, bp[1], 1.9), .6 * u * g, .55);
    }
    // the folds of the ear
    if (fine) for (const s of [-1, 1]) if (cam.F[0] * s > .1 || abs(cam.F[0]) < .25) {
      const q = (y, z, x = .835) => cam.pr([x * s, y, z]), L = lum(q(-.1, -.02)); if (c.cut === 'bob' || c.cut === 'updo' || c.cut === 'bun' || c.cut === 'plait') continue;
      o += soft(curve([q(-.0, .02), q(-.16, .0), q(-.27, .015)]), dark, .55, 5 * u, true) + soft(curve([q(-.24, -.13), q(-.02, -.19), q(.08, -.13), q(.1, -.06)]), dark, .4, 2.6 * u, true) + soft(curve([q(-.26, -.17), q(-.04, -.235), q(.11, -.16), q(.13, -.06)]), tint(c.skin, q(-.1, -.1), 1.6), .5, 2.6 * u, true) + soft(curve([q(-.27, -.08), q(-.32, -.04)]), tint(c.blush, q(-.3, -.06), 1.3), .4, 5 * u, true);
    }
    // nostrils and the wing of the nose
    const nt = -.4 * f.nl;
    if (fine) for (const s of [-1, 1]) {
      if (vis(.07 * s * f.nw, nt - .06)) o += soft(curve([[.035, -.095], [.06, -.07], [.095, -.075], [.1, -.095], [.065, -.105]].map(q => P(q[0] * s * f.nw, nt + q[1])), true), '#1d0a06', .72, 2 * u);
      if (vis(.15 * s * f.nw, nt - .03)) o += soft(taper([[.13, .045], [.168, .0], [.165, -.055], [.13, -.085]].map(q => P(q[0] * s * f.nw, nt + q[1])), .3 * u, 1.4 * u, .3 * u), dark, .5, 2.4 * u);
    } else if (vis(0, nt - .09)) o += soft(curve([[-.09, -.09], [0, -.1], [.09, -.09]].map(q => P(q[0] * f.nw, nt + q[1]))), dark, .5, 3 * u, true);
    // mouth
    const mw = .235 * M.mw * (c.male ? 1.1 : 1), my = -.7, og = (M.op + talk * .95) * .075, lipc = c.lips || (c.skin === '#6f4229' ? '#6a3428' : '#a25a48'), pr = 1 - M.press * .4, cy = s => my + M.mc + (s > 0 ? M.smirk * .032 : M.smirk * .004) - og * .15, F = f.lip * pr;
    if (vis(0, my) || vis(.12, my) || vis(-.12, my)) {
      const m = (x, y) => P(x * mw, y), ul = [m(-1.02, cy(-1)), m(-.6, my + .038 * F), m(-.2, my + .075 * F), m(0, my + .06 * F), m(.2, my + .075 * F), m(.6, my + .038 * F), m(1.02, cy(1))];
      const pu = [m(1.02, cy(1)), m(.55, my - .004 + (cy(1) - my) * .4), m(.2, my - .008), m(0, my + .002), m(-.2, my - .008), m(-.55, my - .004 + (cy(-1) - my) * .4), m(-1.02, cy(-1))];
      const pl = pu.map((p, i) => [p[0], p[1] + og * 100 * u * [0, .7, 1, 1, 1, .7, 0][i]]), dl = og, ll = [m(-1.02, cy(-1)), m(-.62, my - .058 * F - dl), m(-.22, my - .1 * F - dl), m(.22, my - .1 * F - dl), m(.62, my - .058 * F - dl), m(1.02, cy(1))], ctr = m(0, my - .06);
      const rev = a => [...a].reverse(), lowPath = curve([...pl].reverse()) + curve(rev(ll)).replace('M', 'L') + 'Z', upPath = curve(ul) + curve(pu).replace('M', 'L') + 'Z';
      if (fine) {
        const g1 = nid(), side = [m(-.8, my - .03), m(-.3, my - .03), m(.3, my - .03), m(.8, my - .03)], gr = (i, k2) => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${f1(side[0][0])}" y1="0" x2="${f1(side[3][0])}" y2="0">${side.map((p, j) => `<stop offset="${f2(j / 3)}" stop-color="${tint(lipc, p, k2)}"/>`).join('')}</linearGradient>`;
        if (og > .004) { const cav = curve(rev(pu)) + curve(rev(pl.slice().reverse())).replace('M', 'L') + 'Z'; o += fill(cav, '#160706') + (og > .02 ? `<clipPath id="${g1}t"><path d="${cav}"/></clipPath><g clip-path="url(#${g1}t)">${soft(curve([m(-.55, my + .012), m(-.2, my - .002), m(.2, my - .002), m(.55, my + .012)]), tint('#cdbba0', ctr, .62), .85, 5 * u, true)}</g>` : ''); }
        o += `<defs>${gr(g1 + 'a', .66)}${gr(g1 + 'b', 1)}</defs>` + soft(upPath, `url(#${g1}a)`, .78, 2.2 * u) + soft(lowPath, `url(#${g1}b)`, .72, 2.2 * u);
        o += soft(curve([m(-.45, my - .1 * F - dl - .02), m(0, my - .1 * F - dl - .035), m(.45, my - .1 * F - dl - .02)]), dark, .3, 8 * u, true);
        o += soft(taper([m(-.1, my - .05 * F - dl), m(.25, my - .055 * F - dl), m(.5, my - .045 * F - dl)], .4 * u, 2.2 * u, .4 * u), '#ffd9b4', c.lips ? .4 : .24, 2.6 * u);
        o += line(curve([m(-.18, my + .082 * F), m(0, my + .068 * F), m(.2, my + .082 * F), m(.5, my + .056 * F)]), '#ffcfa4', .8 * u, .22);
        o += fill(taper(rev(pu), .5 * u, 1.9 * u, .5 * u), '#1c0806', .82);
        for (const s of [-1, 1]) if (vis(mw * s * 1.03, cy(s))) o += soft(curve([m(1.0 * s, cy(s)), m(1.07 * s, cy(s) - .008)]), '#240c07', .5, 3.4 * u, true);
      } else o += fill(curve(ul) + curve(rev(ll)).replace('M', 'L') + 'Z', tint(lipc, ctr, .85), c.lips ? .9 : .6) + fill(taper(rev(pu), 1 * u, (4 + og * 150) * u, 1 * u), '#1c0806', .85);
    }
    if (!fine) { if (c.moustache && vis(0, -.56)) o += fill(taper([[-.24, -.62], [-.1, -.575], [0, -.585], [.1, -.575], [.24, -.62]].map(q => P(...q)), 3 * u, 11 * u, 3 * u), '#24140c', .95); return o; }
    if (c.freckles) { let q = ''; for (let i = 0; i < 95; i++) { const x = (R() + R() - 1) * .62, y = -.24 + (R() - .5) * .3 + (abs(x) < .1 ? .08 : 0); if (vis(x, y)) { const p = P(x, y); q += `M${pt(p)}h.01`; } } o += line(q, '#7c3a20', 1.5 * u, .34); }
    if (c.moustache) {
      let a = '', b = ''; o += soft(curve([[-.23, -.628], [-.14, -.578], [-.02, -.572], [.02, -.572], [.14, -.578], [.23, -.628], [.12, -.618], [0, -.605], [-.12, -.618]].map(q => P(...q)), true), c.hair, .72, 2 * u);
      for (let i = 0; i < 150; i++) { const s = R() < .5 ? -1 : 1, t = R(), x = s * (.015 + t * .19), y = mix(-.568, -.6, t) - R() * .02 * (1 - t * .5), p = P(x, y), q = P(x + s * (.03 + t * .02), y - .032 + t * .012), g = `M${pt(p)}L${pt(q)}`; if (R() < .7) a += g; else b += g; }
      o += line(a, hex(mul(lin(c.hair), .5)), .8 * u, .8) + line(b, tint(c.hair, P(.1, -.6), 1.8), .7 * u, .6);
    }
    if (c.beard && c.beard < .9) { let q = ''; for (let i = 0; i < 520 * c.beard; i++) { const x = (R() - .5) * 1.15, y = -.5 - R() * .72; if (y > -.5 - .25 * ss(.5, .15, abs(x)) && abs(x) > .3 && y > -.6) continue; if (abs(x) < .25 && y > -.8 && y < -.62) continue; if (abs(x) < .09 && y > -.6) continue; if (vis(x, y)) { const p = P(x, y); q += `M${pt(p)}l${f1((R() - .5) * .6 * u)} ${f1(.9 * u)}`; } } o += line(q, c.hair, .5 * u, .3); }
    return o;
  }
  function lerpK(b, t, e) { const a = t * (b.length - 1), i = min(b.length - 2, floor(a)); return mix(b[i][e], b[i + 1][e], a - i); }
  function lerpP(P, t) { const a = cl(t) * (P.length - 1), i = min(P.length - 2, floor(a)), u = a - i; return [mix(P[i][0], P[i + 1][0], u), mix(P[i][1], P[i + 1][1], u)]; }
  // ---------------------------------------------------------------- clothes for the portraits
  const turn = (d, a) => { const c = cos(a), s = sin(a); return (x, y, z) => d(x * c - z * s, y, x * s + z * c); };
  const either = (...a) => (x, y, z) => { let d = 9; for (const g of a) d = min(d, g(x, y, z)); return d; };
  const drape = (k, a) => (x, y, z) => a * (sin(5.2 * x + 3.1 * y + 1.5 * sin(2.2 * y + k)) * .6 + sin(9 * x - 6 * y + k) * .4);
  function wardrobe(c, k, by) {
    const L = [], s = c.face.sh, B = k.body0, col = lin(c.cloth), T = d => turn(d, by), put = (d, m, o = {}) => { L.push({ d: T(d), m, raw: d, ...o }); return L[L.length - 1]; };
    const fold = drape(c.name.length, .016), wool = { a: col, wrap: .2, sheen: .7, rim: 1 };
    const coat = (t, top, f = 1) => (x, y, z) => smax(B(x, y, z) - t - fold(x, y, z) * f * ss(-1.6, -2.1, y), min(y - top - .1 * ss(.2, -.5, z), .1 - k.neck(x, y, z)), .03);
    const V = (w, y0, y1) => [[-w, y0], [-w * .62, mix(y0, y1, .42)], [0, y1], [w * .62, mix(y0, y1, .42)], [w, y0], [w * .8, y0 + .12], [-w * .8, y0 + .12]];
    const lapel = (sg, w, y1, peak) => [[.3 * sg, -1.6], [(.28 + w * .62) * sg, -1.74], [(.3 + w) * sg, peak ? -1.96 : -2.02], [(.24 + w * .72) * sg, peak ? -2.12 : -2.08], [(.27 + w * .78) * sg, peak ? -2.2 : -2.18], [.2 * sg, mix(-2.2, y1, .6)], [.03 * sg, y1], [.0 * sg, y1 + .1], [.15 * sg, mix(-1.7, y1, .5)]];
    const white = { a: lin(c.under || '#ddd'), wrap: .2, rim: .5 }, main = coat({ trench: .1, tweed: .09, dinner: .075, suit: .07, coat: .1 }[c.wear] || .1, -1.52);
    const shirt = (t, m) => { put((x, y, z) => smax(B(x, y, z) - t, min(y + 1.42 - .08 * ss(.1, -.5, z), .13 - k.neck(x, y, z)), .02), m || white); };
    const points = (t, w, lo, m) => { for (const q of [-1, 1]) put((x, y, z) => B(x, y, z) - t, { ...(m || white) }, { poly: [[.015 * q, -1.6], [.2 * q, -1.5], [.36 * q, -1.42], [.4 * q, -1.52], [w * q, lo], [.1 * q, -1.72]], sharp: true, lapel: true }); };
    const turned = (t, m, w = .8, lo = -1.98) => { for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - t, m, { poly: [[.34 * q, -1.62], [.4 * q, -1.44], [.5 * q, -1.4], [.62 * q, -1.44], [w * q, -1.62], [(w + .02) * q, -1.78], [(w - .16) * q, lo], [.5 * q, -1.86]], sharp: true, lapel: true }); };
    if (c.wear === 'gown') {
      const d = (x, y, z) => B(x, y, z) - .025 - .012 * sin(7 * x + 5 * y) * sin(4 * y - 3 * x);
      put(d, { a: col, spec: .035, gloss: 30, rim: 1.6, wrap: .05 }, { poly: [[-1.0 * s, -1.4], [-.82 * s, -1.75], [-.66 * s, -2.08], [-.34, -2.36], [0, -2.5], [.34, -2.36], [.66 * s, -2.08], [.82 * s, -1.75], [1.0 * s, -1.4], [2.6, -1.6], [2.6, -4], [-2.6, -4], [-2.6, -1.6]], sharp: true, neck: [[-.95 * s, -1.6], [-.82 * s, -1.78], [-.66 * s, -2.08], [-.34, -2.36], [0, -2.5], [.34, -2.36], [.66 * s, -2.08], [.82 * s, -1.78], [.95 * s, -1.6]] });
      return L;
    }
    const over = () => put(main, wool), tie = w => put((x, y, z) => B(x, y, z) - .15 - .035 * exp(-((x / .09) ** 2)), { a: lin(c.tie), spec: .05, gloss: 14, wrap: .1 }, { poly: [[-.115, -1.6], [.115, -1.6], [.07, -1.78], [w, -2.8], [-w, -2.8], [-.07, -1.78]], sharp: true, tie: true });
    if (c.wear === 'trench') {
      shirt(.05); over();
      put((x, y, z) => B(x, y, z) - .125, white, { poly: V(.34, -1.54, -2.72), inset: true }); tie(.14); points(.17, .34, -1.88);
      const m = { ...wool, a: mul(col, 1.12) };
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .04 - .03 * ss(.2, .7, abs(x)), m, { poly: lapel(q, .56, -2.78), sharp: true, lapel: true });
      turned(.1, m, .92, -2.08);
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .05, m, { poly: [[1.02 * q, -1.78], [1.06 * q, -2.0], [1.62 * q, -2.24], [1.66 * q, -2.02]], sharp: true, lapel: true });
    } else if (c.wear === 'tweed') {
      const tw = p => mul(col, .72 + .32 * (((floor(p[0] * 20 + abs(((p[1] * 7) % 1 + 1) % 1 - .5) * 3) % 2) + 2) % 2 ? 1 : 0) + .16 * sin(p[0] * 71 + p[1] * 83) * sin(p[1] * 67)), w = { ...wool, a: tw };
      shirt(.05); put(main, w);
      put((x, y, z) => B(x, y, z) - .115, white, { poly: V(.36, -1.54, -2.5), inset: true }); tie(.15);
      put((x, y, z) => B(x, y, z) - .16, { ...wool, a: lin('#54472f') }, { poly: [[-.62, -2.1], [-.34, -2.12], [0, -2.62], [.34, -2.12], [.62, -2.1], [.62, -3.2], [-.62, -3.2]], sharp: true }); points(.17, .36, -1.9);
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .05, w, { poly: lapel(q, .46, -2.95), sharp: true, lapel: true });
      turned(.09, w, .76, -1.9);
    } else if (c.wear === 'dinner') {
      const silk = { a: col, spec: .025, gloss: 26, sheen: .1, rim: 1.5, wrap: .05 }, satin = { a: lin('#0c0c13'), spec: .07, gloss: 16, rim: 1.9 };
      shirt(.06); put(main, silk);
      put((x, y, z) => B(x, y, z) - .11, white, { poly: V(.42, -1.54, -2.95), inset: true, studs: true });
      for (const q of [-1, 1]) put((x, y, z) => B(x, y, z) - .1, white, { poly: [[.03 * q, -1.45], [.2 * q, -1.6], [.05 * q, -1.7]], sharp: true, lapel: true });
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .04, satin, { poly: lapel(q, .44, -2.98, true), sharp: true, lapel: true });
      turned(.07, satin, .66, -1.82);
      put(solid([[cap(.06, -1.66, .3, .25, -1.65, .24, .035, .095), .03], [ell(0, -1.66, .32, .055, .06, .055), .02]]), { a: lin('#0d0c12'), spec: .1, gloss: 14, rim: 1.5 }, { small: true });
    } else if (c.wear === 'suit') {
      const m = { ...wool, a: p => mul(col, .88 + .16 * sin(p[0] * 97 + p[1] * 31) * sin(p[1] * 89)) };
      shirt(.045); put(main, m);
      put((x, y, z) => B(x, y, z) - .1, white, { poly: V(.32, -1.54, -2.5), inset: true }); points(.12, .3, -1.84);
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .035, m, { poly: lapel(q, .4, -2.55), sharp: true, lapel: true });
      turned(.07, m, .68, -1.84);
      put(solid([[ell(.12, -1.66, .24, .12, .07, .055), .02], [ell(0, -1.66, .28, .045, .05, .05), .02], [cap(.03, -1.69, .28, .1, -2.05, .42, .03, .05), .02]]), { a: lin('#1d2026'), spec: .08, gloss: 14, rim: 1.4 }, { small: true });
    } else if (c.wear === 'coat') {
      over();
      for (const q of [-1, 1]) put((x, y, z) => main(x, y, z) - .06, { ...wool, a: mul(col, .55), sheen: 1.1 }, { poly: [[.4 * q, -1.6], [.7 * q, -1.55], [.88 * q, -1.75], [.7 * q, -2.35], [.1 * q, -3.0], [0, -2.95], [.1 * q, -2.3]], sharp: true, lapel: true });
      const sc = (y0, R, r, ph) => (x, y, z) => { const Z = z + .24, a = Math.atan2(x, Z), q = hypot(x, Z) - R; return (hypot(q, (y - y0 + .2 * ss(-.5, .8, Z)) * .8) - r - .02 * sin(a * 2 + (y - y0) * 30 + ph)) * .7; };
      put((x, y, z) => smin(sc(-1.42, .5, .13, 0)(x, y, z), min(sc(-1.62, .66, .15, 2)(x, y, z), cap(.02, -1.9, .42, .2, -2.75, .66, .13, .2)(x, y, z) + .02 * sin(x * 34)), .05), { a: lin(c.under), wrap: .2, sheen: .2, rim: .7 }, { small: true });
    } else {
      const cape = (x, y, z) => smax(smin(B(x, y, z) - .11, cap(0, -2.0, -.3, 1.25 * s, -2.75, -.3, .5, .62)(abs(x), y, z), .4) - .025 * sin(8 * Math.atan2(x, z + .3) + 1) * ss(-1.9, -2.6, y), min(y + 1.52, .1 - k.neck(x, y, z)), .05);
      shirt(.045); put(cape, wool);
      put((x, y, z) => cape(x, y, z) - .012, { a: lin('#200d0e'), rim: 0 }, { poly: [[-.03, -1.6], [.03, -1.6], [.09, -3], [-.03, -3]], sharp: true }); points(.14, .3, -1.84);
      const m = { ...wool, a: mul(col, 1.1) }; for (const q of [-1, 1]) put((x, y, z) => cape(x, y, z) - .05, m, { poly: [[.05 * q, -1.78], [.34 * q, -1.5], [.5 * q, -1.4], [.66 * q, -1.44], [.84 * q, -1.66], [.62 * q, -2.12], [.4 * q, -1.98]], sharp: true, lapel: true });
    }
    return L;
  }

  const cache = {};
  function sculpt(id, ex, yaw, pitch, roll, scale, ox, oy, step, fine, keyDir) {
    const c = cast[id], tol = fine ? 3.2 : 9, k = skull(c), by = fine ? -.22 * Math.sign(yaw) : 0, cam = camera(yaw, pitch, scale, ox, oy, roll), l = lights(cam, { pool: fine, key: keyDir || (c.lantern ? [.8, .04, .56] : LIGHT.key) });
    k.body0 = k.trunk; if (fine) { const b = turn(k.body, by), h = k.head; k.skin = (x, y, z) => y > -1.1 ? h(x, y, z) : smin(h(x, y, z), b(x, y, z), .22); } else { const h = k.head; k.skin = (x, y, z) => max(h(x, y, z), -1.72 - y); }
    const hair = hairOf(c), hat = hatOf(c, fine), clothes = fine ? wardrobe(c, k, by) : [], u = scale / 100, scene = [k.skin, hair]; if (hat) scene.push(hat.d); for (const q of clothes) if (!q.poly) scene.push(q.d);
    const hairD = hat ? (x, y, z) => max(hair(x, y, z), -(hat.d(x, y, z) - .03), c.hat === 'fedora' || c.hat === 'cap' ? y - .85 : c.hat === 'cloche' ? y - .38 - .1 * z : y - 1) : hair;
    const top = oy - scale * (hat ? 2.15 : 1.75), hb = [ox - 1.75 * scale, top, ox + 1.75 * scale, oy + scale * (fine ? 1.45 : 1.75)], full = [-6, top, 406, 486];
    const hm = { a: mixc(lin(c.hair), lin('#8f8780'), (c.grey || 0) * .25), spec: .05, gloss: 12, rim: 1.3, wrap: .1, sheen: .06 };
    let a = '', b = '';
        const hide0 = k.skin, HR = render({ tol, d: hairD, m: hm, hide: hide0, aoMin: c.cut === 'bob' ? .55 : .3 }, scene, cam, l, hb, step), HT = hat ? render({ tol, d: hat.d, m: hat.m, hide: hide0 }, scene, cam, l, hb, fine ? 2.6 : 1.2) : null;
    const wear = clothes.map(q => q.poly ? null : render({ d: q.d, m: q.m, frontOnly: q.small, aoMin: q.small ? .5 : 0, hide: q === clothes[0] || q.small ? k.head : either(k.head, clothes[0].d) }, scene, cam, l, full, q.small ? step * .8 : step + .5));
    a += HR.svg + (HT ? HT.svg : '') + wear.map((r, i) => r && !clothes[i].small ? r.svg : '').join('');
    const skinR = render({ tol, d: k.skin, m: { a: skinTone(c), wrap: fine ? .28 : .5, spec: c.male ? .075 : .06, gloss: 16, sss: !fine ? .12 : c.skin === '#6f4229' ? .45 : .75, rim: .9 }, blur: true, aoMin: fine ? .42 : .72, shMin: fine ? .08 : .4, soft: 2.1 }, fine ? scene : hat ? [hat.d] : [() => 9], cam, l, fine ? [ox - 175, oy - 125, ox + 175, 486] : hb, step);
    a += skinR.svg;
    // clothes
    const px = (q, x, y) => { let z = 1.6; for (let i = 0; i < 30; i++) { const e = q.raw(x, y, z); if (e < .004) break; z -= e * .85; if (z < -1.5) break; } const s = sin(by), t = cos(by); return cam.pr([x * t + z * s, y, z * t - x * s]); };
    for (const q of clothes) {
      let clip = null, P = null;
      if (q.poly) { P = q.poly.map(p => px(q, ...p)); clip = q.sharp ? poly(P) : curve(P, true); if (q.lapel || q.tie) b += soft(poly(P.map(p => [p[0] - 2, p[1] + 3])), '#050304', .5, 11); }
      const r = wear[clothes.indexOf(q)] || render({ d: q.d, m: q.m, clip, hide: k.head, frontOnly: true, box: P ? [max(-6, min(...P.map(p => p[0])) - 6), max(top, min(...P.map(p => p[1])) - 6), min(406, max(...P.map(p => p[0])) + 6), min(486, max(...P.map(p => p[1])) + 6)] : null }, scene, cam, l, full, P ? step : step + 1);
      b += q.poly || q.small ? r.front : r.over + r.dabs(rng(9), 700, 8, .3, 1.4);
      if (q.inset) { const e = curve(P.slice(0, 5)); b += line(e, '#0a0506', 9, .22) + line(e, '#0a0506', 4, .3); }
      if (q.lapel) b += line(clip, '#050304', 1, .3) + line(curve(P.slice(1, 6).map(p => [p[0] - 1, p[1] - 1])), hex(mul(r.at(P[2][0], P[2][1]), 1.8)), 1, .32);
      if (q.neck) { const N = q.neck.map(p => px(q, ...p)); b += soft(curve(N.map(p => [p[0], p[1] - 3])), '#2a0f08', .4, 7, true) + line(curve(N), '#5a3b12', 4.2) + line(curve(N.map(p => [p[0], p[1] - .7])), '#d8ab4c', 2.2, .95) + line(curve(N.map(p => [p[0] + .4, p[1] - 1.4])), '#ffe9ae', .8, .8, 'stroke-dasharray="7 9"'); }
      if (q.studs) for (const y of [-2.08, -2.36, -2.64]) { const p = px(q, 0, y); b += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="2.6" fill="#15131a"/><circle cx="${f1(p[0] + .8)}" cy="${f1(p[1] - .8)}" r=".8" fill="#fff"/>`; }
    }
    const main = clothes[0], stud = (x, y, r, a1, a2) => { const p = px(main, x, y), i = nid(); return soft(`M${f1(p[0] - 1)} ${f1(p[1] + 1)}h2`, '#000', .5, r * 3, true) + `<radialGradient id="${i}" cx=".65" cy=".3" r=".8"><stop stop-color="${a1}"/><stop offset="1" stop-color="${a2}"/></radialGradient><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="url(#${i})"/>`; };
    if (fine && c.wear === 'suit') for (const y of [-2.62]) b += stud(.0, y, 6.5, '#f7fbff', '#4c5560');
    if (fine && c.wear === 'trench') for (const x of [-.5, .5]) b += stud(x, -2.72, 6, '#8a5a33', '#1e1009');
    if (fine && c.wear === 'cape') b += stud(-.13, -2.0, 7, '#ffe19a', '#6a4312') + stud(.13, -2.0, 7, '#ffe19a', '#6a4312') + line(curve([[-.13, -2.0], [0, -2.06], [.13, -2.0]].map(p => px(main, ...p))), '#c08f3a', 2.2);
    if (c.pearls && fine) {
      const g = nid(), n = 27; b += `<radialGradient id="${g}" cx=".66" cy=".32" r=".8"><stop stop-color="#fffaf0"/><stop offset=".35" stop-color="#e2cdb4"/><stop offset=".8" stop-color="#7d6a62"/><stop offset="1" stop-color="#5f6b86"/></radialGradient>`; let beads = '', und = [];
      for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1, x = .46 * sin(t * 1.5), y = -1.5 - .5 * cos(t * 1.5) ** 1.1; const p = px({ raw: turn(k.skin, -by) }, x, y); if (!isFinite(p[1])) continue; und.push(p); beads += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(4.1 + .9 * cos(t * 1.5))}" fill="url(#${g})"/>`; }
      b += soft(curve(und.map(p => [p[0] - 2, p[1] + 5])), '#3a150c', .5, 8, true) + beads;
    }
    // beard, hair, hat
    if (c.beard > .9) {
      const h = k.head, bd = (x, y, z) => { const ax = abs(x), top2 = mix(-.585, -.25, ss(.24, .72, ax)) + .1 * ss(.26, .06, ax), e = min(top2 - y, (hypot(x / .27, (y + .715) / .115) - 1) * .16, z + .12); return h(x, y, z) + .02 - (.095 + .012 * sin(26 * x) * sin(23 * y)) * ss(0, .16, e); };
      const r = render({ tol, d: bd, m: { a: p => mixc(lin('#1b1513'), lin('#8d857d'), .08 + .2 * exp(-((p[0] / .16) ** 2)) * ss(-.8, -1, p[1])), wrap: .15, rim: 1.4, sheen: .3 }, hide: k.skin, frontOnly: true, aoMin: .3 }, [k.skin], cam, l, [ox - 1.0 * scale, oy + .2 * scale, ox + 1.0 * scale, oy + 1.4 * scale], step); let q = ['', '', ''];
      k.beardSvg = r.front;
      if (fine) { const R = rng(99), sd = (x, y) => { let z = 1.3; for (let i = 0; i < 24; i++) { const e = h(x, y, z) - .055; if (e < .004) break; z -= e * .85; if (z < -.3) break; } return [x, y, z]; };
        for (let i = 0; i < 1900; i++) { const x = (R() - .5) * 1.24, y = -.36 - R() * .85, ax = abs(x); if (y > mix(-.6, -.32, ss(.22, .66, ax)) + (ax < .28 ? .05 : 0) || hypot(x / .27, (y + .71) / .13) < 1) continue; const p = sd(x, y); if (p[2] < -.2) continue; const a0 = cam.pr(p); if (cam.depth(p) < .12) continue; const an = R() * 6; q[R() < .62 ? 0 : R() < .6 ? 1 : 2] += `M${pt(a0)}q${f1(cos(an) * .9)} ${f1(sin(an) * .9)} ${f1(x * 3)} ${f1(2 + R() * 1.6)}`; }
        k.beardSvg += line(q[0], '#0b0707', .7, .55) + line(q[1], '#5a453a', .6, .5) + line(q[2], '#a89a8a', .55, .5); }
    }
    let h = (c.cut === 'plait' ? plait(cam, l, c, px, main, fine, by) : '') + HR.over;
    if (fine) h += strands(c, either(hairD, (x, y, z) => k.skin(x, y, z) - .004), [k.skin, ...(hat ? [hat.d] : [])], cam, l, c.cut === 'crop' ? 16 : 85, .8, hairD);
    if (fine && c.hat === 'cloche') h += '@';
    if (hat) { h += HT.over + (fine ? HT.dabs(rng(8), 450, 6, .3, .3) : ''); if (hat.band) h += render({ tol, d: hat.band, m: hat.bm, hide: either(k.head, (x, y, z) => hat.d(x, y, z) + .004), frontOnly: true }, scene, cam, l, hb, step).front; }
    if (h.includes('@')) { // a felt flower on the band of the cloche
      const o = cam.pr([.6, .42, .74]), mt = lin(c.cloth); let q = soft(`M${pt([o[0] - 2, o[1] + 3])}h.1`, '#050203', .5, 40, true);
      for (const [n, r, sz, k] of [[7, 11, 8.5, 1.1], [6, 6.5, 6.8, 1.9], [4, 2.6, 4.6, 2.9]]) for (let i = 0; i < n; i++) { const t = i / n * 2 * PI + r, x = o[0] + cos(t) * r * .85, y = o[1] + sin(t) * r, g = max(.35, .8 + .5 * cos(t) - .3 * sin(t)); q += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${sz}" ry="${f1(sz * .72)}" transform="rotate(${round(t * 57.3 + 90)} ${f1(x)} ${f1(y)})" fill="${hex(mul(mt, k * g))}" stroke="#04100f" stroke-width=".7" stroke-opacity=".6"/>`; }
      h = h.replace('@', '') + q + `<circle cx="${f1(o[0])}" cy="${f1(o[1])}" r="2.600" fill="#d8b468"/>`;
    }
    return { a, b, h, k, cam, l, skinR, u };
  }
  function plait(cam, l, c, px, main, fine, by) {
    if (!fine) return '';
    const P = [[.66, -.3], [.78, -.75], [.8, -1.2], [.68, -1.65], [.56, -2.1], [.52, -2.6], [.5, -3]], g = nid(), n = 13; let o = '';
    const Z = [-.3, -.2, .02, .36, .58, .66, .66], q = t => { const a = t * (P.length - 1), i = min(P.length - 2, floor(a)), u = a - i, s = sin(by), e = cos(by), x = mix(P[i][0], P[i + 1][0], u), y = mix(P[i][1], P[i + 1][1], u), z = mix(Z[i], Z[i + 1], u); return cam.pr([x * e + z * s, y, z * e - x * s]); };
    o += soft(curve([.1, .3, .5, .7, 1].map(q).map(p => [p[0] - 5, p[1] + 4])), '#050203', .55, 26, true) + `<linearGradient id="${g}" x1="0" x2="1" y1=".3" y2=".1"><stop stop-color="#2b2f45"/><stop offset=".22" stop-color="#0e090a"/><stop offset=".62" stop-color="#2a1a14"/><stop offset=".85" stop-color="#5e3c29"/><stop offset="1" stop-color="#2a1510"/></linearGradient>`;
    const R = rng(4);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = q((i + (s > 0 ? .5 : 0)) / n), b = q((i + 1.5 + (s > 0 ? .5 : 0)) / n), w = 11.5 - i * .15, L = [[a[0] + s * w, a[1] - 4], [a[0] + s * w * 1.12, a[1] + 9], [b[0] + s * 1, b[1] + 5], [b[0] - s * 5, b[1] - 4], [a[0] - s * 1, a[1] + 3]]; let t = '';
      o += fill(curve(L, true), `url(#${g})`, 1, 'stroke="#050303" stroke-width=".6" stroke-opacity=".7"');
      for (let j = 0; j < 7; j++) { const e = j / 7 + R() * .1; t += `M${pt([mix(L[0][0], L[4][0], e), mix(L[0][1], L[4][1], e) + 2])}Q${pt([mix(L[1][0], a[0], e), mix(L[1][1], a[1] + 9, e)])} ${pt([mix(L[2][0], L[3][0], e), mix(L[2][1], L[3][1], e)])}`; }
      o += line(t, s > 0 ? '#8a5c40' : '#4f4448', .55, .45);
    }
    return o;
  }

  function portrait(id, opt = {}) {
    const c = cast[id], e = MOOD[opt.expr] ? opt.expr : 'calm', M = mood(id, e), key = id + e, sg = Math.sign(c.yaw);
    const s = cache[key] || (cache[key] = sculpt(id, e, c.yaw + M.yaw * sg, .02 + M.pitch, M.roll * sg, 100, 200 - 16 * sg, c.hat ? 212 : 196, 3.5, true));
    const f = face(id, c, s.k, s.cam, s.skinR, s.l, M, opt.blink || 0, opt.talk || 0, true);
    return s.a + (s.dab || (s.dab = s.skinR.dabs(rng(5), 1500, 4.6, .3, 1.2))) + `<g clip-path="url(#${s.skinR.clip})">${f}</g>` + (s.k.beardSvg || '') + s.b + s.h + (c.glasses ? specs(s, 1) : '');
  }
  function specs(s, w) { // round wire spectacles, resting on the nose
    const { cam } = s, u = s.u, Z = .86; let o = '', i = nid();
    const ring = sg => { const P = []; for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * PI, x = sg * .325 + cos(a) * .215; P.push(cam.pr([x, -.03 + sin(a) * .2, Z - .12 * abs(x) * abs(x) * 1.6])); } return P; };
    o += `<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="#9fc0ea" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity=".02"/><stop offset=".8" stop-color="#ffcf8e" stop-opacity=".16"/></linearGradient>`;
    const br = curve([[-.115, 0, .85], [-.05, .035, .92], [.05, .035, .92], [.115, 0, .85]].map(cam.pr));
    for (const sg of [-1, 1]) { const P = ring(sg), d = curve(P, true); o += soft(curve(P.map(p => [p[0] - 1.5 * u, p[1] + 3 * u]), true), '#1a0805', .3, 2.5 * u, true) + fill(d, `url(#${i})`) + line(d, '#3d2b16', 2.6 * u * w) + line(d, '#c9a45c', 1.3 * u * w) + line(curve(P.slice(12, 18)), '#fff0c0', .8 * u, .8); }
    const sd = cam.F[0] > 0 ? 1 : -1; o += line(br, '#3d2b16', 2.8 * u) + line(br, '#dbb668', 1.4 * u) + line(curve([[sd * .54, .02, .78], [sd * .68, .03, .5]].map(cam.pr)), '#7d6232', 1.6 * u);
    return o;
  }
  // ---------------------------------------------------------------- bodies: lofted tubes on a walking skeleton. Units: 1 = one unit of the viewBox
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => hypot(a[0], a[1], a[2]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function spline(T, y) { // rows of numbers keyed by their first entry, blended smoothly
    const n = T.length; if (y <= T[0][0]) return T[0]; if (y >= T[n - 1][0]) return T[n - 1]; let i = 1; while (y > T[i][0]) i++;
    const a = T[max(0, i - 2)], b = T[i - 1], c = T[i], d = T[min(n - 1, i + 1)], h = c[0] - b[0], t = (y - b[0]) / h, t2 = t * t, t3 = t2 * t;
    return b.map((v, k) => { const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * h, m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * h; return v * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[k] * (3 * t2 - 2 * t3) + m1 * (t3 - t2); });
  }
  function ik(S, H, a, b, pole) { // bend a limb so that it reaches H, with the joint towards pole
    const d = sub(H, S), L = min(len(d), a + b - .05), u = norm(d), x = (a * a - b * b + L * L) / (2 * L), h = sqrt(max(0, a * a - x * x)), k = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2], p = norm(add(pole, u, -k));
    return [add(add(S, u, x), p, h), add(S, u, L)];
  }
  // rings: [{c, a, b}] with a and b the half axes; o: {m, n, disp(th, v), ao(th, v), stage}
  function tube(rings, o, st) {
    const n = o.n || 24, m = rings.length, { cam, l, lamp } = st, P = [], C = [], N = [], disp = o.disp || (() => 0), sq = o.square || 0;
    for (let i = 0; i <= n; i++) { const th = i / n * 2 * PI - PI, s = sin(th), c = cos(th), S = Math.sign(s) * abs(s) ** (1 - sq), K = Math.sign(c) * abs(c) ** (1 - sq); P.push(rings.map((r, j) => { const e = 1 + disp(th, j / (m - 1)); return add(add(r.c, r.a, S * e), r.b, K * e); })); }
    const flip = (() => { const r = rings[0], q = rings[m - 1], x = cross(r.a, r.b), y = sub(q.c, r.c); return x[0] * y[0] + x[1] * y[1] + x[2] * y[2] > 0 ? -1 : 1; })();
    for (let i = 0; i <= n; i++) { C.push([]); N.push([]); for (let j = 0; j < m; j++) { const a = sub(P[(i + 1) % n === 0 ? n : (i + 1) % n][j], P[i === 0 ? n - 1 : i - 1][j]), b = j === 0 && o.t0 ? o.t0 : j === m - 1 && o.t1 ? o.t1 : sub(P[i][min(m - 1, j + 1)], P[i][max(0, j - 1)]), k = norm(cross(a, b)); let q = [k[0] * flip, k[1] * flip, k[2] * flip]; if (o.nm && o.nm[j]) q = norm(mixc(q, o.nv, o.nm[j])); N[i].push(q); } }
    const lit = (p, q, th, v, mt) => { const ao = o.ao ? o.ao(th, v) : 1; const c = shade(mt || o.m, p, q, l, (o.sh ? o.sh(th, v) : 1), ao); if (lamp) { const d = sub(lamp, p), L = len(d), g = max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L + .15), k = 1.9 * g / (1 + (L / 24) ** 2) * (.4 + .6 * ao), a = (mt || o.m).a; const A = typeof a === 'function' ? a(p) : a; c[0] += A[0] * k * 2.6; c[1] += A[1] * k * 1.55; c[2] += A[2] * k * .7; } return c; };
    let defs = '', body = '', near = -1e9; const order = [];
    for (let i = 0; i < n; i++) { let f = -1, d = 0; for (let j = 0; j < m; j++) for (const k of [i, i + 1]) { f = max(f, cam.depth(N[k][j])); d += cam.depth(P[k][j]); } if (f > -.03) order.push([d, i]); }
    order.sort((a, b) => a[0] - b[0]);
    for (const [, i] of order) {
      const A = P[i].map(cam.pr), B = P[i + 1].map(cam.pr), th = (i + .5) / n * 2 * PI - PI, mid = A.map((p, j) => [(p[0] + B[j][0]) / 2, (p[1] + B[j][1]) / 2]), g = nid(), a = mid[0], b = mid[m - 1], ax = [b[0] - a[0], b[1] - a[1]], L2 = ax[0] ** 2 + ax[1] ** 2 || 1;
      const raw = mid.map((p, j) => [cl(((p[0] - a[0]) * ax[0] + (p[1] - a[1]) * ax[1]) / L2) * 1000, lit(P[i][j], norm(add(N[i][j], N[i + 1][j])), th, j / (m - 1))]).sort((p, q) => p[0] - q[0]), stops = simplify(raw, 5);
      defs += `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}">${stops.map(s => `<stop offset="${round(s[0]) / 1000}" stop-color="${hex(s[1])}"/>`).join('')}</linearGradient>`;
      body += `<path d="M${A.map(pt).join('L')}L${[...B].reverse().map(pt).join('L')}Z" fill="url(#${g})" stroke="url(#${g})"/>`;
    }
    // outline, for clipping shadows and details to the garment
    const L = [], R = []; for (let j = 0; j < m; j++) { let a = null, b = null; for (let i = 0; i <= n; i++) { const p = cam.pr(P[i][j]); if (!a || p[0] < a[0]) a = p; if (!b || p[0] > b[0]) b = p; } L.push(a); R.unshift(b); }
    const at = (th, v) => { const x = cl((th + PI) / (2 * PI)) * n, i = min(n - 1, floor(x)), u = x - i, y = cl(v) * (m - 1), j = min(m - 2, floor(y)), w = y - j, g = (A, k) => mix(mix(A[i][j][k], A[i + 1][j][k], u), mix(A[i][j + 1][k], A[i + 1][j + 1][k], u), w), p = [0, 1, 2].map(k => g(P, k)), q = norm([0, 1, 2].map(k => g(N, k))); return { p, q, s: cam.pr(p), face: cam.depth(q), lit: mt => lit(p, q, th, v, mt) }; };
    const mc = lit(P[n >> 1][m >> 1], N[n >> 1][m >> 1], 0, .5); if (n > 34) body = fill(poly([...L.slice(1, -1), ...R.slice(1, -1)]), hex(mul(mc, .6))) + body; // stops the room showing through hairline seams
    let z = 0; for (const r of rings) z += cam.depth(r.c); 
    return { svg: `<defs>${defs}</defs><g stroke-width=".5" stroke-linejoin="round">${body}</g>`, at, outline: poly([...L, ...R]), z: z / m };
  }
  // an arm or a leg: two tubes that share the ring at the joint, so nothing gaps when it bends
  function limb2(A, J, B, r, o, st) { // r: radii at the root, mid, joint, mid, end
    const d1 = norm(sub(J, A)), d2 = norm(sub(B, J)), dj = norm(add(d1, d2)), sideOf = d => norm(cross(d, [0, 0, 1].map((v, i) => v * .96 + (i === 1 ? .28 : 0)))), s0 = sideOf(d1), fr = (c, d, q) => { const a = norm(add(s0, d, -(s0[0] * d[0] + s0[1] * d[1] + s0[2] * d[2]))), b = cross(a, d); return { c, a: mul(a, q), b: mul(b, q) }; };
    const L = (P, Q, t) => add(P, sub(Q, P), t), up = tube([...(o.dome ? [[-.86, .16], [-.72, .6], [-.4, .9]].map(([t, q]) => fr(add(A, d1, t * r[0]), d1, r[0] * q)) : []), fr(A, d1, r[0]), fr(L(A, J, .3), d1, mix(r[0], r[1], .7)), fr(L(A, J, .62), d1, r[1]), fr(L(A, J, .86), norm(add(d1, dj, .5)), mix(r[1], r[2], .7)), fr(J, dj, r[2])], { ...o, nm: o.dome ? [1, .85, .72, .5, .25, 0] : null, t1: dj, ao: o.ao1 || o.ao }, st);
    const lo = tube([fr(J, dj, r[2]), fr(L(J, B, .14), norm(add(d2, dj, .5)), mix(r[2], r[3], .3)), fr(L(J, B, .4), d2, r[3]), fr(L(J, B, .7), d2, mix(r[3], r[4], .5)), fr(B, d2, r[4])], { ...o, m: o.m2 || o.m, t0: dj, disp: o.disp2 || o.disp, ao: o.ao2 || o.ao }, st);
    return { up, lo };
  }
  // a patch of another cloth lying on a tube, given as [angle, height 0..1] points
  function patch(T, pts, m, edge = 0) {
    const Q = pts.map(p => T.at(p[0], p[1])); if (Q.reduce((s, q) => s + (q.face > 0 ? 1 : 0), 0) < Q.length * .6) return '';
    const P = Q.map(q => q.s), ys = P.map(p => p[1]), a = P[ys.indexOf(min(...ys))], b = P[ys.indexOf(max(...ys))], g = nid(), ca = Q[ys.indexOf(min(...ys))].lit(m), cb = Q[ys.indexOf(max(...ys))].lit(m);
    return `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"><stop stop-color="${hex(ca)}"/><stop offset="1" stop-color="${hex(cb)}"/></linearGradient><path d="${poly(P)}" fill="url(#${g})"${edge ? ` stroke="#0a0505" stroke-opacity=".45" stroke-width="${edge}"` : ''}/>`;
  }
  const trace = (T, pts, c, w, o = 1) => { let d = '', up = true; for (const p of pts) { const q = T.at(p[0], p[1]); if (q.face < .02) { up = true; continue; } d += (up ? 'M' : 'L') + pt(q.s); up = false; } return d ? line(d, c, w, o) : ''; };
  const dot = (T, th, v, r, c, hi) => { const q = T.at(th, v); return q.face < .15 ? '' : `<circle cx="${f1(q.s[0] - .2)}" cy="${f1(q.s[1] + .3)}" r="${r * 1.25}" fill="#000" opacity=".4"/><circle cx="${f1(q.s[0])}" cy="${f1(q.s[1])}" r="${r}" fill="${c}"/>` + (hi ? `<circle cx="${f1(q.s[0] + r * .3)}" cy="${f1(q.s[1] - r * .3)}" r="${f2(r * .45)}" fill="${hi}"/>` : ''); };

  const BUILD = { // [height, half width, half depth, forward]
    m: [[80, 15.2, 10.6, -.6], [88, 15.6, 11, -.8], [96, 14.6, 10.2, -.2], [105, 13.7, 9.4, .4], [114, 15.6, 10.6, .6], [122, 17.6, 11.4, .4], [129, 18.6, 10.6, -.4], [134, 17.6, 9, -1.2], [138, 12.6, 7.6, -1.6], [141, 7.6, 6.4, -1.4]],
    f: [[80, 15.8, 11, -.8], [88, 15.6, 11.2, -1], [96, 12.8, 9.2, -.2], [104, 10.6, 7.8, .4], [112, 12.2, 9.4, 1], [120, 14, 11, 1.4], [127, 14.8, 9.6, 0], [133, 14.2, 7.8, -1.2], [137.5, 9.6, 6.6, -1.6], [141, 6.2, 5.6, -1.4]]
  };
  const STRIDE = { gown: 24, suit: 32, coat: 38, cape: 42, trench: 45, tweed: 46, dinner: 45 }; // how far a planted foot travels under the body
  const YAW = { front: .24, back: PI - .2, right: 1.16, left: -1.16 };

  const headCache = {};
  function headFor(id, view, c) {
    const k = id + view; if (headCache[k]) return headCache[k];
    const turnIn = { vera: .1, felix: -.12, iris: .04 }[id] || .06, y = YAW[view] + (view === 'front' ? turnIn : view === 'right' ? -.12 : view === 'left' ? .12 : 0), nod = { vera: .13, iris: .1 }[id] || 0;
    return headCache[k] = sculpt(id, 'calm', y, .2 + (view === 'back' ? -nod : nod), { vera: .05, felix: -.06 }[id] * (view === 'back' ? -1 : 1) || 0, 11.7, 0, 0, 1.5, false, keyFor(c, view));
  }
  function keyFor(c, view) { return c.lantern ? { front: [.72, .02, .7], right: [.8, .02, .55], left: [-.45, .0, .85], back: [-.78, .05, .1] }[view] : [.74, .34, .56]; }

  function svg(id, opt = {}) {
    const c = cast[id], view = YAW[opt.view] == null ? 'front' : opt.view, W = cl(opt.walk || 0), ph = opt.phase || 0, idle = opt.idle || 0, I = 1 - W, yaw = YAW[view];
    const cam = camera(yaw, .24, 1, 0, 0), l = lights(cam, { ground: true, key: keyFor(c, view), keyC: c.lantern ? [1.25, .98, .74] : [1.75, 1.3, .9], fill: [.3, .24, .23], moonC: [.5, .78, 1.35] }), st = { cam, l, lamp: null };
    const male = !!c.male, wear = c.wear, col = lin(c.cloth), br = sin(idle), woman = !male, back = view === 'back';
    const wool = { a: col, wrap: .2, sheen: .6, rim: 1.2 }, silk = { a: mul(col, 1.25), spec: .06, gloss: 16, rim: 1.9, wrap: .1 }, skin = { a: lin(c.skin), wrap: .25, sss: .5, rim: .8, spec: .04, gloss: 14 }, legM = { a: lin(c.legs), wrap: .15, rim: 1, sheen: .3, spec: .02, gloss: 12 }, leather = { a: lin('#1c1310'), spec: .12, gloss: 18, rim: 1.4 }, white = { a: lin(c.under || '#ddd'), wrap: .2, rim: .5 };
    // ---- skeleton
    const reach = STRIDE[wear] * W, u0 = ph / (2 * PI), hipW = male ? 7.6 : 7, feet = [];
    const sway = { vera: 1.6, felix: 3.6, iris: .8, ash: 2.8, reed: 2.6, third: 1.4, fourth: 2.2 }[id], lean = id === 'felix' ? -1 : 1; // which leg carries the weight
    for (const s of [1, -1]) {
      const u = (((u0 + (s > 0 ? 0 : .5)) % 1) + 1) % 1; let z, y = 0, pitch = 0;
      if (u < .6) { const t = u / .6; z = mix(.5, -.5, t); pitch = t < .14 ? mix(.38, 0, t / .14) : t > .66 ? -.75 * ((t - .66) / .34) ** 1.4 : 0; y = t > .66 ? 5.6 * ((t - .66) / .34) ** 1.5 : 0; }
      else { const t = (u - .6) / .4, e = t * t * (3 - 2 * t); z = mix(-.5, .5, e); y = 5.6 * (1 - t) ** 2 + 7.5 * sin(PI * t) * (1 - t * .55); pitch = mix(-.75, .38, ss(.05, .95, t)); }
      const free = s !== lean, x = s * (mix(free ? 9.6 : 6, gownish(wear) ? 4.6 : 5.4, W) + (gownish(wear) ? -1 : 0)), sz = free ? 5.5 : -2.5;
      feet.push({ s, x, y: y * W, z: mix(sz, z * reach, W), pitch: pitch * W, toe: mix(free ? .42 : .2, .08, W) * s, u });
    }
    const dbl = cos(2 * ph), pel = { x: mix(lean * sway, 1.5 * sin(ph + .3), W), y: -W * (1.1 + 1.5 * dbl) - I * .7, z: W * 1, yaw: W * .13 * cos(ph) + I * -.05 * lean, roll: W * .05 * sin(ph) + I * .055 * lean * (sway / 3) };
    const chest = { x: mix(lean * sway * .1, .4 * sin(ph + .3), W), z: W * 2.2 + ({ vera: 1.2, iris: -.3, felix: -.6 }[id] || 0) * I, yaw: -W * .15 * cos(ph) + I * .06 * lean, roll: -W * .02 * sin(ph) - I * .035 * lean * (sway / 3), y: pel.y * .75 + br * .35 * I };
    const spine = y => { const t = ss(84, 128, y), hY = max(0, 86 - y), px = pel.x * (y < 84 ? 1 : 1), k = t; return { x: mix(px, chest.x, k), z: mix(pel.z, chest.z, k), yaw: mix(pel.yaw, chest.yaw, k), roll: mix(pel.roll, chest.roll, k), dy: mix(pel.y, chest.y, k), hY }; };
    const place = (x, y, z) => { const s = spine(y), a = cos(s.yaw), b = sin(s.yaw); return [s.x + x * a + z * b, y + s.dy + x * s.roll, s.z + z * a - x * b]; };
    const ringAt = (y, rx, rz, fz) => { const c0 = place(0, y, fz), A = sub(place(rx, y, fz), c0), B = sub(place(0, y, fz + rz), c0); return { c: c0, a: A, b: B }; };
    const parts = [], push = (z, s) => parts.push([z, s]);
    // ---- legs
    const legR = male ? [7.4, 6.4, 5.2, 5, 4.4] : [7, 5.6, 4.1, 4.5, 2.7], trouser = !/coat|suit|gown/.test(wear), knees = [];
    for (const f of feet) {
      const hip = place(f.s * hipW, 86, 0), ank = [f.x + (gownish(wear) ? 0 : 0), 6.2 + f.y + max(0, -f.pitch) * 2.4, f.z - 1 + f.pitch * -1], [kn, an] = ik(hip, ank, 40.2, 40.2, [f.s * .22, 0, 1]); f.kn = kn; f.an = an; knees.push(kn);
      const near = cam.depth([f.x, 0, f.z]) + (cam.depth([f.s, 0, 0]) > 0 ? .5 : 0), T = [cos(f.toe) * 1, 0, -sin(f.toe)], fw = [sin(f.toe) * cos(f.pitch), sin(f.pitch), cos(f.toe) * cos(f.pitch)], up = norm(cross(fw, T)).map(v => v), U = up[1] < 0 ? mul(up, -1) : up; let s = '';
      if (wear !== 'gown') {
        const Q = limb2(hip, kn, add(an, [0, trouser ? -2.8 : 0, 0]), [legR[0], legR[1], legR[2], legR[3], legR[4] * (trouser ? 1.04 : 1)], { n: 18, m: trouser ? legM : { ...legM, spec: .05 }, ao1: (th, v) => .4 + .6 * v, ao2: (th, v) => 1 - .2 * v, disp: trouser ? (th, v) => .02 * sin(th * 3 + v * 6) : null, disp2: trouser ? (th, v) => .02 * sin(th * 3 + 6 + v * 6) : null }, st); f.leg = Q.up.svg + Q.lo.svg;
      }
      // shoe: rings from heel to toe
      const h = woman ? 2.6 : 1, base = add([f.x, f.y + (f.pitch > 0 ? 0 : 0), f.z], [0, 0, 0]), piv = f.pitch < 0 ? 10 : -5, sp = (z, y) => { const z2 = z - piv; return [base[0] + sin(f.toe) * (piv + z2 * cos(f.pitch)) , f.y * (f.pitch < 0 ? .25 : 1) + z2 * sin(f.pitch) + y, base[2] + cos(f.toe) * (piv + z2 * cos(f.pitch))]; };
      const sw = male ? 1 : .82, prof = [[-5.4, 1.2, 2.2, h + 2.4], [-4, 3.1, 4, h + 3.6], [-.5, 3.3, 4.4, h + 4.2], [3.6, 3.6, 3, h * .6 + 2.8], [7.8, 3.9, 2.3, 2.2], [11.2, 3, 1.7, 1.7], [13, 1, .9, 1.2]];
      s += (woman ? fill(poly([sp(-5, h + 1.4), sp(-1.6, h + 1.4), sp(-2.4, 0), sp(-4.4, 0)].map(cam.pr)), '#0d0807') : '') + tube(prof.map(p => ({ c: sp(p[0] * (male ? 1 : .92), p[3]), a: mul(T, p[1] * sw), b: mul(U, p[2]) })), { n: 14, m: leather, ao: th => .55 + .45 * max(0, cos(th)) }, st).svg + (f.leg || '');
      push(near - 30, s); f.near = near;
    }
    // ---- torso and skirts
    const B = male ? BUILD.m : BUILD.f, wide = { third: 1.08, ash: 1.03, iris: .95 }[id] || 1, puff = { trench: 1.4, coat: 1.3, cape: .6, tweed: 1.1, dinner: .5, suit: .7, gown: .2 }[wear];
    const row = y => { const r = spline(B, y); return [r[1] * wide + puff + (y > 104 && y < 128 ? br * .22 * I : 0), r[2] + puff + (y > 110 && y < 130 ? br * .35 * I : 0), r[3]]; };
    const legAt = (f, y) => { const A = y > f.kn[1] ? place(f.s * hipW, 86, 0) : f.kn, Q = y > f.kn[1] ? f.kn : f.an, t = cl((A[1] - y) / (A[1] - Q[1] || 1)); return [mix(A[0], Q[0], t), mix(A[2], Q[2], t)]; };
    const lag = (y, top) => W * 2.4 * sin(2 * ph - 1.1) * ss(top, top - 60, y);
    const skirt = (y, rx, rz, pad) => { // cloth that the moving legs push out
      const q = feet.map(f => legAt(f, y)), zf = max(...q.map(p => p[1])) + pad, zb = min(...q.map(p => p[1])) - pad, xl = min(...q.map(p => p[0])) - pad, xr = max(...q.map(p => p[0])) + pad, s = spine(86);
      const z0 = min(s.z - rz, zb) - lag(y, 86), z1 = max(s.z + rz, zf) - lag(y, 86) * .5, x0 = min(s.x * .6 - rx, xl), x1 = max(s.x * .6 + rx, xr), a = cos(s.yaw * .6), b = sin(s.yaw * .6); return { c: [(x0 + x1) / 2, y + s.dy * .6, (z0 + z1) / 2], a: [(x1 - x0) / 2 * a, 0, -(x1 - x0) / 2 * b], b: [(z1 - z0) / 2 * b, 0, (z1 - z0) / 2 * a] };
    };
    const hem = { trench: 40, coat: 42, cape: 46, tweed: 76, dinner: 77, suit: 79, gown: 1.2 }[wear], flare = { trench: [20, 14.5], coat: [19.5, 14.5], cape: [18, 13], gown: [24, 19], suit: [12, 9.5] }[wear];
    const armAO = (th, y) => 1 - .5 * exp(-(((abs(th) - 1.45) / .42) ** 2)) * ss(136, 126, y) * ss(74, 96, y), ys = []; for (let y = 141; y > max(hem, 84); y -= 4.4) ys.push(y); if (hem >= 60) ys.push(hem); else for (let y = 84; y > hem + 2; y -= (84 - hem) / (wear === 'gown' ? 9 : 6)) ys.push(y); if (hem < 60) ys.push(hem);
    const R = ys.map(y => { if (y >= 84 || hem >= 60) { const r = row(max(80, y)); return ringAt(y, r[0] + (hem >= 60 ? ss(92, 74, y) * 1.4 : 0), r[1] + (hem >= 60 ? ss(92, 74, y) * 1 : 0), r[2]); } const t = (84 - y) / (84 - hem), r = row(84), k = wear === 'gown' ? t * t * .85 + t * .15 : t ** .9; return skirt(y, mix(r[0], flare[0], k), mix(r[1], flare[1], k), wear === 'gown' ? 6.5 : 9); });
    const yv = v => { const x = v * (ys.length - 1), i = min(ys.length - 2, floor(x)); return mix(ys[i], ys[i + 1], x - i); }, vy = y => { for (let i = 1; i < ys.length; i++) if (y >= ys[i]) return (i - 1 + (ys[i - 1] - y) / (ys[i - 1] - ys[i])) / (ys.length - 1); return 1; };
    const belt = /trench|coat|cape/.test(wear) ? 103 : 0, seed = id.length * 1.7;
    const folds = (th, v) => { const y = yv(v), low = hem < 60 ? ss(88, hem, y) : 0, w = low * (wear === 'gown' ? .1 : .06); return w * cos(th * (wear === 'gown' ? 9 : 7) + seed + low * 1.2 + W * .5 * sin(ph)) * (1 + .3 * sin(th * 2 + seed)) + .022 * exp(-(((y - 101) / 7) ** 2)) * sin(th * 6 + y * .5) + .014 * sin(th * 4 + y * .28 + seed) * ss(140, 125, y); };
    const mat = wear === 'gown' || wear === 'dinner' ? silk : wear === 'tweed' ? { ...wool, a: p => mul(col, .82 + .3 * (sin(p[0] * 2.6 + p[1] * 1.3) * sin(p[1] * 1.7) > 0 ? 1 : 0)) } : wool;
    const T = tube(R, { n: 40, m: mat, disp: folds, square: .1, ao: (th, v) => { const y = yv(v); return armAO(th, y) * (hem < 60 && y < 84 ? 1 - .3 * ss(60, hem, y) : 1) * (.55 + .45 * ss(143, 134, y)); } }, st);
    let torso = '';
    if (wear === 'suit') { const S = []; for (let y = 88; y >= 40; y -= 8) { const t = (88 - y) / 48; S.push(skirt(y, mix(14.6, 11.5, t), mix(10.8, 9.2, t), 7.4)); } torso += tube(S, { n: 40, m: { ...wool, a: mul(col, .8) }, ao: (th, v) => .45 + .55 * ss(0, .35, v), disp: (th, v) => .02 * v * cos(5 * th) }, st).svg; }
    torso += T.svg;
    const cp = nid(); torso += `<clipPath id="${cp}"><path d="${T.outline}"/></clipPath>`;
    const V = vy, dk = hex(mul(col, .12)), P2 = (pts, m, e) => patch(T, pts.map(p => [p[0], V(p[1])]), m, e), L2 = (pts, k, w, o) => trace(T, pts.map(p => [p[0], V(p[1])]), k, w, o), D2 = (th, y, r, k, hi) => dot(T, th, V(y), r, k, hi);
    const arc = (y0, y1, a, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * 2 - 1; return [t * a, mix(y0, y1, 1 - t * t)]; });
    const vee = (w, y0, y1) => [[-w, y0], [-w * .55, mix(y0, y1, .5)], [0, y1], [w * .55, mix(y0, y1, .5)], [w, y0], [w * .5, y0 + 1.5], [-w * .5, y0 + 1.5]];
    const lap = (w, y0, y1, m, peak) => [1, -1].map(s => P2([[.45 * s, y0 + 1], [(.5 + w * .5) * s, y0 - 3], [(.42 + w) * s, y0 - (peak ? 7 : 8.5)], [(.32 + w * .7) * s, y0 - 10.5], [(.36 + w * .72) * s, y0 - 13], [.05 * s, y1], [.2 * s, mix(y0, y1, .5)]], m, .5)).join('');
    if (!back) {
      if (wear === 'gown') torso += P2([[-1.0, 139], [-.95, 134], [-.62, 129], [0, 126], [.62, 129], [.95, 134], [1.0, 139], [.5, 141], [-.5, 141]], skin) + L2(arc(136, 126, 1.02), '#5b3d14', 1.9) + L2(arc(136, 126, 1.02), '#dcae50', 1.1) + L2([[-.5, 128.3], [0, 126.2], [.6, 128.8]], '#fff0b8', .4, .9);
      else {
        const y1 = { trench: 112, tweed: 108, dinner: 104, suit: 115, coat: 116, cape: 128 }[wear];
        if (wear === 'coat') torso += lap(.5, 138, 108, { ...wool, a: mul(col, .5) }) ;
        else if (wear !== 'cape') {
          torso += P2(vee(.62, 139.5, y1), white);
          if (c.tie && !woman) torso += P2([[-.12, 138], [.12, 138], [.1, 134], [.17, y1 + 3], [0, y1], [-.17, y1 + 3], [-.1, 134]], { a: lin(c.tie), wrap: .1, spec: .04 }, .3);
          if (wear === 'tweed') torso += P2([[-.4, 121], [0, 113], [.4, 121], [.3, 108], [-.3, 108]], { ...wool, a: lin('#54472f') });
          torso += lap(wear === 'dinner' ? .42 : .4, 140, y1 - 1, wear === 'dinner' ? { a: lin('#0b0b11'), spec: .12, gloss: 10, rim: 2 } : { ...wool, a: mul(col, 1.15) }, wear === 'dinner');
          if (wear === 'dinner') { const q = T.at(0, V(138)); if (q.face > .05) torso += fill(poly([[-3.4, -1.7], [0, -.6], [3.4, -1.7], [3.4, 1.9], [0, .7], [-3.4, 1.9]].map(p => [q.s[0] + p[0], q.s[1] + 1 + p[1]])), '#08070b') + D2(0, 128, .55, '#17151c') + D2(0, 119, .55, '#17151c'); torso += P2([[.72, 124.5], [1.02, 125.2], [1.0, 122.4], [.74, 121.8]], white) + D2(.02, 100, .8, '#2b2b36', '#8b8fa0'); }
        }
        torso += L2([[.03, y1], [.03, mix(y1, hem, .5)], [.03 + (hem < 60 ? .05 : .18), hem + 1]], dk, .7, .8);
      }
      if (wear === 'trench') for (const y of [109, 97, 87]) for (const s of [-1, 1]) torso += D2(.36 * s, y, 1.05, '#3a2415', '#a57c52');
      if (wear === 'coat') for (const y of [97, 86]) torso += D2(.1, y, 1.15, '#123230', '#6fb3ae');
      if (wear === 'suit') for (const y of [111, 103, 95, 87]) torso += D2(.04, y, 1.15, '#9aa6b2', '#ffffff');
      if (wear === 'tweed') for (const y of [104, 95, 86]) torso += D2(.05, y, 1, '#2a1c12', '#8a6a4a');
      if (wear === 'tweed') torso += line(curve([[-.35, 111], [-.18, 107.5], [.02, 109]].map(p => T.at(p[0], V(p[1])).s)), '#e2b85c', .6);
      const pk = hem < 60 ? 88 : 90; if (wear !== 'gown' && wear !== 'cape') for (const s of [-1, 1]) torso += P2([[.55 * s, pk], [1.12 * s, pk + 1.5], [1.12 * s, pk - 1.3], [.55 * s, pk - 2.8]], mat, .45);
    } else {
      if (wear === 'gown') torso += L2([[PI, 128], [2.4, 131.5], [1.9, 137]], '#dcae50', 1.1) + L2([[-PI, 128], [-2.4, 131.5], [-1.9, 137]], '#dcae50', 1.1) + P2([[PI - .02, 129], [2.45, 132.4], [2.0, 138], [2.6, 141], [PI - .02, 141]], skin) + P2([[-PI + .02, 129], [-2.45, 132.4], [-2.0, 138], [-2.6, 141], [-PI + .02, 141]], skin);
      else { torso += L2([[PI - .01, 134], [PI - .01, hem < 60 ? 104 : hem + 1]], dk, .6, .7) + (hem < 60 ? L2([[PI - .01, 78], [PI - .1, hem]], dk, .9, .8) : ''); if (wear === 'trench') for (const s of [1, -1]) torso += L2([[s * (PI - .01), 118], [s * 2.2, 119], [s * 1.6, 124]], dk, .8, .7); }
    }
    if (wear === 'gown') torso += L2(arc(3.2, 3.2, PI, 40), '#5b3d14', 2) + L2(arc(3.2, 3.2, PI, 40), '#c99b43', 1.1) + (back ? '' : L2(arc(103, 100, 1.5), '#5b3d14', 1.8)) + L2(arc(103.4, 100.4, PI, 24), '#d2a549', 1);
    if (belt && wear !== 'cape') { const q = [2.1, 0, -2.1].map(d => { const r = row(belt + d); return ringAt(belt + d, r[0] + .5, r[1] + .5, r[2]); }), bt = tube(q, { n: 24, m: { ...wool, a: mul(col, .55) }, ao: th => armAO(th, belt) }, st); torso += bt.svg; const k = bt.at(0, .5); if (k.face > .1) torso += `<rect x="${f1(k.s[0] - 2.1)}" y="${f1(k.s[1] - 2.4)}" width="4.2" height="4.8" rx=".5" fill="none" stroke="#6b4a1c" stroke-width="1.4"/><rect x="${f1(k.s[0] - 2)}" y="${f1(k.s[1] - 2.5)}" width="4" height="4.6" rx=".4" fill="none" stroke="#e0b65f" stroke-width=".7"/>`; }
    // collar around the neck, and the neck itself
    const nk = c.face.nk * 11.7, neck = tube([[147, 1, 0], [141, 1, -.6], [136, 1.25, -1.2]].map(([y, k, z]) => ringAt(y, nk * k, nk * k, z + .3)), { n: 16, m: skin, ao: (th, v) => .35 + .5 * v, sh: (th, v) => .35 + .65 * v }, st).svg;
    let collarS = '';
    if (wear !== 'gown') { const hi = { trench: 144.5, coat: 142, dinner: back ? 141.5 : 143.2, cape: 143.5 }[wear] || 143, r = nk + 1.2, mm = wear === 'coat' ? { a: lin(c.under), wrap: .25, sheen: .3 } : wear === 'dinner' ? white : { ...wool, a: mul(col, 1.1) }; collarS = tube([[hi, r + .1, -.4], [140, r + 1, -.8], [136.5, r + (wear === 'dinner' ? 1 : 3.4), -1.2]].map(([y, k, z]) => ringAt(y, k + (wear === 'coat' ? 1.6 : 0), k + (wear === 'coat' ? 1.6 : 0), z)), { n: 20, m: mm, disp: wear === 'coat' ? (th, v) => .07 * sin(v * 9 + th * 2) : null, ao: (th, v) => .6 + .4 * v }, st).svg; }
    // ---- arms and hands
    const sh0 = (male ? 18.4 : 14.6) * wide, arms = {}, sw = cos(ph), tap = sin(idle * 3), rest = s => [s * (sh0 + 4.5), 74, 3.5];
    const stand = { // where the wrists rest, and what each person does with idle hands
      ash: { r: [-17, 87, 9], pocket: -1 }, reed: { r: [-(15.5), 95, 5], hip: -1 }, third: { r: [-10.5, 107, 13.5 + br * .3], curl: 1 }, fourth: { r: [-16, 92, 9] },
      vera: { r: [-2.8 - .7 * br, 100.5 + .5 * br, 15.5], l: [3.2 + .3 * br, 98.6, 14.5], clasp: 1 },
      felix: { r: [-20.5, 81 + .5 * tap, 5], l: [14.8, 86.5, 10], pocket: 1, tap: 1 },
      iris: { r: [-2.5 + 1.5 * sin(idle * 2), 112.5 + .7 * sin(idle * 4), 16.5], l: [9, 106.5, 14.5], write: 1 }
    }[id];
    for (const s of [1, -1]) {
      const S = place(s * (sh0 - 2.4), 127.6, -1.4), k = s > 0 ? sw : -sw, swing = [s * (sh0 + 3.2 - 1.6 * abs(k)), 78 + 3 * abs(k) * 1, 2 - k * 17]; let H = s > 0 ? stand.l || rest(1) : stand.r || rest(-1);
      if (c.lantern && s > 0) H = mix3([sh0 + 5.5, 100 + br * .5, 16], [sh0 + 5, 101 + .8 * dbl, 17 - sw * 2.4], W);
      else if (stand.write) H = mix3(H, s > 0 ? [H[0], H[1] + .5 * dbl, H[2]] : swing, W);
      else if (wear === 'gown') H = mix3(H, [s * (sh0 + 2.5), 80, 3 - k * 7], W);
      else if (stand.pocket !== s || id !== 'felix') H = mix3(H, swing, W); // Felix never takes his left hand out of his pocket
      H = place(H[0], H[1], H[2]); const pole = norm([s * (stand.clasp || stand.hip === s ? .8 : .45), -.25, -1 + W * .3]), [E, Hd] = ik(S, H, 28, 25.5, pole);
      const r = male ? [6, 5, 4.4, 3.7] : [4.9, 4, 3.6, 3]; if (/trench|coat|cape/.test(wear)) for (let i = 0; i < 4; i++) r[i] += .7; if (wear === 'dinner' || wear === 'tweed') r[3] += .3;
      const nearSide = cam.depth([s, 0, 0]), ao = (th, v) => 1 - .3 * max(0, -sin(th) * s);
      const ball = (p, q) => tube([-1, -.6, 0, .6, 1].map(t => ({ c: add(p, [0, t * q * .96, 0]), a: [q * sqrt(1 - t * t * .96), 0, 0], b: [0, 0, q * sqrt(1 - t * t * .96)] })), { n: 12, m: mat, ao }, st).svg;
      const Q = limb2(S, E, Hd, [r[0], r[0] * .94, r[1], mix(r[1], r[2], .7), r[3]], { n: 18, m: mat, m2: { ...mat, rim: (mat.rim || 1) * cl(1.25 - 1.3 * abs(cam.depth(norm(sub(Hd, E))))) }, ao, dome: true, nv: norm([s * .3, .75, .5 * (back ? -1 : 1)]), disp: (th, v) => .03 * sin(v * 9 + sin(th) * 2.2) * v, disp2: (th, v) => .035 * sin(9 + v * 9 + sin(th) * 2.2) }, st), up = Q.up, fo = Q.lo, dir = norm(sub(Hd, E)); let a = '';
      const inPocket = stand.pocket === s && (W < .5 || id === 'felix'), lampHand = c.lantern && s > 0;
      const hnd = inPocket ? '' : hand(Hd, dir, s, { grip: lampHand || (stand.write && s > 0), pen: stand.write && s < 0 && W < .5, curl: stand.curl || stand.clasp, tap: stand.tap ? tap * I : 0, size: male ? 1.08 : .92 }, skin, st);
      a += up.svg;
      if (abs(cam.depth(dir)) > .75 && cam.depth(E) > cam.depth(Hd)) fo.svg += ball(E, r[1] * .97);
      a += hnd + fo.svg; // the sleeve covers the wrist
      const cuff = (v, m, w, o) => { let q = ''; const P = []; for (let i = 0; i <= 24; i++) { const e = fo.at(-PI + i / 24 * 2 * PI, v); if (e.face > .02) P.push(e.s); else if (P.length) { q += 'M' + P.map(pt).join('L'); P.length = 0; } } if (P.length) q += 'M' + P.map(pt).join('L'); return q ? line(q, m, w, o) : ''; };
      if (/dinner|tweed|trench/.test(wear) && !inPocket) a += cuff(1, '#d9d0bf', 1, .9);
      if (wear === 'gown') a += cuff(.97, '#5b3d14', 2) + cuff(.965, '#e0b252', 1.2);
      if (wear === 'trench') a += cuff(.8, dk, 1.6, .8);
      if (wear === 'dinner') for (const v of inPocket ? [.72] : [.74, .86]) { let q = ''; for (let i = 0, open = false; i <= 40; i++) { const e = fo.at(-PI + i / 40 * 2 * PI, v + (i % 8 < 4 ? i % 8 : 8 - i % 8) * .022); if (e.face > .0) { q += (open ? 'L' : 'M') + pt(e.s); open = true; } else open = false; } a += line(q, '#4a525e', 1.2, .9) + line(q, '#cfd8e2', .65); } // Felix's silver chevrons
      let z = cam.depth(add(mul(E, .5), Hd, .5)); const behind = z < (view === 'front' ? -3 : back ? 4 : 0) || (!/front|back/.test(view) && nearSide < 0 && !(stand.write || (stand.clasp && W < .5) || lampHand));
      const arm = { s, a, E, H: Hd, S, r, behind: view === 'back' ? cam.depth(Hd) < cam.depth(S) + 2 && !(abs(Hd[0]) > sh0 + 2 && Hd[2] < 4) : behind, near: nearSide, dir, lampHand, inPocket };
      arms[s] = arm;
    }
    // ---- props in hand
    let lantern = '';
    if (c.lantern) { const h = arms[1].H, g = cam.pr(add(h, arms[1].dir, 5.4)), a = W * 9 * sin(ph - .9) + I * 1.6 * sin(idle - .6); st.lampAt = add(h, [0, -14, 3]); lantern = lamp(g[0], g[1] + .5, a); }
    const armShadow = a => { const q = [add(a.S, sub(a.E, a.S), .3), a.E, a.inPocket ? add(a.E, sub(a.H, a.E), .5) : a.H].map(p => cam.pr(p)).map(p => [p[0] - (c.lantern ? 1.6 : 2.2), p[1] + 2.2]); return `<g clip-path="url(#${cp})">${soft(curve(q), '#050203', .5, a.r[1] * 2.6, true)}</g>`; };
    let out = '', order = [1, -1].sort((p, q) => arms[p].near - arms[q].near), done = {};
    for (const [, s] of parts.sort((p, q) => p[0] - q[0])) out += s;
    if (hem < 60) out += '';
    const drawArm = s => { const a = arms[s], book = stand.write && s > 0 ? notebook(a, cam, st, W) : ''; let hide = '', edge = ''; if (a.inPocket) { const p = T.at(.6 * s, V(91)), q = T.at(1.45 * s, V(93)); if (p.face > .05 || q.face > .05) { const [u, v] = p.s[0] < q.s[0] ? [p.s, q.s] : [q.s, p.s], k = nid(), m = (v[1] - u[1]) / (v[0] - u[0] || 1), y = x => f1(u[1] + (x - u[0]) * cl(m, -.6, .6)); hide = `<clipPath id="${k}"><path d="M-80 -200H80V${y(80)}L-80 ${y(-80)}Z"/></clipPath><g clip-path="url(#${k})">`; edge = '</g>' + L2([[.6 * s, 91], [1.45 * s, 93]], dk, 1.1, .85); } }
      return (a.lampHand ? lantern : '') + (book && !back ? book : '') + hide + a.a + edge; };
    for (const s of order) if (arms[s].behind) { out += drawArm(s); done[s] = 1; }
    if (back) out += neck;
    out += (back ? '' : neck) + torso;
    // ---- head, held level while the body works
    const Hd = headFor(id, view, c), M = mood(id, 'calm'), hp = cam.pr(place(0, 141, 1.2)), hy = -W * (1.1 + 1.5 * dbl) * .45 + br * .4 * I, hpos = [hp[0] * .9 + (view === 'right' ? 1.4 : view === 'left' ? -1.4 : 0), cam.pr([0, 158, 0])[1] - hy], nod = I * (id === 'vera' ? 1.6 * sin(idle - .7) : id === 'iris' ? .9 * sin(idle * 2) : .8 * sin(idle - .4)) + W * .7 * sin(ph);
    if (!Hd.pack) Hd.pack = { back: Hd.a, front: Hd.h };
    const fc = back ? '' : `<g clip-path="url(#${Hd.skinR.clip})">${face(id, c, Hd.k, Hd.cam, Hd.skinR, Hd.l, M, opt.blink || 0, opt.talk || 0, false)}</g>`;
    const headS = `<g transform="translate(${f1(hpos[0])} ${f1(hpos[1])}) rotate(${f1(nod)} 0 14)">${Hd.pack.back}${fc}${Hd.k.beardSvg || ''}${Hd.pack.front}${c.glasses && !back ? specs(Hd, 1.5) : ''}</g>`;
    const nb = cam.pr(place(0, 138, 5)), chin = `<g clip-path="url(#${cp})">${soft(`M${f1(nb[0] - 5)} ${f1(nb[1])}q5 3 10 0`, '#050203', .3, 13, true)}</g>`;
    if (wear !== 'cape') out += chin;
    if (!back) out += collarS && wear !== 'dinner' && wear !== 'suit' && wear !== 'tweed' ? collarS : '';
    if (c.pearls && !back) out += beads(place, cam, nk);
    for (const s of order) if (!done[s] && wear === 'cape') { out += armShadow(arms[s]) + drawArm(s); done[s] = 1; }
    if (wear === 'cape') {
      const cr = [[141.5, 7.4, 6.8], [138, 13, 9.4], [133, 18.6, 12], [125, 21.5, 14], [115, 23.2, 15.4], [105, 24.6, 16.4], [96, 25.8, 17.4], [88, 26.8, 18.2]].map(([y, rx, rz], i) => { const r = ringAt(y, rx, rz, 0), k = i / 7; r.c = add(r.c, [0, 0, 1 - lag(y, 125) * 1.2 * k + k * 1.5]); return r; });
      const K = tube(cr, { n: 34, m: wool, disp: (th, v) => .075 * v * cos(8 * th + 1 + v) * (1 + .4 * sin(3 * th)) + .02 * W * sin(2 * th + ph), ao: (th, v) => .6 + .4 * ss(0, .25, v) }, st);
      out += `<g clip-path="url(#${cp})">${soft(curve([-1.5, -.8, 0, .8, 1.5].map(a => K.at(back ? PI - a : a, 1).s).map(p => [p[0], p[1] + 2])), '#050203', .5, 9, true)}</g>` + K.svg + trace(K, Array.from({ length: 50 }, (_, i) => [i / 49 * 2 * PI - PI, .985]), '#d07a5a', .8, .7);
      if (!back) out += trace(K, [[.02, .06], [.04, .5], [.1, 1]], '#1c0a0b', 1.1, .8) + [1, -1].map(s => patch(K, [[.04 * s, .1], [.55 * s, .0], [1.2 * s, .06], [1.05 * s, .27], [.6 * s, .33]], { ...wool, a: mul(col, 1.15) }, .4)).join('') + dot(K, -.12, .3, 1.15, '#c08f3a', '#ffe9b0') + dot(K, .12, .3, 1.15, '#c08f3a', '#ffe9b0');
      else out += trace(K, [[PI - .01, .05], [PI - .01, 1]], '#1c0a0b', .7, .6);
    }
    const plaitS = c.cut === 'plait' ? braid(cam, place, view, W, ph, l, st) : '';
    if (!back) out += plaitS + headS;
    if (back) out += headS + (wear !== 'gown' ? collarS : '');
    for (const s of order) if (!done[s]) out += armShadow(arms[s]) + drawArm(s);
    if (back) out += plaitS;
    const foot = feet.map(f => { const p = cam.pr([f.x, 0, f.z + 3]); return `<ellipse cx="${f1(p[0] - 1.5)}" cy="${f1(p[1])}" rx="${f1(10 - f.y * .5)}" ry="${f1(3.2 - f.y * .12)}" fill="#000" opacity="${f2(.5 - f.y * .03)}"/>`; }).join(''), sg = nid();
    return `<defs><radialGradient id="${sg}"><stop stop-color="#000" stop-opacity=".78"/><stop offset=".55" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="-4" cy="1" rx="${wear === 'gown' ? 34 : 29}" ry="10" fill="url(#${sg})"/>${wear === 'gown' ? '' : foot}<g transform="scale(${c.tall})">${out}</g>`;
  }
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], gownish = w => w === 'gown' || w === 'suit';
  function hand(p, dir, s, o, m, st) {
    m = { ...m, rim: .15 };
    const { cam, l, lamp } = st, z = o.size, side = norm(cross([0, 1, 0], abs(dir[1]) > .95 ? [s, 0, .2] : dir)), a = norm(cross(dir, side)), c = (n, k = 1) => { const q = shade(m, p, norm(n), l); return hex(mul(q, k)); }; let f = '', w = '';
    const seg = (A, B, r) => { const P = cam.pr(A), Q = cam.pr(B); f += `M${pt(P)}L${pt(Q)}`; return [P, Q, r]; }, S = [];
    const palm0 = add(p, dir, -1), palm1 = add(p, dir, 4.6 * z), down = o.grip ? 1 : o.curl ? .8 : .25, bend = norm([-s * .5 * (o.curl ? 1 : .4), -.2 - down * .2, .5 * (o.curl ? 1 : .2)]);
    S.push([cam.pr(palm0), cam.pr(palm1), 4.6 * z]);
    for (let i = 0; i < 4; i++) { const k = (i - 1.5) * 1.25 * z, L = [3.9, 4.6, 4.3, 3.3][i] * z, up = o.tap && i === (s < 0 ? 1 : 2) ? o.tap * .9 : 0, b = add(add(palm1, side, k), a, up), e = add(b, norm(add(dir, bend, down)), L * (o.grip ? .7 : 1)); S.push([cam.pr(b), cam.pr(e), 1.45 * z]); }
    const th = add(palm0, side, (s > 0 ? -1 : 1) * 2.2 * z * (dir[1] < -.5 ? 1 : 1)), te = add(add(th, dir, 4.6 * z), [-s * .8, -.2, 1.6]); S.push([cam.pr(th), cam.pr(te), 1.7 * z]);
    const d = S.map(q => `M${pt(q[0])}L${pt(q[1])}`), g = (k, col, op = 1) => S.map((q, i) => line(d[i], col, q[2] + k, op)).join('');
    let pen = ''; if (o.pen) { const q = cam.pr(add(palm1, dir, 1)); pen = line(`M${f1(q[0] - 2)} ${f1(q[1] + 3)}L${f1(q[0] + 2.4)} ${f1(q[1] - 5.5)}`, '#120c0a', 1.1) + line(`M${f1(q[0] + 1.4)} ${f1(q[1] - 3.4)}L${f1(q[0] + 2.2)} ${f1(q[1] - 5.1)}`, '#d9b968', .7); }
    return g(.7, '#2a110a', .7) + g(0, c([-.3, .1, .8], .8)) + S.map((q, i) => { const e = i ? .3 : .9; return line(`M${f1(q[0][0] + e)} ${f1(q[0][1] - e * .6)}L${f1(q[1][0] + e)} ${f1(q[1][1] - e * .6)}`, c([.75, .3, .6], 1.15), q[2] * .5, .75); }).join('') + pen;
  }
  function lamp(x, y, a) {
    const g = nid(), h = nid(), b = nid();
    return `<defs><radialGradient id="${g}"><stop stop-color="#ffedb4" stop-opacity=".85"/><stop offset=".25" stop-color="#ffc869" stop-opacity=".38"/><stop offset=".6" stop-color="#ff9d3a" stop-opacity=".1"/><stop offset="1" stop-color="#ff9030" stop-opacity="0"/></radialGradient><radialGradient id="${h}" cy=".62"><stop stop-color="#fffbe0"/><stop offset=".4" stop-color="#ffd980"/><stop offset="1" stop-color="#c9731f"/></radialGradient><linearGradient id="${b}"><stop stop-color="#2a1a0c"/><stop offset=".45" stop-color="#8a6230"/><stop offset=".62" stop-color="#e8bd6e"/><stop offset="1" stop-color="#3a2410"/></linearGradient></defs><g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"><circle cy="14" r="27" fill="url(#${g})"/><path d="M-4.4 7.5Q-5 -.6 0 -.6Q5 -.6 4.4 7.5" fill="none" stroke="#6d4d25" stroke-width="1"/><path d="M-1.500 4.200H1.500L2.200 6H-2.200Z" fill="url(#${b})"/><path d="M-4.600 8.600Q-3.600 5.800 0 5.800Q3.600 5.800 4.600 8.600Z" fill="url(#${b})"/><path d="M-3.900 8.600Q-5 13.500 -4 19H4Q5 13.500 3.900 8.600Z" fill="url(#${h})"/><path d="M0 10.500Q2.400 14.600 0 17.600Q-2.400 14.600 0 10.500Z" fill="#fffef0"/><path d="M-4.300 8.600Q-5.400 13.500 -4.400 19M4.300 8.600Q5.400 13.500 4.400 19M-1.700 8.600V19M1.900 8.600V19M-4.800 13.700H4.800" fill="none" stroke="#3f2812" stroke-width=".7"/><path d="M-5 19H5L5.400 22.600H-5.400Z" fill="url(#${b})"/><path d="M-5.400 22.600H5.400" stroke="#1d1007" stroke-width=".8"/></g>`;
  }
  function notebook(a, cam, st, W) { // Iris keeps her notes open on her left forearm
    const c = add(a.H, [-6.5, 5.2, 1.5]), u = [6.4, 1.2, 1], v = [.6, 6.2, -6.2], n = (i, j, k = 0) => cam.pr(add(add(add(c, u, i), v, j), [0, -1, -.8], k)), g = nid();
    let ln = ''; for (const j of [-.6, -.3, 0, .3, .6]) ln += `M${pt(n(-.8, j))}L${pt(n(j > .4 ? .2 : .75, j))}`;
    return fill(poly([n(-1.1, -1.1, 1.6), n(1.1, -1.1, 1.6), n(1.1, 1.1, 1.6), n(-1.1, 1.1, 1.6)]), '#3b1512') + fill(poly([n(-1.1, -1.1, .9), n(1.1, -1.1, .9), n(1.1, 1.1, .9), n(-1.1, 1.1, .9)]), '#6e2a24') + `<linearGradient id="${g}" x1="1" x2="0" y2="1"><stop stop-color="#f6e6c4"/><stop offset="1" stop-color="#a9937a"/></linearGradient>` + fill(poly([n(-1, -1), n(1, -1), n(1, 1), n(-1, 1)]), `url(#${g})`) + line(ln, '#5d4a3a', .35, .7);
  }
  function beads(place, cam, nk) { let o = '', u = ''; for (let i = -9; i <= 9; i++) { const t = i / 9 * 1.5, p = place(sin(t) * (nk + 2.4), 135.5 - 5 * cos(t) ** 1.2, cos(t) * (nk + 3.6) - .6); const q = cam.pr(p); if (cam.depth([sin(t), 0, cos(t)]) < .05) continue; u += `M${pt([q[0] - .5, q[1] + .9])}h.01`; o += `M${pt(q)}h.01`; } return line(u, '#2a0f0a', 2, .5) + line(o, '#b7a596', 1.8) + line(o, '#fff6e6', .9, .95, 'transform="translate(.25 -.3)"'); }
  function braid(cam, place, view, W, ph, l, st) {
    const front = view !== 'back', P = front ? [[7.6, 149, -3], [10.8, 142, 3], [11.6, 133, 13.5], [11, 124, 16.5], [10.6, 115, 18]] : [[3, 152, -11], [4, 142, -12], [4, 130, -16.5], [3.4, 118, -18], [3, 107, -19]], Q = P.map((p, i) => cam.pr(place(p[0] + W * i * .5 * sin(ph - .6), p[1], p[2])));
    if (view === 'right') return ''; let o = line(curve(Q.map(p => [p[0] - 1.2, p[1] + 1])), '#050203', 5.2, .45) + line(curve(Q), '#120b0a', 4.2), a = '', b = '';
    for (let i = 0; i < 9; i++) { const p = lerpP(Q, i / 9.5), q = lerpP(Q, (i + .9) / 9.5); a += `M${f1(p[0] - 1.7)} ${f1(p[1])}Q${f1(p[0] - 1.2)} ${f1(q[1])} ${pt([q[0] + .4, q[1] + .3])}`; b += `M${f1(p[0] + 1.7)} ${f1(p[1])}Q${f1(p[0] + 1.2)} ${f1(q[1])} ${pt([q[0] - .4, q[1] + .3])}`; }
    const e = Q[Q.length - 1]; return o + line(a, '#4b3a3d', .7, .8) + line(b, '#9a6a48', .8, .85) + line(`M${f1(e[0] - 1.8)} ${f1(e[1] - 2)}h3.600`, '#b8452f', 1.8) + line(`M${pt(e)}l-.8 4M${pt(e)}l.6 4.500`, '#1a100e', 1.4);
  }
  // ---------------------------------------------------------------- small things for the rooms, at room scale (w and h are pixels of the 1512 x 1008 art)
  // anchor: the point of the picture, as fractions of w and h, that belongs on the clue's position
  const propCache = {};
  const PROPS = {
    // Edmund under a dark dust sheet, head to the right, his left arm out on the boards. Moon from the window behind, a little lamp light from the desk.
    body() {
      const cam = camera(.3, .86, 1, 0, 0), l = lights(cam, { key: [-.7, .42, .5], keyC: [1.15, .74, .42], moon: [.35, .85, -.3], moonC: [.62, .92, 1.5], amb: [.05, .05, .066], fill: [.13, .13, .16] });
      const man = solid([[ell(74, 11, -3, 11, 12.5, 9.5), 1, 0, 1], [ell(46, 6, 0, 20, 14.5, 23), 9, 0, 1], [ell(22, 6, 0, 26, 12, 16), 12, 0, 1], [ell(4, 5, 0, 16, 11, 17), 9, 0, 1], [cap(0, 6, 8.5, -40, 8.5, 9.5, 8, 6.4), 5, 0, 1], [cap(-40, 8.5, 9.5, -74, 4.5, 8, 6.2, 4.6), 5, 0, 1], [cap(0, 5, -8.5, -72, 4.5, -8, 8, 5), 5, 0, 1], [cap(-75, 5, 8, -79, 17, 11, 4.6, 4), 4, 0, 1], [cap(-73, 5, -8, -77, 16, -11, 4.6, 4), 4, 0, 1], [cap(50, 6, 14, 62, 3, 34, 7, 5.2), 6, 0, 1]]);
      const hem = (x, z) => hypot((x + 1) / 97, z / 33) + .035 * sin(x * .13 + 1) + .02 * sin(Math.atan2(z * 2.4, x) * 9) - .2 * exp(-(((x - 58) / 15) ** 2 + ((z - 32) / 9) ** 2));
      const wr = (x, y, z) => .9 * sin(x * .11 + z * .26 + 1.2 * sin(x * .05)) + .7 * sin(x * .21 - z * .12 + 2) * ss(12, 4, y) + .5 * sin(z * .34 - x * .08);
      const sheet = (x, y, z) => max(smin(man(x, y, z) - 1.2, y - 1.2 + 2 * ss(.8, 1.06, hem(x, z)), 13) - wr(x, y, z) * .55, (hem(x, z) - 1) * 18, -y) * .75;
      const p0 = [56, 3.2, 30], pw = [66, 3, 47], sleeve = cap(...p0, ...pw, 5.4, 4.3), cuffd = cap(65.4, 3, 46, 67.2, 3, 49, 4.1, 3.9);
      const f = (a, b, d, e, r) => cap(a, b, d, e, r === undefined ? 1.6 : r, 0, 1), hd = solid([[ell(70, 3, 54, 3.7, 2.1, 4.6), 1, 0, 1], ...[[-3, 0], [-1, 1.3], [1.1, 1], [3, -.6]].flatMap(([dx, dz], i) => [[cap(70 + dx + .6, 3.2, 57 + dz, 71 + dx * 1.35, 3.6, 61 + dz * 1.4, 1.15, 1.05), .8, 0, 1], [cap(71 + dx * 1.35, 3.6, 61 + dz * 1.4, 71.4 + dx * 1.3, 1.4, 63.6 + dz * 1.6, 1.05, .85), .6, 0, 1]]), [cap(67, 2.6, 52, 64.2, 2.4, 57.5, 1.35, 1.05), 1, 0, 1]]);
      const all = [sheet, sleeve, hd, (x, y) => y + .2], B = [-112, -74, 112, 74], R = rng(3), o = { far: 160, c: [0, 0, 0] };
      const shadow = curve([[-86, 22], [-50, 34], [0, 30], [50, 24], [84, 8], [88, -18], [60, -30], [0, -20], [-60, -4]], true);
      const sh = render({ ...o, d: sheet, m: { a: [.03, .031, .043], wrap: .2, sheen: .4, rim: 1.4 }, aoMin: .3, tol: 3 }, all, cam, l, B, 2), h = render({ ...o, d: hd, m: { a: lin('#b99a86'), wrap: .25, sss: .15, rim: .7 }, tol: 4 }, all, cam, l, [40, 14, 100, 70], 1), s = render({ ...o, d: sleeve, m: { a: lin('#b9b2a2'), wrap: .2, rim: .7 }, hide: sheet, tol: 4 }, all, cam, l, [30, 0, 100, 66], 1.3), c = render({ ...o, d: cuffd, m: { a: lin('#e2dccd'), wrap: .2, rim: .6 }, tol: 4 }, all, cam, l, [40, 14, 100, 66], 1);
      // the pull of the cloth: soft ridges and furrows running down from the head, the chest, the knee and the feet
      const S = (x, z) => { let y = 40; for (let i = 0; i < 40; i++) { const q = sheet(x, y, z); if (q < .1) break; y -= q * .9; if (y < 0) break; } return cam.pr([x, max(0, y), z]); };
      const run = (a, b, bow) => [0, .25, .5, .75, 1].map(t => S(mix(a[0], b[0], t) + bow * sin(PI * t), mix(a[1], b[1], t)));
      let ridges = ''; for (const [a, b, w, k] of [[[70, 6], [74, 27], 3, 2], [[64, 4], [44, 30], 5, 3], [[50, 16], [34, 32], -3, 3], [[40, 14], [12, 31], 5, 3], [[60, -8], [22, 4], 0, 2], [[26, 14], [-8, 32], 4, 3], [[-34, 12], [-20, 31], 3, 3], [[-42, 13], [-54, 32], -2, 3], [[-40, 8], [-8, 6], 3, 2], [[-76, 13], [-86, 24], -2, 2], [[-74, 13], [-62, 30], 3, 3], [[-68, -4], [-40, -2], -2, 2], [[8, 0], [-34, 2], 0, 2], [[84, 0], [92, 16], 2, 2]]) { const q = run(a, b, w); ridges += soft(taper(q.map(p => [p[0] - 1.6, p[1] + .8]), .4, k, .4), '#020206', .4, 5) + soft(taper(q, .3, k * .45, .3), R() < .55 ? '#8596bd' : '#7d6a5a', .2, 3); }
      return { svg: soft(shadow, '#030204', .5, 14) + soft(curve([[62, 12], [76, 32], [90, 30], [76, 10]], true), '#030204', .6, 7) + h.svg + c.svg + s.svg + sh.svg + sh.dabs(R, 200, 4, .22, -.3) + `<g clip-path="url(#${sh.clip})">${ridges}</g>`, viewBox: '-112 -74 224 148', w: 224, h: 148, anchor: [.5, .5] };
    },
    torn_silk() { // a scrap of black silk with one pulled silver thread
      const g = nid(), d = 'M3 11L7 5.500L10 7.500L14 3L18.500 6L23 4.500L25 9.500L22 11L24.500 15L18 17L15.500 14.500L11 18L8.500 14.500L4.500 15.500Z';
      return { svg: `<linearGradient id="${g}" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#07070b"/><stop offset=".42" stop-color="#1b1c27"/><stop offset=".55" stop-color="#565a70"/><stop offset=".66" stop-color="#1d1e2a"/><stop offset="1" stop-color="#0b0b11"/></linearGradient>` + soft(d, '#000', .5, 4) + fill(d, `url(#${g})`) + line('M8 9Q13 12 17 8.500M12 14.500Q15 11 21 12', '#7f86a0', .5, .5) + line('M9 12Q14 9.500 18 11.500T26.500 8.500Q28 7 26 5.500', '#eef3fa', .6), viewBox: '0 0 30 22', w: 30, h: 22, anchor: [.5, .5] };
    },
    lantern_down() { // a lantern set on the floor
      const g = nid(); return { svg: `<radialGradient id="${g}"><stop stop-color="#ffd58a" stop-opacity=".5"/><stop offset=".5" stop-color="#ff9d40" stop-opacity=".14"/><stop offset="1" stop-color="#ff9030" stop-opacity="0"/></radialGradient><ellipse cx="0" cy="0" rx="58" ry="30" fill="url(#${g})"/><ellipse cx="0" cy="1" rx="8" ry="3" fill="#000" opacity=".6"/><g transform="translate(0 -27.500) scale(1.2)">${lamp(0, 0, 0)}</g>`, viewBox: '-60 -44 120 76', w: 120, h: 76, anchor: [.5, .58] };
    },
    clue_glint() { // a small warm catch of light. The engine may fade and turn it
      const g = nid(), q = (r, w) => `M0 ${-r}Q${w} ${-w} ${r} 0Q${w} ${w} 0 ${r}Q${-w} ${w} ${-r} 0Q${-w} ${-w} 0 ${-r}Z`;
      return { svg: `<radialGradient id="${g}"><stop stop-color="#fff3cf" stop-opacity=".8"/><stop offset=".3" stop-color="#ffd27a" stop-opacity=".3"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient><circle r="16" fill="url(#${g})"/><path d="${q(14, 1.1)}" fill="#ffe6ae" opacity=".9"/><path d="${q(6, .8)}" fill="#fff" transform="rotate(45)" opacity=".75"/><circle r="1.700" fill="#fff"/>`, viewBox: '-16 -16 32 32', w: 32, h: 32, anchor: [.5, .5] };
    },
    wet_shoes() { // rubber galoshes, still wet, on a little puddle
      const g = nid(), one = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-5 -8C-6 -3 -6.500 4 -5.500 9Q-4 17 0 17.500Q5 17.500 6 10C6.500 4 6 -3 5 -8Q0 -12 -5 -8Z" fill="url(#${g})"/><path d="M-3.600 -7C-4 -4 -4 -1 -3.400 1.500Q0 3.500 3.800 1.500C4.200 -1 4 -4 3.600 -7Q0 -9.500 -3.600 -7Z" fill="#050405"/><path d="M-3.600 -7C-4 -4 -4 -1 -3.400 1.500Q0 3.500 3.800 1.500" fill="none" stroke="#5a5560" stroke-width=".7"/><path d="M3.800 5Q4.600 10 2.500 14.500" fill="none" stroke="#d8dcea" stroke-width="1" opacity=".75" stroke-linecap="round"/><path d="M-4 6Q-4.300 11 -2.500 14" fill="none" stroke="#6f86b8" stroke-width=".8" opacity=".7" stroke-linecap="round"/></g>`;
      return { svg: `<linearGradient id="${g}"><stop stop-color="#262a38"/><stop offset=".3" stop-color="#100d10"/><stop offset=".7" stop-color="#3a3130"/><stop offset="1" stop-color="#120d0d"/></linearGradient>` + soft('M-20 6Q-18 -8 0 -9Q20 -8 22 6Q18 18 0 19Q-19 18 -20 6Z', '#0a1016', .55, 8) + line('M-15 14Q-4 20 10 17', '#8fb0dc', .9, .4) + one(-7.5, 1, -10) + one(8, 3, 14), viewBox: '-30 -18 60 44', w: 46, h: 34, anchor: [.5, .5] };
    },
    veras_wrap() { // black silk with silver fringe, hanging from the cloakroom rail; the hem is ripped at one corner
      const g = nid(), R = rng(21); let fr = '', f2s = '', fo = ''; for (let i = 0; i < 25; i++) { const x = -17.5 + i * 1.46, y = 70 + 2.6 * sin(i * .5) + (i > 19 ? -4 + (i - 19) * .8 : 0), h = 8 + R() * 1.6; fr += `M${f1(x)} ${f1(y)}q${f1(R() - .5)} ${f1(h * .5)} ${f1((R() - .5) * 1.4)} ${f1(h)}`; if (i % 3 === 0) f2s += `M${f1(x + .3)} ${f1(y + .5)}v${f1(h * .7)}`; }
      for (let i = 0; i < 7; i++) fo += `M${f1(-7 + i * 2.4)} 8Q${f1(-13 + i * 4.2)} 38 ${f1(-15 + i * 5.1)} 70`;
      return { svg: `<linearGradient id="${g}"><stop stop-color="#1b2132"/><stop offset=".2" stop-color="#08080c"/><stop offset=".45" stop-color="#33333f"/><stop offset=".56" stop-color="#0d0c11"/><stop offset=".8" stop-color="#4a4038"/><stop offset="1" stop-color="#0f0c0e"/></linearGradient>` + line('M0 -3Q3.500 -6 0 -8M-12 5L0 -3L12 5', '#a87e40', 1.3) + fill('M-12 5Q-4 -1 0 0Q4 -1 12 5C15 20 17 45 18.500 71L14 67.500L12.500 71.500Q4 74 -4 71.500T-18.500 71C-17 45 -15 20 -12 5Z', `url(#${g})`) + line(fo, '#050407', 1.1, .55) + line('M2 6Q7 38 9.500 70M-8 9Q-11 40 -12 69', '#8a8fa6', .7, .4) + line(fr, '#8d98a8', 1.1) + line(f2s, '#f2f6fb', .7, .9), viewBox: '-24 -10 48 94', w: 48, h: 94, anchor: [.5, .5] };
    }
  };
  function prop(name) { if (!PROPS[name]) return null; const p = propCache[name] || (propCache[name] = PROPS[name]()); return { ...p }; }
  return { cast, svg, portrait, prop, props: Object.keys(PROPS), moods: Object.keys(MOOD), pace: id => STRIDE[cast[id].wear] / .6 * cast[id].tall, viewBox: '-60 -182 120 194' };
})();
