// Loads pictures as plain <img> elements: some hosts allow a page its own images but no fetch, so Phaser's loader is not used.
import { atlas } from '../../art/sprites/atlas.js';
import { masks, pieces } from './masks.js';

const base = new URL('../../art/', import.meta.url).href;
const jobs = new Map();
const SMALL = .75; // the size of the lighter sheets of people, for phones: four full pages for each person are more than some can hold
const small = Math.min(screen.width, screen.height) < 500;
let asked = 0, done = 0, report = () => {};

export const onProgress = fn => { report = fn; };

async function picture(path) {
  for (let attempt = 0; ; attempt++) {
    const img = new Image();
    if (attempt < 2) img.crossOrigin = 'anonymous'; // lets WebGL use the picture inside a sandboxed frame
    img.src = base + path + (attempt ? `?retry=${attempt}` : '');
    try { await img.decode(); return img; } catch (e) {
      if (attempt === 2) throw new Error(`Could not load ${path}`, { cause: e });
      await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

const loaders = {
  async room(textures, id) {
    const img = await picture(`rooms/${id}.jpg`);
    textures.addImage(`room:${id}`, img);
    // Furniture that people can walk behind is cut out of the painting once, here.
    masks[id].forEach(piece => {
      const [name, , outlines] = piece, { box: [x, y, w, h], strips } = pieces(piece);
      const tex = textures.createCanvas(`cut:${id}:${name}`, w, h), g = tex.getContext();
      g.beginPath();
      for (const p of outlines) { for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i] - x, p[i + 1] - y); g.closePath(); }
      g.clip('evenodd'); g.drawImage(img, -x, -y); tex.refresh();
      strips.forEach(([sx, sw], i) => tex.add(i, 0, sx - x, 0, Math.min(sw + 1, x + w - sx), h)); // each a pixel under the next, so that no seam shows
    });
  },
  async bit(textures, id) { textures.addImage(`bit:${id}`, await picture(`rooms/${id}.webp`)); },
  async sheet(textures, id) {
    const { pages, frames } = atlas[id], k = small && id !== 'props' ? SMALL : 1;
    const images = await Promise.all(Array.from({ length: pages }, (_, i) => picture(`sprites/${k < 1 ? 'small/' : ''}${id}-${i}.webp`)));
    const tex = textures.create(`sheet:${id}`, images); tex.finer = k;
    for (const [name, [page, ...at]] of Object.entries(frames)) { const [x, y, w, h, ox, oy, fw, fh] = at.map(v => v * k); tex.add(name, page, x, y, w, h).setTrim(fw, fh, ox, oy, w, h); }
  },
};

/** keys like 'room:hall' or 'sheet:ash'. Each is loaded once however often it is asked for. */
export function load(textures, keys) {
  return Promise.all(keys.map(key => {
    if (!jobs.has(key)) {
      const [kind, id] = key.split(':'); asked++;
      const job = loaders[kind](textures, id).then(() => { done++; report(done / asked); });
      job.catch(() => { asked--; jobs.delete(key); }); jobs.set(key, job);
    }
    return jobs.get(key);
  }));
}

/** Phaser's own ADD weighs the picture below by its alpha, which leaves the outline of every glow visible on a render texture. */
export function addBlend(renderer) {
  const { gl } = renderer;
  return gl ? renderer.addBlendMode([gl.ONE, gl.ONE], gl.FUNC_ADD) : window.Phaser.BlendModes.ADD;
}

/** The soft shapes that light, weather and shadows are made of. */
export function makeShapes(textures) {
  const shape = (key, w, h, draw) => { const t = textures.createCanvas(key, w, h); draw(t.getContext(), w, h); t.refresh(); };
  const radial = (stops, sx = 1, sy = 1) => (g, w, h) => {
    const r = Math.min(w / sx, h / sy) / 2, d = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([p, a]) => d.addColorStop(p, `rgba(255,255,255,${a})`));
    g.translate(w / 2, h / 2); g.scale(sx, sy); g.fillStyle = d; g.fillRect(-r, -r, 2 * r, 2 * r);
  };
  const falloff = Array.from({ length: 17 }, (_, i) => [i / 16, ((1 - (i / 16) ** 2) ** 2 / (1 + 3.2 * (i / 16) ** 2)).toFixed(4)]);
  shape('glow', 256, 256, radial(falloff));
  shape('mote', 16, 16, radial([[0, .9], [.4, .35], [1, 0]]));
  shape('flame', 20, 36, radial([[0, 1], [.35, .6], [1, 0]], 1, 1.8));
  shape('ring', 128, 64, (g, w, h) => { g.translate(w / 2, h / 2); g.scale(1, .5); for (const [r, lw, a] of [[56, 7, .16], [56, 3, .55]]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.lineWidth = lw; g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke(); } });
  // Fades from the dark outside a room (top) to nothing.
  shape('edge', 4, 64, (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); [[0, 1], [.25, .82], [.6, .3], [1, 0]].forEach(([p, a]) => d.addColorStop(p, `rgba(5,6,10,${a})`)); g.fillStyle = d; g.fillRect(0, 0, w, h); });
  shape('arrow', 20, 28, (g, w, h) => { g.beginPath(); g.moveTo(4, 5); g.lineTo(w - 4, h / 2); g.lineTo(4, h - 5); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0a0806'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#ffe7bd'; g.stroke(); });
  shape('drop', 4, 26, (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(.85, 'rgba(255,255,255,.55)'); d.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = d; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w * .85, h - 2); g.arc(w / 2, h - 2, 1.4, 0, 3.2); g.closePath(); g.fill(); });
  shape('splinter', 14, 5, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w * .4, 0); g.lineTo(w, h * .6); g.lineTo(w * .3, h); g.fill(); });
  shape('page', 26, 34, (g, w, h) => { g.fillStyle = '#e9dcc0'; g.fillRect(1, 1, w - 2, h - 2); g.fillStyle = 'rgba(60,40,25,.5)'; for (let y = 7; y < h - 6; y += 4) g.fillRect(5, y, w - 10 - (y % 3) * 3, 1); });
  // A cast shadow: darkest at the feet (left edge), widening and fading away from them.
  shape('shade', 192, 64, (g, w, h) => {
    for (let i = 0; i < 48; i++) { const t = i / 47, r = 11 + 17 * t, x = 28 + t * (w - 60), d = g.createRadialGradient(x, h / 2, 0, x, h / 2, r), a = .11 * (1 - t) ** 1.4; d.addColorStop(0, `rgba(0,0,0,${a})`); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - r, h / 2 - r, 2 * r, 2 * r); }
  });
}
