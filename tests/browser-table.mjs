// Hands and eyes for the browser tests: opens the page at a given size, taps things in the manor, and keeps the results.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SAVE_KEY } from '../src/case.js';

const PICTURE_WIDTH = 880;
export const SIZES = { desktop: { width: 1440, height: 900 }, tablet: { width: 1024, height: 768 }, phone: { width: 390, height: 844 }, small: { width: 360, height: 640 }, sideways: { width: 844, height: 390 } };

export class Table {
  constructor(options) { Object.assign(this, options, { count: 0, problems: [] }); }

  /** Opens the page. `save` is a saved case to start from, `storage` other things already kept in the browser. `living`: draw the guests as living people, however slow that is without a graphics card; otherwise they stay pictures. */
  async open(size, { save, storage = {}, settings = { textSpeed: 'instant' }, path = '/', blockStorage = false, reducedMotion = 'no-preference', living = false } = {}) {
    await this.context?.close();
    const touch = size !== 'desktop';
    this.size = size;
    this.context = await this.browser.newContext({ viewport: SIZES[size], hasTouch: touch, isMobile: touch, reducedMotion });
    const kept = { ...storage };
    if (save) kept[SAVE_KEY] = JSON.stringify({ ...JSON.parse(save), settings });
    await this.context.addInitScript(([entries, block]) => {
      if (block) Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage is blocked'); } });
      else try { if (!sessionStorage.started) { sessionStorage.started = 1; for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); } } catch { /* a sandboxed frame has no storage */ }
    }, [kept, blockStorage]);
    await this.context.addInitScript(on => { window[on ? 'BLACKMERE_LIVE_ALWAYS' : 'BLACKMERE_STILL'] = true; }, living);
    if (this.broker) await this.context.addInitScript(port => { window.BLACKMERE_BROKER = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } }; }, this.broker);
    // Several browsers draw at once without a graphics card, so each draws at most fifteen times a second and is given more time.
    if (this.broker) await this.context.addInitScript(() => {
      const real = requestAnimationFrame.bind(window); let due = [], last = 0, asked = false;
      const frame = t => { asked = false; if (t - last < 60) return ask(); last = t; const now = due; due = []; for (const [, f] of now) f(t); };
      const ask = () => { if (!asked) { asked = true; real(frame); } };
      let id = 0;
      window.requestAnimationFrame = f => { due.push([++id, f]); ask(); return id; };
      window.cancelAnimationFrame = i => { due = due.filter(d => d[0] !== i); };
    });
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(this.broker ? 20000 : 8000);
    this.page.on('pageerror', e => this.problems.push(e.message));
    this.page.on('console', m => { if (m.type() === 'error') this.problems.push(`${m.text()} ${m.location().url || ''}`); });
    this.page.on('request', r => { if (/\/figures\//.test(r.url())) this.problems.push(`Loaded the portrait painter: ${r.url()}`); if (!r.url().startsWith(this.url) && !(this.broker && r.url().startsWith(`http://127.0.0.1:${this.broker}/`)) && !/^(data|blob):/.test(r.url())) this.problems.push(`Asked for ${r.url()}`); });
    await this.page.goto(this.url + path, { timeout: 60000 });
    this.view = /^\/(#|$)/.test(path) ? this.page : this.page.frames()[1];
    await this.loaded();
  }
  loaded() { return this.view.waitForSelector('#loading', { state: 'detached', timeout: 45000 }); }
  async reload() { await this.page.reload(); await this.loaded(); }

  /** Runs one named check, takes a picture, and carries on whatever happens. */
  async check(name, play, { shot = true, on = this } = {}) {
    let status = 'pass', detail = '';
    try { await play(); } catch (error) { status = 'fail'; detail = error.message.replace(/\s*\n\s*/g, ' ').slice(0, 240); }
    this.note({ name, status, detail, screenshot: shot ? await this.picture(on) : null });
  }
  note(result) { const r = { group: this.group, ...result }; this.results.push(r); this.tell(r); }
  /** Another player, on a device of their own. */
  friend() { const f = new Table({ ...this, context: null }); (this.friends ||= []).push(f); return f; }
  async picture(on = this) {
    const file = `${this.part}-${String(++this.count).padStart(2, '0')}.jpg`, { width, height } = SIZES[on.size];
    await on.page.waitForTimeout(450);
    const cdp = await on.context.newCDPSession(on.page);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 74, clip: { x: 0, y: 0, width, height, scale: PICTURE_WIDTH / width } });
    await cdp.detach();
    await writeFile(join(this.shots, file), Buffer.from(data, 'base64'));
    return `tests/shots/${file}`;
  }
  async finish() {
    const harmless = m => /focus-without-user-activation/.test(m) || (this.expectMissing && /404/.test(m));
    for (const f of this.friends || []) { this.problems.push(...f.problems); await f.context?.close(); }
    const problems = [...new Set(this.problems)].filter(m => !harmless(m)).map(m => m.split('\n')[0]);
    this.note({ name: 'Nothing went wrong behind the scenes, and nothing was fetched from another site', status: problems.length ? 'fail' : 'pass', detail: problems.slice(0, 3).join(' | '), screenshot: null });
    await this.context?.close();
  }

  // ---- screens ----
  /** The top panel. */
  get top() { return this.view.locator('.layer:not(.leaving)').last(); }
  button(name) { return this.view.getByRole('button', { name }).last(); }
  async press(name) { const b = this.button(name); await (this.size === 'desktop' ? b.click() : b.tap()); }
  async sees(text) { await this.view.getByText(text).last().waitFor({ state: 'visible' }); }
  key(name) { return this.page.keyboard.press(name); }
  /** Seals a choice by holding it down, as a finger would, or lets go after `ms`. */
  async hold(locator, ms) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await this.page.mouse.down();
    if (ms) await this.page.waitForTimeout(ms);
    else await locator.waitFor({ state: 'hidden' }).catch(() => {}); // the page moves on once it is sealed
    await this.page.mouse.up();
  }

  // ---- the manor ----
  walking() { return this.view.waitForFunction(() => __game.world.scene?.controls && !__game.world.scene.busy && !document.querySelector('.layer:not(.leaving)'), null, { timeout: 20000 }); }
  game(fn, arg) { return this.view.evaluate(`(${fn})(__game.game, ${JSON.stringify(arg) ?? 'undefined'})`); }

  /** Taps a clue, guest or door in the picture and waits for `until`. If it is out of view, first walks towards it. */
  async tap(kind, id, until) {
    await this.walking();
    let blocked = '';
    for (let tries = 0; tries < 16; tries++) {
      if (tries && await until(100).then(() => true, () => false)) return; // it opened after all, only slowly
      if (kind === 'door' && await this.view.evaluate(i => __game.world.scene.roomId === i, id)) return;
      const spot = await this.view.evaluate(([k, i]) => {
        const s = __game.world.scene, cam = s.cameras.main, r = s.lens.ratio, actor = s.actors.get(i);
        const door = s.room.doors[i];
        const [x, y] = k === 'guest' ? [actor.x, actor.y - 100] : k === 'door' ? [(door.zone[0] + door.zone[2]) / 2, (door.zone[1] + door.zone[3]) / 2] : s.room.clues[i].at;
        const sx = (x - cam.worldView.x) * cam.zoom / r, sy = (y - cam.worldView.y) * cam.zoom / r;
        const blocker = () => { const e = document.elementFromPoint(sx, sy); return `${Math.round(sx)},${Math.round(sy)} is under ${e?.className || e?.tagName}`; };
        const clear = (a, b) => a > 4 && b > 4 && a < innerWidth - 4 && b < innerHeight - 4 && document.elementFromPoint(a, b)?.closest('#game');
        if (clear(sx, sy)) return { x: sx, y: sy, there: true };
        for (let t = 0.9; t > 0.1; t -= 0.1) {
          const a = innerWidth / 2 + (Math.max(20, Math.min(innerWidth - 20, sx)) - innerWidth / 2) * t, b = innerHeight / 2 + (Math.max(90, Math.min(innerHeight - 130, sy)) - innerHeight / 2) * t;
          if (clear(a, b)) return { x: a, y: b };
        }
        return { blocked: blocker() };
      }, [kind, id]);
      if (spot.blocked) { blocked = spot.blocked; await this.page.waitForTimeout(1500); continue; }
      if (this.size === 'desktop') await this.page.mouse.click(spot.x, spot.y); else await this.page.touchscreen.tap(spot.x, spot.y);
      try { await until(spot.there ? 10000 : 1500); return; } catch { await this.walking().catch(() => {}); }
    }
    if (await until(5000).then(() => true, () => false)) return;
    throw new Error(`Tapping ${id} did nothing ${blocked}`);
  }
  examine(id) { return this.tap('clue', id, ms => this.top.locator('.clue-words, .puzzle-prompt').first().waitFor({ timeout: ms })); }
  talkTo(id) { return this.tap('guest', id, ms => this.view.locator('.talk').waitFor({ timeout: ms })); }
  goThrough(id) { return this.tap('door', id, ms => this.view.waitForFunction(i => __game.world.scene.roomId === i && !__game.world.scene.busy, id, { timeout: ms })); }

  /** What a finger lands on in the middle of a door's name, once the detective stands by it: 'the way through' (the door, or its own “Go to” button), or whatever is in the way. */
  async underDoor(id) {
    await this.view.evaluate(i => { const s = __game.world.scene, [x, y] = s.room.doors[i].arrive; Object.assign(s.player, { x, y }); }, id);
    await this.page.waitForTimeout(2500); // the camera follows
    return this.view.evaluate(i => {
      const s = __game.world.scene, view = s.cameras.main.worldView, [x0, y0, x1, y1] = s.room.doors[i].zone;
      const x = (Math.max(x0, view.x) + Math.min(x1, view.right)) / 2, y = (Math.max(y0, view.y) + Math.min(y1, view.bottom)) / 2, k = s.cameras.main.zoom / s.lens.ratio;
      const hit = document.elementFromPoint((x - view.x) * k, (y - view.y) * k);
      return hit?.closest('#game') || (hit?.closest('.prompt') && s.near?.id === i) ? 'the way through' : hit?.className || 'nothing: it is off the screen';
    }, id);
  }

  /** Everything on the current screen that would be hard to read, hard to press, or off the edge. */
  layoutFaults() {
    return this.view.evaluate(() => {
      const faults = new Set(), top = [...document.querySelectorAll('.layer:not(.leaving)')].at(-1) || document.querySelector('.hud');
      if (document.documentElement.scrollWidth > innerWidth) faults.add('the page scrolls sideways');
      for (const el of top.querySelectorAll('*')) {
        if (!el.offsetParent || el.closest('.sr-only, [aria-hidden=true]')) continue;
        const box = el.getBoundingClientRect(), style = getComputedStyle(el), text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        const name = (el.textContent || el.className).trim().slice(0, 30);
        if (el.matches('button, input, textarea') && (box.height < 43.5 || box.width < 43.5)) faults.add(`too small to press: ${name}`);
        if (text && parseFloat(style.fontSize) < 14) faults.add(`text too small: ${name}`);
        if (box.width && (box.right > innerWidth + 1 || box.left < -1)) faults.add(`off the edge: ${name}`);
      }
      return [...faults];
    });
  }
}
