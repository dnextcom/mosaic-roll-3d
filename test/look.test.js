import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_COLORS, BAGS, BOSSES, CELLS, COLORS, COLOR_NAMES, COMBOS, LEVELS, RECIPES, SPECIALS, TILES, comboText, percent } from '../src/core/catalog.js';
import { GLAZE, greyPips } from '../src/scene/palette.js';

// Distance between two colours as the eye sees it (OKLab)
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (a, b) => 100 * Math.hypot(...lab(GLAZE[a].body).map((v, i) => v - lab(GLAZE[b].body)[i]));

describe('colores de los dados', () => {
  test('el azul y el verde se distinguen de lejos, y los demás también', () => {
    assert.ok(apart('cobalt', 'emerald') > 25);
    for (const a of ALL_COLORS) for (const b of ALL_COLORS) if (a < b) assert.ok(apart(a, b) > 15, `${a} y ${b}: ${apart(a, b)}`);
  });
  test('un dado gris recuerda sus colores en los puntos', () => {
    assert.deepEqual(greyPips(['clay'], 3), Array(3).fill([GLAZE.clay.body]));
    assert.deepEqual(greyPips(['cobalt', 'clay'], 2), [[GLAZE.cobalt.body], [GLAZE.clay.body]]);
    // A single pip has to show both
    assert.deepEqual(greyPips(['cobalt', 'clay'], 1), [[GLAZE.cobalt.body, GLAZE.clay.body]]);
    for (let value = 1; value <= 6; value++) assert.equal(new Set(greyPips(ALL_COLORS, value).flat()).size, COLORS.length);
  });
});

describe('textos', () => {
  const texts = [BAGS, BOSSES, CELLS, COMBOS, LEVELS, RECIPES, SPECIALS, TILES].flatMap((list) => Object.values(list)).flatMap(({ name, text = '' }) => [name, text]);
  test('lo que multiplica se dice en porcentajes', () => {
    assert.equal(percent(0.34), '34%');
    assert.equal(percent(0.07 * 2), '14%');
    assert.equal(comboText('mono', 0.4), '+40%');
    assert.equal(comboText('pair', 6), '+6');
    for (const text of texts) assert.doesNotMatch(text, /×/);
  });
  test('los dados se llaman por su color, sin materiales', () => {
    assert.deepEqual(COLOR_NAMES, { cobalt: 'azul', saffron: 'amarillo', emerald: 'verde', clay: 'rojo', marble: 'blanco' });
    for (const text of texts) assert.doesNotMatch(text, /azafr|esmerald|terracota|cobalto|mármol/i);
  });
});
