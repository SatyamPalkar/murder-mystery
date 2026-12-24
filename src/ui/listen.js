// A button that reads something aloud, and stops again.
import { h, icon } from './dom.js';
import { voice } from '../voice.js';

/** `lines` as for voice.say(). `begin`: start reading straight away. Returns null if there is no voice to hear. */
export function listenButton(lines, { begin = true, label = 'Listen again', pause = 0 } = {}) {
  if (!voice.on || !voice.has(lines)) return null;
  const words = h('span'), el = h('button', { type: 'button', class: 'button quiet listen', onclick: () => (reading ? voice.stop() : read()) }, icon('voice'), words);
  let reading = false;
  const show = on => { reading = on; el.classList.toggle('reading', on); words.textContent = on ? 'Stop reading' : label; };
  async function read(options) {
    show(true);
    await voice.say(lines, options);
    show(false);
  }
  if (begin) read({ pause }); else show(false);
  return el;
}
