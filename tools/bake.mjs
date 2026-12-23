// Offline bake of the props drawn in figures/figures.js into art/sprites/props-0.webp. Run after a prop changes:
//   node tools/bake.mjs
//   python tools/cast/pack.py - . atlas     writes atlas.js again (the people come from tools/cast, not from here)
// Needs playwright-core (PLAYWRIGHT=/path/to/node_modules/playwright-core/index.mjs) and Chrome (CHROME=/path).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPRITES = join(ROOT, 'art/sprites');
const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/user/tools/node_modules/playwright-core/index.mjs';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

// ---- runs inside the page ----------------------------------------------------------------------
const inPage = () => {
  const paint = async (inner, viewBox, w, h) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}">${inner}</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url); return c;
  };
  const bounds = (c, keep) => {
    const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (keep(d, i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const webp = async (c, q) => {
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', q)), a = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768));
    return btoa(s);
  };
  // Shelf packing into sheets no larger than 2048 square, which every phone can hold.
  const pack = async (items, quality) => {
    const SIZE = 2048, GAP = 2, pages = [], frames = {};
    items.sort((a, b) => b.box.h - a.box.h);
    let page = null, x = 0, y = 0, row = 0;
    const turn = () => { page = document.createElement('canvas'); page.width = page.height = SIZE; pages.push(page); x = y = row = 0; };
    for (const { name, canvas, box } of items) {
      if (!page) turn();
      if (x + box.w > SIZE) { x = 0; y += row + GAP; row = 0; }
      if (y + box.h > SIZE) turn();
      page.getContext('2d').drawImage(canvas, box.x, box.y, box.w, box.h, x, y, box.w, box.h);
      frames[name] = [pages.length - 1, x, y, box.w, box.h, box.x, box.y, canvas.width, canvas.height];
      page.used = [Math.max(page.used?.[0] || 0, x + box.w), y + Math.max(row, box.h)];
      x += box.w + GAP; row = Math.max(row, box.h);
    }
    const out = [];
    for (const p of pages) { const c = document.createElement('canvas'); [c.width, c.height] = p.used; c.getContext('2d').drawImage(p, 0, 0); out.push(await webp(c, quality)); }
    return { frames, pages: out };
  };

  window.bakeProps = async S => {
    const items = [], size = {};
    for (const name of BlackmereFigures.props) {
      const p = BlackmereFigures.prop(name), c = await paint(p.svg, p.viewBox, Math.round(p.w * S), Math.round(p.h * S));
      items.push({ name, canvas: c, box: bounds(c, (d, i) => d[i + 3] > 3) }); size[name] = { w: p.w, h: p.h, anchor: p.anchor };
    }
    return { ...await pack(items, .92), size };
  };
};

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: readFileSync(join(ROOT, 'figures/figures.js'), 'utf8') + ';window.BlackmereFigures=BlackmereFigures;' });
  await page.evaluate(inPage);
  const { pages, ...data } = await page.evaluate(s => bakeProps(s), 2);
  pages.forEach((b, n) => writeFileSync(join(SPRITES, `props-${n}.webp`), Buffer.from(b, 'base64')));
  writeFileSync(join(SPRITES, 'props.json'), JSON.stringify({ pages: pages.length, ...data }));
} finally { await browser.close(); }
