// Emblem of each boss, on a dark tile. Run with: node assets/bosses/build.mjs
import { writeFileSync } from 'node:fs';
import { P, mix, begin, finish, def, clip, at, use, ring, corners, poly, line, fill, stroke, leaf, disc, hoop, dots, rect, ground, numeral, die } from '../tiles/kit.mjs';

const { glaze, cobalt, deep, clay, saffron, brown } = P;
const night = mix(brown, '#1a0d0c', 0.45), blood = mix(clay, '#7d1713', 0.45), old = mix(saffron, brown, 0.5);
const STONE = '#a39c92';

// The same frame for all of them, so that a boss is told at a glance from everything else
function tile(content) {
  const thorn = def(leaf(70, 24, blood, { shape: 'drop', y: 172 }));
  return ground(night, { tone: '#000000', o: 0.3 }) + Array.from({ length: 16 }, (_, i) => use(thorn, 0, 0, i * 22.5)).join('')
    + corners(disc(58, saffron) + disc(50, blood) + ring(8, leaf(42, 20, saffron, { shape: 'petal' })))
    + disc(186, saffron, old, 6) + disc(174, blood) + hoop(160, 4, saffron) + content;
}
const crossed = (r = 128, w = 26) => stroke(`M${-r}${-r}L${r} ${r}M${r}${-r}L${-r} ${r}`, night, w + 14, ' stroke-linecap="round"') + stroke(`M${-r}${-r}L${r} ${r}M${r}${-r}L${-r} ${r}`, saffron, w, ' stroke-linecap="round"');
const glassOf = (sand) => {
  const outline = 'M-70-116H70C70-54 16-26 8 0C16 26 70 54 70 116H-70C-70 54-16 26-8 0C-16-26-70-54-70-116z';
  return fill(outline, mix(glaze, cobalt, 0.2)) + sand + stroke(outline, night, 9) + [-124, 124].map((y) => fill(rect(-92, y - 14, 184, 28), saffron) + stroke(rect(-92, y - 14, 184, 28), night, 6)).join('');
};

const ART = {
  broken() {
    const cracks = [[[0, -8], [-34, -52], [-20, -96], [-58, -130]], [[0, -8], [52, -34], [84, -88], [128, -96]], [[0, -8], [30, 44], [14, 92], [52, 132]], [[0, -8], [-50, 26], [-88, 22], [-130, 62]], [[-34, -52], [-90, -50], [-130, -84]], [[30, 44], [88, 52], [130, 30]]];
    return tile(fill(rect(-122, -122, 244, 244), night) + `<g clip-path="url(#${clip(rect(-110, -110, 220, 220))})">${fill(rect(-110, -110, 220, 220), glaze)}${cracks.map((c) => stroke(line(c), night, 17, ' stroke-linejoin="round"')).join('')}${fill(poly([[0, -8], [-34, -52], [10, -60], [52, -34], [30, 44], [-50, 26]]), night)}</g>`);
  },
  dull: () => tile(['emerald', 'emerald', 'emerald'].map((was, i) => die([2, 6, 3][i], was, (i - 1) * 96, 0, 96)).join('') + crossed(104, 18)),
  stuck() {
    const blade = fill('M-17-26H17L26 92L8 78L-4 104L-26 88z', mix(glaze, deep, 0.35)) + fill(rect(-20, -44, 40, 22), saffron) + fill('M-15-138Q0-150 15-138L20-44H-20z', clay);
    return tile(at(stroke('M-17-26H17L26 92L8 78L-4 104L-26 88zM-15-138Q0-150 15-138L20-44H-20z', night, 16) + blade, 0, 12, 34, 1.05) + dots([[70, 92], [96, 62], [58, 122, 0.7]], 9, glaze));
  },
  short: () => tile(glassOf(fill('M-62 108H62C50 72 14 60 0 44C-14 60-50 72-62 108z', saffron) + stroke('M0-6V60', saffron, 6)) + numeral(1, 98, -72, 84, glaze, night, 9) + fill(rect(34, -78, 34, 13), glaze) + stroke(rect(34, -78, 34, 13), night, 5)),
  noPairs: () => tile(die(4, 'cobalt', -62, 0, 116) + die(4, 'clay', 62, 0, 116) + crossed(112, 20)),
  eclipse: () => tile(ring(16, leaf(70, 24, saffron, { shape: 'drop', y: 84 })) + disc(96, saffron, old, 5) + disc(82, night, null, 0, 16, -8) + die(5, 'grey', 16, -8, 84, { was: 'cobalt' })),
  few: () => tile([[-66, -52], [66, -52], [-66, 62]].map(([x, y], i) => die([5, 2, 3][i], ['cobalt', 'saffron', 'emerald'][i], x, y, 104)).join('') + stroke('M34 10H98Q118 10 118 30V94Q118 114 98 114H34Q14 114 14 94V30Q14 10 34 10z', glaze, 7, ' stroke-dasharray="15 12"')),
  balance() {
    const pan = def(fill('M-62 0H62Q50 40 0 40T-62 0z', saffron) + stroke('M-62 0H62Q50 40 0 40T-62 0zM-52 0L0-74L52 0', night, 6));
    return tile(fill(rect(-9, -104, 18, 204), saffron) + fill('M-58 112Q0 84 58 112V124H-58z', saffron) + at(fill(rect(-112, -10, 224, 18), saffron), 0, -92, -12) + use(pan, -106, 8) + use(pan, 106, -36) + numeral(3, -106, -20, 58, glaze, night, 6) + numeral(2, 106, -64, 58, glaze, night, 6) + disc(17, glaze, night, 5, 0, -92));
  },
  slumber() {
    const z = (x, y, s) => { const d = `M${x} ${y}H${x + s}L${x} ${y + s}H${x + s}`; return stroke(d, night, s * 0.46, ' stroke-linejoin="round" stroke-linecap="round"') + stroke(d, glaze, s * 0.22, ' stroke-linejoin="round" stroke-linecap="round"'); };
    return tile(at(fill(rect(-78, -78, 156, 156), night) + fill(rect(-69, -69, 138, 138), STONE) + ring(8, leaf(56, 26, mix(STONE, brown, 0.35), { shape: 'petal' })) + disc(14, night), -26, 40, -9) + z(14, -78, 42) + z(68, -122, 32) + z(-22, -112, 24));
  },
  toll: () => tile(die(6, 'clay', -48, -34, 124) + disc(66, saffron, night, 8, 54, 52) + at(hoop(50, 5, old), 54, 52) + numeral(1, 64, 52, 58, night) + fill(rect(16, 47, 24, 10), night)),
};
for (const [id, draw] of Object.entries(ART)) {
  begin(`boss-${id}`);
  writeFileSync(new URL(`./${id}.svg`, import.meta.url), finish(draw()));
}
