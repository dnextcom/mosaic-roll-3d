import { ALL_COLORS, COLORS, MAX_FACE } from './catalog.js';
import { shuffle } from './rng.js';

const TWICE = ['wild', 'dye'];
export const isRainbow = (die) => die.colors.length === ALL_COLORS.length;

export function accepts(die, recipe, color) {
  const times = die.baked[recipe] ?? 0;
  if (times >= (TWICE.includes(recipe) ? 2 : 1)) return false;
  if (recipe === 'raise') return die.faces.some((f) => f < MAX_FACE);
  if (recipe === 'lower') return die.faces.some((f) => f > 1);
  // The first time it needs a colour the die does not have
  if (recipe === 'dye' && !times) return COLORS.includes(color) && !die.colors.includes(color);
  return true;
}

// A new die with the recipe done. The seed decides the faces of a wild one, so a trial shows what will come out
export function enchant(die, recipe, color, seed) {
  if (!accepts(die, recipe, color)) return null;
  const times = (die.baked[recipe] ?? 0) + 1;
  const result = { ...die, baked: { ...die.baked, [recipe]: times } };
  if (recipe === 'raise') result.faces = die.faces.map((f) => Math.min(MAX_FACE, f + 2));
  if (recipe === 'lower') result.faces = die.faces.map((f) => Math.max(1, f - 2));
  if (recipe === 'dye') result.colors = times > 1 ? [...ALL_COLORS] : [...die.colors, color];
  if (recipe === 'wild') {
    const faces = [0, 1, 2, 3, 4, 5];
    result.wild = times > 1 ? faces : shuffle({ rng: seed }, [...faces]).slice(0, 3).sort();
  }
  return result;
}
