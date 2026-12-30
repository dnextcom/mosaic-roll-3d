import { RARITY, SPECIALS } from '../core/catalog.js';
import { paintFace } from '../scene/glaze.js';
import { portrait } from '../scene/portrait.js';
import { h, icon } from './dom.js';

export function faceCanvas(value, look, size) {
  const canvas = h('canvas', { width: 96, height: 96, style: `width:${size}px;height:${size}px` });
  paintFace(canvas.getContext('2d'), 0, 0, 96, value, look);
  return canvas;
}

export const rarity = (id) => h('i.rarity', { style: `--rarity:${RARITY[id].tone}` }, RARITY[id].name);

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

// ---- What a piece does, drawn: the dice before and after ----
// Rows of cells. '.' is empty, U the unique die (with its number, or the place of its face), and the rest a number, its colours and what it has been
// through: x grey, W any number, D double, G gold, N and C echoes, E eternal. A star marks what changes
const EFFECTS = {
  bud: [['. U1 .'], ['1x* U1 1x*']],
  matrix: [['5b U2 3c'], ['2b* U2 2c*']],
  glass: [['4b . 1c', '. U3 .', '6e . 2s'], ['4a* . 1a*', '. U3 .', '6a* . 2a*']],
  twin: [['1b U2 4b'], ['1b 2a* 3a* 4b']],
  steps: [['6c', 'U3', '1b'], ['2c*', 'U3', '4b*']],
  kiln: [['. 5bx .', '3cx U2 .'], ['. 5b* .', '3c* U2 .']],
  compass: [['. 4b .', '2c U3 5e'], '+30%'],
  invert: [['1b U4 5c'], ['6b* U4 2c*']],
  bridge: [['4b U1 4c'], ['4b U4* 4c'], '+20'],
  imprint: [['U1'], ['x2*']],
  colossus: [['U3'], '+30'],
  mult: [['U1'], '+25%'],
  pick: [['5bx U2 .'], ['.* U2 .'], '+25'],
  merchant: [['U3'], 'coin4'],
  brush: [['1cx U0 3e'], ['1bx* U0 3b*']],
  // Kiln
  double: [['5bD'], '+10'],
  gild: [['4bG'], 'coin3'],
  wild: [['4c 2bW 4e'], ['4c 4b* 4e']],
  dye: [['3b'], ['3bc*']],
  raise: [['2b'], ['5b*']],
  lower: [['5b'], ['2b*']],
  eternal: [['4b 6c'], ['4bx 6cE*']],
  // What they give in all, after counting twice
  numberEcho: [['4c 4bN'], '+12'],
  colorEcho: [['1b 3bC 6b'], '+80%'],
};
const LETTERS = { b: 'cobalt', c: 'clay', e: 'emerald', s: 'saffron' };

function token(text, id, size) {
  const marked = text.endsWith('*');
  const name = marked ? text.slice(0, -1) : text;
  let picture = null;
  if (name[0] === 'U') {
    const { faces, numeric } = SPECIALS[id];
    const face = numeric === false ? Number(name[1]) : Math.max(0, faces.indexOf(Number(name[1])));
    picture = portrait({ die: { special: id, face, value: numeric === false ? undefined : Number(name[1]), colors: [] } });
  }
  else if (name === 'x2') picture = h('b', {}, '×2');
  else if (name !== '.') {
    const has = (mark) => name.includes(mark);
    const colors = has('a') ? ['cobalt', 'saffron', 'emerald', 'clay', 'marble'] : [...name.slice(1)].filter((c) => LETTERS[c]).map((c) => LETTERS[c]);
    const baked = Object.fromEntries(Object.entries({ D: 'double', G: 'gild', N: 'numberEcho', C: 'colorEcho', E: 'eternal' }).filter(([mark]) => has(mark)).map(([, recipe]) => [recipe, 1]));
    picture = faceCanvas(Number(name[0]), { colors: colors.length ? colors : ['marble'], grey: has('x'), wild: has('W'), baked }, size);
  }
  return h(`span.token${marked ? '.new' : ''}${name === '.' ? '.hole' : ''}`, { style: `width:${size}px;height:${size}px` }, picture);
}

export function effectPicture(id, most = 28) {
  // Wide ones get smaller cells, to fit in the same room
  const wide = EFFECTS[id].filter((part) => typeof part !== 'string').reduce((n, rows) => n + rows[0].split(' ').length, 0);
  const size = Math.round(Math.min(most, (most * 4) / wide));
  const parts = EFFECTS[id].flatMap((part, i) => {
    if (typeof part === 'string') return h('span.gains', {}, part.split(' ').map((p) => (p.startsWith('coin') ? h('b.price', {}, `+${p.slice(4)}`) : h(`b${p.endsWith('%') ? '.mult' : ''}`, {}, p))));
    const rows = part.map((row) => row.split(' '));
    const grid = h('span.cells', { style: `grid-template-columns:repeat(${Math.max(...rows.map((r) => r.length))}, ${size}px)` }, rows.flat().map((t) => token(t, id, size)));
    return i ? [icon('right'), grid] : grid;
  });
  return h('div.effect', { 'aria-hidden': 'true' }, parts);
}
