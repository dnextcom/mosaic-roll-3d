// Painted frames for the cards of the interface, stretched by CSS from their corners. Run with: node assets/ui/build.mjs
import { writeFileSync } from 'node:fs';
import { P, wash, begin, finish, rnd, at, ring, corners, brush, leaf, disc, dots, stroke } from '../tiles/kit.mjs';

const { glaze, cobalt, clay, saffron, olive } = P;
const pale = wash(cobalt, 0.45);

// A line drawn by hand round the tile, `inset` from its side. It only wobbles near the corners: the rest is stretched
function around(inset, w, c, from = 0) {
  const a = 256 - inset;
  const side = [[-a + from, -a], [-a + from + 40, -a + rnd(-1.5, 1.5)], [-90, -a], [90, -a], [a - from - 40, -a + rnd(-1.5, 1.5)], [a - from, -a]];
  return [0, 90, 180, 270].map((r) => at(brush(side, w, c, { n: 12 }), 0, 0, r)).join('');
}
const FRAMES = {
  // The big one: two lines, and a sprig with a bud in every corner
  plate() {
    const sprig = leaf(78, 32, cobalt, { bend: 6 }) + [38, -38].map((a) => at(leaf(58, 22, pale, { bend: a / 8 }), 0, 0, a)).join('') + disc(11, clay);
    return around(24, 15, cobalt, 0) + around(47, 5, cobalt, 74)
      + corners(at(sprig, 54, 54, 135) + dots([[58, 122], [122, 58]], 7, saffron));
  },
  // The small one: a single line that steps back in every corner to leave room for a dot
  chip() {
    const a = 216, r = 50;
    const line = `M${r - a} ${-a}H${a - r}A${r} ${r} 0 0 0 ${a} ${r - a}V${a - r}A${r} ${r} 0 0 0 ${a - r} ${a}H${r - a}A${r} ${r} 0 0 0 ${-a} ${a - r}V${r - a}A${r} ${r} 0 0 0 ${r - a} ${-a}z`;
    return stroke(line, cobalt, 15) + corners(disc(15, clay, null, 0, 38, 38));
  },
  // Strip of flowers that goes on by itself to both sides
  strip() {
    const flower = ring(8, leaf(104, 46, cobalt, { shape: 'petal' })) + disc(26, saffron) + disc(10, glaze);
    const half = ring(4, leaf(66, 30, clay, { shape: 'petal' })) + disc(14, glaze);
    const vine = brush([[-256, 0], [-190, -46], [-110, -20]], 11, olive, { n: 8 }) + brush([[256, 0], [190, 46], [110, 20]], 11, olive, { n: 8 });
    return vine + at(half, -256, 0) + at(half, 256, 0) + flower;
  },
};
for (const [name, draw] of Object.entries(FRAMES)) {
  begin(name);
  let svg = finish(draw());
  if (name === 'strip') svg = svg.replace('height="512" viewBox="0 0 512 512"', 'height="256" viewBox="0 128 512 256"');
  writeFileSync(new URL(`./${name}.svg`, import.meta.url), svg);
}
