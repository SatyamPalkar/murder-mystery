// Puts the pieces together and looks after the loading screen.
import { bus } from './bus.js';
import { audio } from './audio.js';
import { voice } from './voice.js';
import { game } from './case.js';
import { boot, world } from './world/index.js';
import { startUI } from './ui/index.js';

const screen = document.getElementById('loading'), bar = screen.querySelector('i'), note = screen.querySelector('p');
bus.on('progress', value => { bar.style.transform = `scaleX(${value})`; });

for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => audio.unlock(), { capture: true });
window.__game = { game, world, audio, voice, bus };

try {
  startUI();
  await boot();
  screen.classList.add('gone'); setTimeout(() => screen.remove(), 900);
} catch (error) {
  console.error(error);
  note.textContent = 'The house would not open. Check the connection, then reload the page.';
}
