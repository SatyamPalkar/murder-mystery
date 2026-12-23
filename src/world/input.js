// Keyboard, mouse and touch. Keys and a held finger give a direction or a place; a tap chooses something.
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const USE = new Set(['KeyE', 'Enter', 'Space']);
const HOLD = 260;       // ms before a press becomes "walk after my finger"
const FINGER = 26;      // CSS pixels

export function input(scene) {
  const down = new Set(); let press = null;
  const elsewhere = e => e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select,button,a,[contenteditable],[role=dialog]');
  const skip = e => { if (!e.repeat) scene.lens.skipGlance(); };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, skip, { capture: true });
  window.addEventListener('keydown', e => {
    if (!scene.controls || elsewhere(e)) return;
    if (e.repeat && scene.lens.glance && KEYS[e.code]) { e.preventDefault(); return; } // a key still held from the last room does not cut the first look short
    if (KEYS[e.code]) { down.add(e.code); e.preventDefault(); } else if (USE.has(e.code) && !e.repeat) { e.preventDefault(); scene.interact(); }
  });
  window.addEventListener('keyup', e => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  const at = pointer => scene.cameras.main.getWorldPoint(pointer.x, pointer.y), slack = pointer => (pointer.wasTouch ? FINGER : 8) * scene.lens.ratio / scene.lens.zoom;
  scene.input.on('pointerdown', pointer => {
    if (!scene.controls || scene.busy || !scene.room) return;
    const p = at(pointer), target = scene.targetAt(p.x, p.y, slack(pointer));
    press = { pointer, since: scene.time.now, next: 0, target };
    if (!target) scene.ripple(p.x, p.y);
    scene.goTowards(target, p.x, p.y);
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
    direction() {
      const now = scene.time.now;
      if (press && !press.target && now - press.since > HOLD && now > press.next) { press.next = now + 140; const p = at(press.pointer); scene.goTowards(null, p.x, p.y); }
      let x = 0, y = 0; for (const k of down) { x += KEYS[k][0]; y += KEYS[k][1]; }
      const n = Math.hypot(x, y); return n ? [x / n, y / n] : [0, 0];
    },
  };
}
