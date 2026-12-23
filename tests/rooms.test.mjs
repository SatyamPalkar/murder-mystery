import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { rooms, circle, props, WORLD_W, WORLD_H } from '../src/world/rooms.js';
import { masks, pieces } from '../src/world/masks.js';
import { Nav } from '../src/world/nav.js';
import { guests, events } from '../src/data/story.js';

const BODY = 44;        // how wide a person is from the feet to the knees
const ids = Object.keys(rooms), navs = Object.fromEntries(ids.map(id => [id, new Nav(rooms[id], () => [])]));
const inside = (p, x, y) => {
  let hit = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
  return hit;
};
/** The middle of every cell of floor. */
const cells = id => { const out = []; navs[id].walk.forEach((v, c) => { if (v) out.push([(c % (WORLD_W / 8) + .5) * 8, (Math.floor(c / (WORLD_W / 8)) + .5) * 8]); }); return out; };
/** Everywhere the story puts a guest: [who, room, x, y]. */
const places = [
  ...guests.map(({ id, start: { room, x, y } }) => [id, room, x, y]),
  ...events.flatMap(e => (e.effects.moves || []).map(({ guest, room, x, y }) => [guest, room, x, y])),
  ['felix', 'garden', 1352, 494], // stage.js, ev_terrace
  ...Object.entries(circle.guests).map(([id, at]) => [id, 'hall', ...at]),
  ...Object.values(circle.detectives).flat().map(at => ['a detective', 'hall', ...at]),
];

// What a person can walk behind, or be drawn over, in each painting.
const FURNITURE = {
  hall: ['mirror', 'flowers', 'coats', 'picture', 'postL', 'postR', 'lampTable', 'armchair', 'palm', 'vaseL', 'vaseR', 'clock', 'bustTable'],
  music: ['bench', 'table', 'sofa', 'stand', 'stool', 'cello', 'chair', 'round', 'gateL', 'gateR', 'piano', 'ivyTable', 'gramophone', 'bookcase'],
  study: ['globe', 'chair', 'table', 'palm', 'gateL', 'gateR', 'bust', 'lilies', 'curtainL', 'curtainR', 'desk', 'fireplace', 'shelvesL', 'shelvesR'],
  cloakroom: ['trunkL', 'desk', 'trunkR', 'rail', 'gateL', 'gateR', 'dresser', 'rackL', 'rackR', 'umbrellas', 'mirror', 'cases'],
  gallery: ['tripod', 'statue', 'couch', 'flowers', 'case', 'sphere', 'table', 'gateL', 'gateR', 'silver'],
  garden: ['fernL', 'fernR', 'fernW', 'sofa', 'table', 'lily', 'leafL', 'leafR', 'hydrangea', 'fernStand', 'cabinet', 'fountain', 'camellia', 'bench', 'vines'],
};

describe('People can get everywhere they are needed', () => {
  for (const id of ids) test(`From every door of the ${id} there is a way to every other door, clue and guest`, () => {
    const { doors, clues } = rooms[id], nav = navs[id];
    const goals = [
      ...Object.entries(clues).map(([k, c]) => [k, ...c.stand]), ...Object.entries(doors).map(([k, d]) => [`the ${k} door`, ...d.arrive]),
      ...places.filter(p => p[1] === id).map(([who, , x, y]) => [who, x, y]),
    ];
    for (const [name, x, y] of goals) assert.ok(nav.floor(x, y), `${name} (${x}, ${y}) is not floor`);
    for (const [door, { arrive: [x, y] }] of Object.entries(doors)) {
      for (const [name, gx, gy] of goals) assert.ok(nav.path({ x, y }, { x: gx, y: gy }), `${door} to ${name}`);
      // A walk that ends at a door must end inside its zone, or nobody goes through.
      for (const [to, { zone: [x0, y0, x1, y1] }] of Object.entries(doors)) { const { x: ex, y: ey } = nav.path({ x, y }, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }).at(-1); assert.ok(ex >= x0 && ex <= x1 && ey >= y0 && ey <= y1, `${door} to ${to} stops at ${ex}, ${ey}`); }
    }
  });

  test('Every door leads back', () => { for (const id of ids) for (const to of Object.keys(rooms[id].doors)) assert.ok(rooms[to].doors[id], `${id} to ${to}`); });
});

describe('Nobody stands in the furniture', () => {
  for (const id of ids) test(`No floor in the ${id} is so near a piece that legs would be in it`, () => {
    for (const [x, y] of cells(id)) for (const solid of rooms[id].solid) {
      // Beside a piece, or in front of it: legs may be drawn over what is behind them, but not where the piece comes down to the feet or past them.
      for (let dx = -BODY / 2; dx <= BODY / 2; dx += 4) assert.ok(!inside(solid, x + dx, y), `${x}, ${y} in ${solid.slice(0, 4)}`);
    }
  });

  for (const id of ids) test(`In the ${id} legs are never drawn over a piece that comes down lower than the feet`, () => {
    const cuts = masks[id].flatMap(piece => pieces(piece).strips.map(([x, w, near]) => ({ name: piece[0], outlines: piece[2], x, w, near })));
    for (const [x, y] of cells(id)) for (const c of cuts) {
      if (c.near >= y || c.x > x + BODY / 2 || c.x + c.w < x - BODY / 2) continue;
      for (let dx = -BODY / 2; dx <= BODY / 2; dx += 4) if (x + dx >= c.x && x + dx < c.x + c.w) assert.ok(c.outlines.filter(p => inside(p, x + dx, y + 2)).length % 2 === 0, `${c.name} at ${x + dx}, ${y}`);
    }
  });

  test('Somebody put down inside a piece walks out of it, and nobody walks into one', () => {
    const nav = navs.music, stool = { x: 1184, y: 715 };
    assert.ok(!nav.floor(stool.x, stool.y));
    let p = stool; for (let i = 0; i < 60; i++) p = nav.step(p, 0, 3, true);
    assert.ok(nav.floor(p.x, p.y));
    let q = { x: 1184, y: 640 }; for (let i = 0; i < 60; i++) { q = nav.step(q, 0, 3, true); assert.ok(nav.floor(q.x, q.y)); }
  });

  test('Somebody led across a room goes round what is in the way', () => {
    const nav = navs.music, a = { x: 1184, y: 640 }, to = { x: 1184, y: 790 };
    assert.ok(!nav.clear(a, to, true));
    for (let i = 0; i < 400 && Math.hypot(to.x - a.x, to.y - a.y) > 5; i++) {
      const n = nav.lead(a, to), d = Math.hypot(n.x - a.x, n.y - a.y) || 1; Object.assign(a, nav.step(a, (n.x - a.x) / d * Math.min(3, d), (n.y - a.y) / d * Math.min(3, d), true));
      assert.ok(nav.floor(a.x, a.y));
    }
    assert.ok(Math.hypot(to.x - a.x, to.y - a.y) <= 5, `stopped at ${a.x}, ${a.y}`);
  });
});

describe('Furniture hides whoever is behind it', () => {
  for (const id of ids) test(`Every piece in the ${id} is cut out`, () => assert.deepEqual(masks[id].map(m => m[0]).toSorted(), FURNITURE[id].toSorted()));

  for (const id of ids) test(`Every cut-out in the ${id} stands where it is painted`, () => {
    for (const piece of masks[id]) {
      const [name, foot, outlines] = piece, { box: [x, y, w, h], strips } = pieces(piece);
      assert.ok(x >= 0 && y >= 0 && x + w <= WORLD_W && y + h <= WORLD_H, `${name} is in the picture`);
      if (Array.isArray(foot)) for (let i = 2; i < foot.length; i += 2) assert.ok(foot[i] >= foot[i - 2], `${name}: the foot goes from left to right`);
      assert.equal(strips.reduce((sum, s) => sum + s[1], 0), w, `${name}: the strips make the whole piece`);
      assert.ok(strips.length <= 32, `${name}: ${strips.length} strips`);
      for (const [sx, sw, near] of strips) {
        // Nothing stands higher up the picture than its own lowest paint, give or take a leaf.
        const low = Math.max(-1, ...Array.from({ length: h }, (_, i) => y + i).filter(v => outlines.filter(p => inside(p, sx + sw / 2, v + .5)).length % 2));
        assert.ok(near >= low - 12, `${name} at ${sx}: foot ${near}, paint down to ${low}`);
      }
    }
  });

  test('Things that lie on furniture are drawn after it, and before whoever stands at it', () => {
    const [keys] = props.music, piano = pieces(masks.music.find(m => m[0] === 'piano')), left = keys.x - 75, right = keys.x + 82; // the painted part of the picture
    assert.ok(piano.strips.filter(([x, w]) => x < right && x + w > left).every(s => s[2] < keys.depth));
    assert.ok(keys.depth < rooms.music.clues.piano_keys.stand[1]);
  });
});
