import { ALL_COLORS, CARVE, COLORS, MAX_FACE } from './catalog.js';
import { shuffle } from './rng.js';

const TWICE = ['wild', 'dye'];
// Recipes that a die cannot have at once
const RIVALS = {
  numberEcho: ['colorEcho'],
  colorEcho: ['numberEcho'],
  double: ['wild', 'eternal'],
  wild: ['double'],
  eternal: ['double'],
};

// The improvements that this recipe would take away from the die
export const replacedAll = (die, recipe) => (RIVALS[recipe] ?? []).filter((id) => die.baked[id]);
export const replaced = (die, recipe) => replacedAll(die, recipe)[0] ?? null;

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
  const lost = replacedAll(die, recipe);
  for (const id of lost) delete result.baked[id];
  if (lost.includes('wild')) result.wild = [];
  if (recipe === 'raise') result.faces = die.faces.map((f) => Math.min(MAX_FACE, f + CARVE));
  if (recipe === 'lower') result.faces = die.faces.map((f) => Math.max(1, f - CARVE));
  if (recipe === 'dye') result.colors = times > 1 ? [...ALL_COLORS] : [...die.colors, color];
  if (recipe === 'wild') {
    const faces = [0, 1, 2, 3, 4, 5];
    result.wild = times > 1 ? faces : shuffle({ rng: seed }, [...faces]).slice(0, 3).sort();
  }
  return result;
}
