// The map of the manor. Rooms already seen can be walked to at once. Closes with the room to go to.
import { h, icon } from './dom.js';
import { ask } from './panels.js';
import { game } from '../case.js';
import { audio } from '../audio.js';

export function mapScreen() {
  audio.play('paper');
  const terrace = game.doors('garden').find(d => d.to === 'study').open;
  return ask({
    label: 'Map', kind: 'sheet', className: 'map',
    build: panel => {
      const room = ({ id, name }) => {
        const seen = game.visited.has(id), here = game.room === id;
        const people = seen ? game.story.guests.filter(g => game.guestRoom(g.id) === id).map(g => g.name.split(' ')[0]) : [];
        if (game.online) people.push(...game.ids.filter(i => i !== game.active && game.roomOf(i) === id).map(i => game.nameOf(i)));
        return h('button', {
          type: 'button', class: `map-room map-${id} ${here ? 'here' : ''} ${seen ? 'seen' : ''}`, disabled: !seen || here, 'data-focus': here,
          style: seen ? { 'background-image': `linear-gradient(rgba(8,13,26,.25), rgba(8,13,26,.82)), url(art/rooms/${id}.jpg)` } : {},
          onclick: () => panel.close(id),
        }, here && icon('lantern'), h('b', {}, name), h('span', {}, here ? 'You are here' : seen ? people.join(', ') : 'Not yet seen'));
      };
      return [
        h('h2', {}, 'Blackmere Manor'),
        h('div', { class: 'map-plan' },
          h('p', { class: 'map-floor upstairs' }, 'Upstairs'),
          game.story.rooms.map(room),
          ['stairs', 'west', 'east', 'south', 'garden-way'].map(w => h('i', { class: `way way-${w}`, 'aria-hidden': 'true' })),
          terrace && h('i', { class: 'way way-terrace', 'aria-hidden': 'true' }, h('span', {}, 'terrace'))),
        h('p', { class: 'fine' }, 'Choose a room you have seen to walk straight there.'),
      ];
    },
  });
}
