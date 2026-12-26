// Starts the screens and connects them to the world.
import { h } from './dom.js';
import { mountPanels, anyPanel } from './panels.js';
import { createHud } from './hud.js';
import { createDirector } from './director.js';
import { applySettings } from './settings.js';
import { game } from '../case.js';
import { bus } from '../bus.js';
import { world } from '../world/index.js';
import { online } from '../net/online.js';
import { connectOnline } from './online.js';
import { mutterer } from './mutter.js';
import { expectGuest } from './portrait.js';

export function startUI() {
  const root = document.getElementById('ui');
  const actions = Object.fromEntries(['hint', 'map', 'notebook', 'menu', 'endTurn', 'charge', 'chat'].map(name => [name, () => director[name]()]));
  const hud = createHud({ ...actions, interact: () => world.interact() });
  const director = createDirector(hud);
  const layers = h('div', { class: 'layers' });
  root.append(hud.el, layers, h('p', { id: 'ui-live', class: 'sr-only', role: 'status', 'aria-live': 'polite' }));
  mountPanels(layers, [hud.el]);

  if (game.firstVisit && matchMedia('(prefers-reduced-motion: reduce)').matches) game.setSettings({ reducedMotion: true });
  applySettings();

  const visits = {}; // how often a room was entered again since the page was opened
  bus.on('near', thing => hud.near(thing));
  bus.on('inspect', ({ id }) => director.inspect(id));
  bus.on('talk', ({ id }) => director.talk(id));
  bus.on('room', ({ id }) => {
    const { first, later, again } = game.roomInfo(id), seen = game.beenTo(id), returns = [later, ...again];
    game.enterRoom(id);
    const line = seen ? returns[(visits[id] = (visits[id] ?? -1) + 1) % returns.length] : first;
    hud.say(line, game.next() ? [] : [line]); // whatever is about to happen here has a voice of its own
    director.arrive();
    setTimeout(() => { if (game.phase === 'play' && game.room === id) for (const g of game.story.guests) if (game.guestRoom(g.id) === id) expectGuest(g.id); }, 1500);
  });

  bus.on('passed', mutterer(() => director.idle));
  bus.on('waiting', ({ id }) => hud.say(`${game.roomInfo(id).name}…`));

  connectOnline(root, hud, () => director.remote());

  const keys = { n: 'notebook', m: 'map', h: 'hint', escape: 'menu', t: 'chat' };
  addEventListener('keydown', e => {
    const action = keys[e.key.toLowerCase()];
    if (!action || (action === 'chat' && !online.active) || anyPanel() || !director.idle || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    director[action]();
  });
  director.begin();
}
