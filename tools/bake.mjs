// Offline bake of figures/figures.js into the pictures the game loads. Run after the figures change:
//   node tools/bake.mjs             bakes everything, four jobs at a time (about half a minute)
//   node tools/bake.mjs figure ash  bakes one job (figure <id> | portraits <id> | props)
// Needs playwright-core (PLAYWRIGHT=/path/to/node_modules/playwright-core/index.mjs) and Chrome (CHROME=/path).
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPRITES = join(ROOT, 'art/sprites'), PORTRAITS = join(ROOT, 'art/portraits');
const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/user/tools/node_modules/playwright-core/index.mjs';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const PEOPLE = ['ash', 'reed', 'third', 'fourth', 'vera', 'felix', 'iris'];
const MOODS = ['calm', 'guarded', 'shaken', 'angry'];
const SCALE = 2.25;          // sheet pixels per figure unit: twice the size on screen at zoom 1
const WALK = 12, IDLE = 12, IDLE_SIDE = 8;
const JOBS = 4;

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

  window.bakeFigure = async (id, S, WALK, IDLE, IDLE_SIDE) => {
    const F = BlackmereFigures, w = Math.round(120 * S), h = Math.round(194 * S), items = [], TAU = Math.PI * 2;
    const draw = o => paint(F.svg(id, o), F.viewBox, w, h), add = (name, canvas, box) => items.push({ name, canvas, box: box || bounds(canvas, (d, i) => d[i + 3] > 3) });
    for (const view of ['front', 'back', 'left', 'right']) {
      for (let i = 0; i < WALK; i++) add(`${view}-walk-${i}`, await draw({ view, phase: i / WALK * TAU, walk: 1, idle: 0 }));
      const n = view === 'front' ? IDLE : IDLE_SIDE;
      for (let i = 0; i < n; i++) {
        const o = { view, phase: 0, walk: 0, idle: i / n * TAU }, open = await draw(o); add(`${view}-idle-${i}`, open);
        if (view !== 'front') continue;
        // A blink is only the patch of face that changes, laid over the frame it belongs to.
        const shut = await draw({ ...o, blink: 1 }), a = open.getContext('2d').getImageData(0, 0, w, h).data;
        add(`blink-${i}`, shut, bounds(shut, (d, k) => Math.abs(d[k] - a[k]) + Math.abs(d[k + 1] - a[k + 1]) + Math.abs(d[k + 2] - a[k + 2]) > 6));
      }
    }
    return { ...await pack(items, .9), pace: F.pace(id) };
  };
  window.bakePortrait = async (id, expr) => {
    const out = [];
    for (const o of [{}, { talk: 1 }, { blink: 1 }]) out.push(await webp(await paint(BlackmereFigures.portrait(id, { expr, ...o }), '0 0 400 480', 600, 720), .86));
    return out;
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

async function bake([kind, id]) {
  const { chromium } = await import(PLAYWRIGHT);
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'figures/figures.js'), 'utf8') + ';window.BlackmereFigures=BlackmereFigures;' });
    await page.evaluate(inPage);
    const save = (path, b64) => writeFileSync(path, Buffer.from(b64, 'base64'));
    if (kind === 'portraits') {
      for (const expr of MOODS) (await page.evaluate(([i, e]) => bakePortrait(i, e), [id, expr])).forEach((b, n) => save(join(PORTRAITS, `${id}-${expr}-${n}.webp`), b));
      return;
    }
    const { pages, ...data } = kind === 'props'
      ? await page.evaluate(s => bakeProps(s), 2)
      : await page.evaluate(a => bakeFigure(...a), [id, SCALE, WALK, IDLE, IDLE_SIDE]);
    const name = kind === 'props' ? 'props' : id;
    pages.forEach((b, n) => save(join(SPRITES, `${name}-${n}.webp`), b));
    writeFileSync(join(SPRITES, `${name}.json`), JSON.stringify({ pages: pages.length, ...data }));
  } finally { await browser.close(); }
}

// The page may not be allowed to fetch JSON, so the sheets' frame tables are gathered into one module.
function writeIndex() {
  const all = {};
  for (const f of readdirSync(SPRITES).filter(f => f.endsWith('.json')).sort()) all[f.slice(0, -5)] = JSON.parse(readFileSync(join(SPRITES, f), 'utf8'));
  writeFileSync(join(SPRITES, 'atlas.js'), `// Written by tools/bake.mjs. frames: name -> [page, x, y, w, h, offsetX, offsetY, fullW, fullH]\nexport const SCALE = ${SCALE}, WALK = ${WALK}, IDLE = ${IDLE}, IDLE_SIDE = ${IDLE_SIDE};\nexport const atlas = ${JSON.stringify(all)};\n`);
}

if (process.argv[2]) { await bake(process.argv.slice(2)); if (!process.env.BAKE_ALL) writeIndex(); } else {
  mkdirSync(SPRITES, { recursive: true }); mkdirSync(PORTRAITS, { recursive: true });
  const queue = [...PEOPLE.map(p => ['portraits', p]), ...PEOPLE.map(p => ['figure', p]), ['props']];
  const worker = async () => {
    for (let job; (job = queue.shift());) {
      const t = Date.now(), code = await new Promise(r => spawn(process.execPath, [fileURLToPath(import.meta.url), ...job], { stdio: 'inherit', env: { ...process.env, BAKE_ALL: '1' } }).on('exit', r));
      console.log(`${job.join(' ')}: ${code ? 'FAILED' : 'done'} in ${((Date.now() - t) / 1000).toFixed(1)} s`); if (code) process.exitCode = 1;
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker)); writeIndex();
}
