import { COLORS, COLOR_NAMES, RECIPES } from '../core/catalog.js';
import { replacedAll } from '../core/kiln.js';
import { GLAZE } from '../scene/palette.js';
import { msg, t } from '../i18n.js';
import { h } from './dom.js';
import { effectPicture, faceCanvas } from './pictures.js';

// The six faces of a die as they are painted
export const facesOf = (die, size) => h('div.faces', {}, die.faces.map((value, i) => faceCanvas(value, { colors: die.colors, baked: die.baked, wild: die.wild.includes(i) }, size)));

export const colorsFor = (die) => COLORS.filter((c) => !die.colors.includes(c));

// Recipes on offer, and what the chosen one would do to the die in the kiln
export function kilnPanel({ run, die, recipe, color, result, onRecipe, onColor }) {
  const cards = run.shop.recipes.map((id) => h(`button.recipe${id === recipe ? '.on' : ''}`, { 'aria-pressed': String(id === recipe), onclick: () => onRecipe(id) },
    h('b', {}, RECIPES[id].name), effectPicture(id, 27)));

  let body;
  if (run.shop.baked) body = h('p.ask', {}, 'El horno vuelve a estar listo la próxima ronda');
  else if (!die) body = h('p.ask', {}, 'Toca un dado');
  else if (!result) body = h('p.ask', {}, 'A este dado ya no le hace nada');
  else {
    const lost = replacedAll(die, recipe);
    // Room for the notice
    const size = lost.length ? 30 : 34;
    const choose = recipe === 'dye' && result.colors.length === die.colors.length + 1 && result.colors.length < 5;
    body = h('div.change', {},
      choose && h('span', {}, 'Color'),
      choose && h('div.swatches', {}, colorsFor(die).map((c) => h(`button${c === color ? '.on' : ''}`, { 'aria-label': COLOR_NAMES[c], 'aria-pressed': String(c === color), style: `background:${GLAZE[c].body}`, onclick: () => onColor(c) }))),
      !choose && h('span', {}, 'Antes'),
      !choose && facesOf(die, size),
      h('span', {}, 'Después'), facesOf(result, size),
      lost.length > 0 && h('small.lost', {}, msg`Sustituye a ${lost.map((id) => t(RECIPES[id].name)).join(', ')}`));
  }
  return h('div.kiln', {}, h(`div.recipes${cards.length === 1 ? '.one' : ''}`, {}, cards), h('p.does', {}, RECIPES[recipe].text), h('div.stagebox', {}, body));
}
