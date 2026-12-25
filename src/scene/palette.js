import { COLORS } from '../core/catalog.js';

// Glazes of the dice, told apart by hue and also by how light they are: on a multicolour die they touch each other
export const GLAZE = {
  cobalt: { body: '#1f4a9e', pip: '#f1e7d0' },
  saffron: { body: '#d9a033', pip: '#3a2417' },
  emerald: { body: '#467d30', pip: '#f1e7d0' },
  clay: { body: '#8f2d1f', pip: '#f1e7d0' },
  marble: { body: '#dbd5c9', pip: '#2b2a2e' },
};

// A fired die goes grey, but its pips remember its glaze. Returns the tones of each pip:
// with more colours than pips, a pip is shared out among several
export function greyPips(colors, value) {
  const tones = (colors.length > COLORS.length ? COLORS : colors).map((c) => GLAZE[c].body);
  if (value < tones.length) return Array(value).fill(tones);
  return Array.from({ length: value }, (_, i) => [tones[i % tones.length]]);
}
