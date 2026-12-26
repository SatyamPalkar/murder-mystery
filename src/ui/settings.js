// Sound, words and movement. Every change is heard or seen at once, and saved.
import { h } from './dom.js';
import { ask } from './panels.js';
import { typeInto } from './typing.js';
import { game, TEXT_SPEEDS } from '../case.js';
import { audio } from '../audio.js';
import { world } from '../world/index.js';
import { voice } from '../voice.js';
import { title } from '../data/story.js';

export const CREDIT = 'Made with Phaser 3, © Phaser Studio Inc. and contributors, three.js, © its authors, and PeerJS, © Michelle Bu and Eric Zhang. People based on Microsoft Rocketbox avatars, © Microsoft. All under the MIT licence. Voices made with Kokoro, © hexgrad, under the Apache 2.0 licence.';
const SPEED_NAMES = { slow: 'Slow', normal: 'Normal', fast: 'Fast', instant: 'At once' };

export function applySettings() {
  document.documentElement.classList.toggle('still', game.settings.reducedMotion);
  audio.setVolumes(game.settings);
  if (!game.settings.voice) voice.stop();
}

const change = patch => { game.setSettings(patch); applySettings(); };

export function settingsScreen() {
  const slider = (key, label) => {
    const level = v => (v > 0 ? `${Math.round(v * 100)}%` : 'Off');
    const out = h('output', {}, level(game.settings[key]));
    return h('label', { class: 'setting' }, h('span', {}, label), h('input', {
      type: 'range', min: 0, max: 100, step: 5, value: game.settings[key] * 100,
      oninput: e => { change({ [key]: e.target.value / 100 }); out.textContent = level(game.settings[key]); },
      onchange: () => { if (key === 'sound') audio.play('click'); if (key === 'voice') voice.say(title.tagline); },
    }), out);
  };
  const nearness = () => `${Math.round(world.nearness * 100)}%`, near = h('output', {}, nearness());
  const zoom = h('label', { class: 'setting' }, h('span', {}, 'Zoom'), h('input', { type: 'range', min: 0, max: 100, step: 5, value: world.nearness * 100, oninput: e => { world.nearness = e.target.value / 100; near.textContent = nearness(); } }), near);
  const toggle = (key, label, note) => h('label', { class: 'setting toggle' },
    h('span', {}, label, h('small', {}, note)),
    h('input', { type: 'checkbox', role: 'switch', checked: game.settings[key], onchange: e => change({ [key]: e.target.checked }) }), h('span', { class: 'switch', 'aria-hidden': 'true' }));
  const sample = h('p', { class: 'sample', 'aria-hidden': 'true' });
  const speeds = h('fieldset', { class: 'setting choices' }, h('legend', {}, 'Text speed'), h('div', { class: 'segments' }, TEXT_SPEEDS.map(speed => h('label', {},
    h('input', { type: 'radio', name: 'speed', value: speed, checked: game.settings.textSpeed === speed, onchange: () => { change({ textSpeed: speed }); typeInto(sample, 'Rain on black water.'); } }),
    h('span', {}, SPEED_NAMES[speed])))));

  return ask({
    label: 'Settings', kind: 'sheet', className: 'settings',
    build: () => [
      h('h2', {}, 'Settings'),
      slider('voice', 'Narrator and voices'), slider('sound', 'Sounds'), slider('music', 'Music'), zoom, h('p', { class: 'fine' }, 'You can also zoom with two fingers, the mouse wheel, or + and −.'), speeds, sample,
      toggle('reducedMotion', 'Reduce movement', 'No rain, drifting or typing text'),
      toggle('living', 'Living faces', 'Guests move as they talk'),
      toggle('tapToSeal', 'Tap twice instead of holding', 'For votes and for signing a charge'),
      toggle('noHurry', 'No time limits', 'The storm waits for you'),
      h('p', { class: 'fine' }, CREDIT),
    ],
  });
}
