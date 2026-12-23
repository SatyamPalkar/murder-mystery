// Rain across a whole screen, for the title and the opening. It stops when its canvas leaves the page.
import { h } from './dom.js';
import { game } from '../case.js';

export function rain(drops = 130) {
  const canvas = h('canvas', { class: 'rain', 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  const fall = Array.from({ length: drops }, () => ({ x: Math.random(), y: Math.random(), depth: 0.35 + Math.random() * 0.65 }));
  let last = performance.now(), started = false;

  function draw(now) {
    if (!canvas.isConnected) { if (!started) requestAnimationFrame(draw); return; }
    started = true;
    const { clientWidth: w, clientHeight: height } = canvas, dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (canvas.width !== w || canvas.height !== height) { canvas.width = w; canvas.height = height; }
    ctx.clearRect(0, 0, w, height);
    if (!game.settings.reducedMotion) {
      ctx.lineCap = 'round';
      for (const d of fall) {
        d.y += dt * (0.9 + d.depth * 0.9);
        d.x -= dt * 0.05;
        if (d.y > 1.05) { d.y = -0.1; d.x = Math.random() * 1.1; }
        const length = 14 + 26 * d.depth;
        ctx.strokeStyle = `rgba(178,205,240,${0.08 + d.depth * 0.2})`;
        ctx.lineWidth = d.depth * 1.3;
        ctx.beginPath();
        ctx.moveTo(d.x * w, d.y * height);
        ctx.lineTo(d.x * w - length * 0.08, d.y * height + length);
        ctx.stroke();
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  return canvas;
}
