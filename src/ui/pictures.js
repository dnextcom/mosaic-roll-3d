import { faceCanvas } from './kilnPanel.js';
import { h } from './dom.js';

// The dice of a combo, side by side as they have to be played
const DRAWN = {
  line: '3n 5n 2n', pair: '5b 5b', trio: '4b 4b 4b', quartet: '6b 6b 6b 6b', straight: '1b 2b 3b', longStraight: '1b 2b 3b 4b',
  mono: '5c 2c 6c', rainbow: '5b 2c 6e', panel: '4n 1n 6n 2n 5n 3n',
};
const TONES = { b: 'cobalt', c: 'clay', e: 'emerald', n: 'marble' };
export function comboPicture(id, size = 24) {
  const dice = DRAWN[id].split(' ');
  return h(`div.dice${id === 'panel' ? '.panel' : ''}`, {}, dice.map((d) => faceCanvas(Number(d[0]), { colors: [TONES[d[1]]] }, id === 'panel' ? size - 4 : size)));
}
