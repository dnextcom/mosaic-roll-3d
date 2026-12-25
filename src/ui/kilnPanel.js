import { COLORS, COLOR_NAMES, RECIPES } from '../core/catalog.js';
import { replaced } from '../core/kiln.js';
import { paintFace } from '../scene/glaze.js';
import { GLAZE } from '../scene/palette.js';
import { h } from './dom.js';

export function faceCanvas(value, look, size) {
  const canvas = h('canvas', { width: 80, height: 80, style: `width:${size}px;height:${size}px` });
  paintFace(canvas.getContext('2d'), 0, 0, 80, value, look);
  return canvas;
}

// The six faces of a die as they are painted
export const facesOf = (die, size) => h('div.faces', {}, die.faces.map((value, i) => faceCanvas(value, { colors: die.colors, baked: die.baked, wild: die.wild.includes(i) }, size)));

// What each recipe does to a face, shown on a face
export function recipeSample(id, size) {
  const value = { raise: 6, lower: 1 }[id] ?? 4;
  return faceCanvas(value, { colors: id === 'dye' ? ['cobalt', 'clay'] : ['cobalt'], baked: { [id]: 1 }, wild: id === 'wild' }, size);
}

export const colorsFor = (die) => COLORS.filter((c) => !die.colors.includes(c));

// Recipes on offer, and what the chosen one would do to the die in the kiln
export function kilnPanel({ run, die, recipe, color, result, onRecipe, onColor }) {
  const cards = run.shop.recipes.map((id) => h(`button.recipe${id === recipe ? '.on' : ''}`, { 'aria-pressed': String(id === recipe), onclick: () => onRecipe(id) },
    recipeSample(id, 34), h('b', {}, RECIPES[id].name), h('small', {}, RECIPES[id].text)));

  let body;
  if (run.shop.baked) body = h('p.ask', {}, 'El horno vuelve a estar listo la próxima ronda');
  else if (!die) body = h('p.ask', {}, 'Toca un dado');
  else if (!result) body = h('p.ask', {}, 'A este dado ya no le hace nada');
  else {
    const lost = replaced(die, recipe);
    // Room for the notice
    const size = lost ? 30 : 36;
    const choose = recipe === 'dye' && result.colors.length === die.colors.length + 1 && result.colors.length < 5;
    body = h('div.change', {},
      choose && h('span', {}, 'Color'),
      choose && h('div.swatches', {}, colorsFor(die).map((c) => h(`button${c === color ? '.on' : ''}`, { 'aria-label': COLOR_NAMES[c], 'aria-pressed': String(c === color), style: `background:${GLAZE[c].body}`, onclick: () => onColor(c) }))),
      !choose && h('span', {}, 'Antes'),
      !choose && facesOf(die, size),
      h('span', {}, 'Después'), facesOf(result, size),
      lost && h('small.lost', {}, `Sustituye a ${RECIPES[lost].name}`));
  }
  return h('div.kiln', {}, h(`div.recipes${cards.length === 1 ? '.one' : ''}`, {}, cards), h('div.stagebox', {}, body));
}
