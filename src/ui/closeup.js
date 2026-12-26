// Close views of the clues, cut from the room paintings. Positions are pixels of the 1512 x 1008 art.
import { h } from './dom.js';
import { game } from '../case.js';

const ART = { w: 1512, h: 1008 }, SHAPE = 4 / 3;
/** Centre and width of each view, in the clue's own room unless `room` says otherwise. `prop` is painted on top. */
const VIEWS = {
  hall_clock: { x: 1225, y: 170, w: 400 },
  invitation: { x: 262, y: 805, w: 300 },
  body: { x: 1030, y: 225, w: 330, prop: ['body', 1030, 228] },
  torn_silk: { x: 1098, y: 272, w: 130, prop: ['torn_silk', 1104, 281], under: ['body', 1030, 228] },
  open_window: { x: 1050, y: 95, w: 250 },
  torn_envelope: { x: 712, y: 192, w: 210 },
  deeds_letter: { x: 1120, y: 830, w: 200 },
  dispatch_box: { x: 865, y: 200, w: 190 },
  gramophone: { x: 1295, y: 165, w: 340 },
  programme: { x: 1184, y: 198, w: 120, prop: ['running_order', 1182, 196] },
  piano_keys: { x: 330, y: 300, w: 200, prop: ['pollen_keys', 320, 306] },
  piano_drawer: { x: 320, y: 215, w: 420 },
  muddy_tracks: { x: 770, y: 865, w: 300 },
  wet_shoes: { x: 285, y: 850, w: 210, prop: ['wet_shoes', 304, 878] },
  plate_camera: { x: 1135, y: 195, w: 260 },
  silver_case: { x: 375, y: 205, w: 270 },
  cloakroom_book: { x: 285, y: 748, w: 230 },
  veras_wrap: { x: 1174, y: 806, w: 230, prop: ['veras_wrap', 1166, 800, 1.28] },
  unpaid_bills: { x: 145, y: 770, w: 200 },
  cough: { x: 1295, y: 120, w: 200, room: 'music' },
  // Saved from the storm, and no clue.
  diary: { x: 600, y: 205, w: 120, room: 'study' },
  telegram: { x: 215, y: 780, w: 200, room: 'study' },
};

let atlas;
const loadAtlas = () => (atlas ??= import('../../art/sprites/atlas.js').catch(() => null));

/** Places a painted prop inside a view, as percentages of the view. */
async function addProp(el, view, [name, x, y, times = 1]) {
  const sheets = await loadAtlas();
  const props = sheets?.atlas.props;
  const frame = props?.frames[name], size = props?.size[name];
  if (!frame || !size) return;
  const [page, sx, sy, sw, sh, ox, oy, fw] = frame, scale = size.w * times / fw;
  const left = x - size.w * times * size.anchor[0] + ox * scale, top = y - size.h * times * size.anchor[1] + oy * scale;
  const vh = view.w / SHAPE, pct = n => `${n * 100}%`;
  const sheet = new Image();
  sheet.src = `art/sprites/props-${page}.webp`;
  await sheet.decode().catch(() => {});
  if (!sheet.naturalWidth) return;
  const at = (offset, part, whole) => pct(whole === part ? 0 : offset / (whole - part));
  el.append(h('span', { class: 'closeup-prop', style: {
    left: pct((left - (view.x - view.w / 2)) / view.w), top: pct((top - (view.y - vh / 2)) / vh),
    width: pct((sw * scale) / view.w), height: pct((sh * scale) / vh),
    'background-image': `url(${sheet.src})`,
    'background-size': `${pct(sheet.naturalWidth / sw)} ${pct(sheet.naturalHeight / sh)}`,
    'background-position': `${at(sx, sw, sheet.naturalWidth)} ${at(sy, sh, sheet.naturalHeight)}`,
  } }));
}

export function closeup(clueId, className = '') {
  const view = { ...VIEWS[clueId] }, room = view.room || game.clue(clueId).room, vh = view.w / SHAPE;
  view.x = Math.max(view.w / 2, Math.min(ART.w - view.w / 2, view.x));
  view.y = Math.max(vh / 2, Math.min(ART.h - vh / 2, view.y));
  const el = h('div', { class: `closeup ${className}`, 'aria-hidden': 'true', style: {
    'background-image': `url(art/rooms/${room}.jpg)`,
    'background-size': `${(ART.w / view.w) * 100}% ${(ART.h / vh) * 100}%`,
    'background-position': `${((view.x - view.w / 2) / (ART.w - view.w)) * 100}% ${((view.y - vh / 2) / (ART.h - vh)) * 100}%`,
  } });
  (async () => { for (const p of [view.under, view.prop].filter(Boolean)) await addProp(el, view, p); })();
  return el;
}

/** A whole room as a dim backdrop. */
export const roomBackdrop = roomId => h('div', { class: 'backdrop', 'aria-hidden': 'true', style: { 'background-image': `url(art/rooms/${roomId}.jpg)` } });
