// The place where people speak: a large portrait, a name, and a line that types itself out.
// Used by conversations, staged moments and endings.
import { h } from './dom.js';
import { typeInto } from './typing.js';
import { portrait, preloadPortraits, expectGuest } from './portrait.js';
import { game } from '../case.js';
import { voice } from '../voice.js';

export function createStage() {
  const cast = h('div', { class: 'stage-cast' });
  const name = h('p', { class: 'stage-name' });
  const text = h('p', { class: 'stage-text', 'aria-live': 'polite' });
  const more = h('button', { type: 'button', class: 'stage-more', 'data-focus': true, 'aria-label': 'Continue' }, h('span', { 'aria-hidden': 'true' }, 'Continue'));
  const box = h('div', { class: 'stage-box' }, name, text, more);
  const el = h('div', { class: 'stage' }, cast, box);
  let shown = null, typing = null, advance = null;

  /** `of`: a line about what somebody in view is doing, so their face goes with it. */
  function bring(speaker, expr, of) {
    if (!speaker) { if (of && shown?.id === of) shown.mood(expr); else cast.classList.add('narrating'); shown?.talk(false); return; }
    cast.classList.remove('narrating');
    if (shown?.id === speaker) { shown.mood(expr); return; }
    const old = shown?.el;
    shown = portrait(speaker, expr);
    old?.remove();
    cast.append(shown.el);
  }

  function tap() {
    if (typing && !typing.finished) typing.finish();
    else advance?.();
  }
  el.addEventListener('click', e => { if (more.contains(e.target) || !e.target.closest('button')) tap(); });

  return {
    el,
    /** Puts someone in view before they speak. */
    bring,
    /** Says one line. Resolves when the player moves on, or as soon as it is typed if `hold` is true. `before`: what the narrator says first. */
    async say({ speaker, of, expr = 'calm', text: words }, { hold = false, before = [] } = {}) {
      bring(speaker, expr, of);
      name.textContent = speaker ? game.nameOf(speaker) : '';
      box.classList.toggle('narration', !speaker);
      more.hidden = false;
      if (!hold || !el.contains(document.activeElement)) more.focus({ preventScroll: true });
      const face = speaker && shown, line = { speaker, text: words }, aloud = voice.on && voice.has(line);
      voice.say([before, line].flat(), { onLine: (who, level, clock) => (who === speaker ? face?.listen(level, clock, { text: words, expr }) : face?.listen(null)), onEnd: () => face?.listen(null) });
      typing = typeInto(text, words, aloud ? {} : { onStart: () => face?.talk(true, { text: words, expr }), onStop: () => face?.talk(false), onLetter: c => face?.letter(c) });
      box.classList.add('typing');
      await typing.done;
      box.classList.remove('typing');
      if (hold) { more.hidden = true; return; }
      await new Promise(resolve => { advance = resolve; });
      advance = null;
    },
  };
}

/** Plays a list of lines from the story, one tap at a time. */
export async function playBeats(stage, beats) {
  for (const id of new Set(beats.map(b => b.speaker).filter(Boolean))) { preloadPortraits(id, [...new Set(beats.filter(b => b.speaker === id).map(b => b.expr))]); expectGuest(id); }
  for (const [i, beat] of beats.entries()) {
    voice.ready(beat, beats[i + 1]);
    await stage.say(beat);
  }
}
