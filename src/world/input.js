// Keyboard, mouse and touch. Keys and a held finger give a direction or a place; a tap chooses something. Two fingers,
// the wheel, + and - bring the view nearer or take it further away.
import { bus } from '../bus.js';

const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const between = (v, a, b) => Math.max(a, Math.min(b, v));
const USE = new Set(['KeyE', 'Enter', 'Space']);
const HOLD = 260;       // ms before a press becomes "walk after my finger"
const FINGER = 26;      // CSS pixels
const STEP = 1.15;      // how much nearer one press of + goes

export function input(scene) {
  const down = new Set(); let press = null, shift = false;
  // A button on screen that has the focus keeps Enter and Space; the other keys still walk.
  const elsewhere = e => e.ctrlKey || e.metaKey || e.altKey || !(e.target?.closest?.('.hud button') && !['Enter', 'Space'].includes(e.code)) && e.target?.closest?.('input,textarea,select,button,a,[contenteditable],[role=dialog]');
  const skip = e => { if (!e.repeat) scene.lens.skipGlance(); };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, skip, { capture: true });
  window.addEventListener('keydown', e => {
    shift = e.shiftKey;
    if (!scene.controls || elsewhere(e)) return;
    if (e.repeat && scene.lens.glance && KEYS[e.code]) { e.preventDefault(); return; } // a key still held from the last room does not cut the first look short
    if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); zoom(e.key === '-' ? 1 / STEP : STEP); return; }
    if (KEYS[e.code]) { if (!e.repeat || !scene.intent) down.add(e.code); e.preventDefault(); } else if (USE.has(e.code) && !e.repeat) { e.preventDefault(); scene.interact(); }
  });
  window.addEventListener('keyup', e => { shift = e.shiftKey; down.delete(e.code); });
  window.addEventListener('blur', () => down.clear());

  let saving = null;
  const zoom = k => { scene.lens.zoomBy(k); clearTimeout(saving); saving = setTimeout(() => bus.emit('zoomed', scene.lens.wish), 400); };
  const canvas = scene.game.canvas, apart = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  let gap = 0; // between two fingers, or 0
  const fingers = e => {
    const two = e.touches.length === 2 && scene.controls; if (!two) { gap = 0; return; }
    const now = Math.max(20, apart(e)); if (gap) zoom(now / gap); else { press = null; scene.player?.halt(); }
    gap = now;
  };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) canvas.addEventListener(type, fingers, { passive: true });
  canvas.addEventListener('wheel', e => {
    if (!scene.controls) return;
    e.preventDefault(); // a pinch on a trackpad arrives as a wheel with Ctrl, in small steps
    zoom(Math.exp(-between(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .01 : .0016)));
  }, { passive: false });

  const at = pointer => scene.cameras.main.getWorldPoint(pointer.x, pointer.y), slack = pointer => (pointer.wasTouch ? FINGER : 8) * scene.lens.ratio / scene.lens.zoom;
  scene.input.on('pointerdown', pointer => {
    document.activeElement?.blur();
    if (!scene.controls || scene.busy || !scene.room || gap) return;
    const p = at(pointer), target = scene.targetAt(p.x, p.y, slack(pointer));
    press = { pointer, since: scene.time.now, next: 0, target };
    scene.goTowards(target, p.x, p.y, { touch: pointer.wasTouch });
  });
  const release = () => { press = null; };
  scene.input.on('pointerup', release); scene.input.on('pointerupoutside', release); scene.input.on('gameout', release);
  scene.input.on('pointermove', pointer => {
    if (pointer.wasTouch) return;
    const p = at(pointer), over = scene.controls && scene.room && scene.targetAt(p.x, p.y, slack(pointer));
    scene.game.canvas.style.cursor = over ? 'pointer' : '';
  });

  return {
    clear() { down.clear(); press = null; },
    get shift() { return shift; },
    direction() {
      const now = scene.time.now;
      if (press && !press.target && now - press.since > HOLD && now > press.next) { press.next = now + 140; const p = at(press.pointer); scene.goTowards(null, p.x, p.y, { held: true }); }
      let x = 0, y = 0; for (const k of down) { x += KEYS[k][0]; y += KEYS[k][1]; }
      const n = Math.hypot(x, y); return n ? [x / n, y / n] : [0, 0];
    },
  };
}
