// Where the screens are, in CSS pixels, so that the world can keep out from under them. Read only: nothing here changes a page.
// A box is [left, top, right, bottom].
const boxOf = el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
const real = b => b[2] - b[0] > 1 && b[3] - b[1] > 1;
const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const within = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];

/** How much of `a` lies under `b`, 0 to 1. */
export const covered = (a, b) => { const c = within(a, b); return real(c) ? (c[2] - c[0]) * (c[3] - c[1]) / ((a[2] - a[0]) * (a[3] - a[1])) : 0; };

/** The buttons and words that stay on screen while people walk. */
export const hudBoxes = () => [...document.querySelectorAll('.hud button, .hud-place, .hud-lantern, .friend, .caption')].map(boxOf).filter(real);

/** How far the buttons reach in from the top and bottom edges in the middle of the screen, where doorways are. */
export function hudDepth() {
  const w = window.innerWidth, h = window.innerHeight, middle = (query, reach) => [...document.querySelectorAll(query)].map(boxOf).filter(b => real(b) && b[0] < w * reach && b[2] > w * .4);
  return { head: Math.max(0, ...middle('.hud-top button', .7).map(b => b[3])), foot: Math.max(0, ...middle('.hud-foot button, .hud-lantern', .6).map(b => h - b[1])) };
}

/** A portrait's picture is wider than the person in it. */
const person = ([x0, y0, x1, y1]) => [x0 + (x1 - x0) * .12, y0 + (y1 - y0) * .06, x1 - (x1 - x0) * .1, y1];

/** What the open panel covers. A box only ever grows while one view lasts, so the camera does not hunt as lines and lists come and go. */
export class Covers {
  constructor() { this.seen = new Map(); }
  read() {
    const layer = [...document.querySelectorAll('.layer:not(.leaving)')].at(-1);
    if (!layer) return [];
    const scene = layer.querySelector('.stage'), add = (el, box) => { if (el && real(box)) this.seen.set(el, this.seen.has(el) ? join(this.seen.get(el), box) : box); };
    if (!scene) { const panel = layer.querySelector('.panel'); if (panel) add(panel, boxOf(panel)); } else {
      const cast = layer.querySelector('.stage-cast'), menu = layer.querySelector('.talk-menu');
      if (cast) add(cast, person(boxOf(cast)));
      for (const el of layer.querySelectorAll('.stage-box, .talk-role, .talk-asked, .close')) add(el, boxOf(el));
      const list = [...menu?.children || []].map(boxOf).filter(real);
      if (list.length) add(menu, within(list.reduce(join), boxOf(menu)));
    }
    return [...this.seen.values()];
  }
}
