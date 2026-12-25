// Generates every azulejo of the game. Run with: node assets/tiles/build.mjs
import { writeFileSync } from 'node:fs';
import {
  P, mix, wash, begin, finish, rnd, def, clip, at, use, ring, mirror, corners, spline, spiral, poly, line, fill, stroke,
  ribbon, brush, smooth, leaf, leafPath, acanthus as acanthusLeaf, disc, hoop, dots, specks, star, OCT, rect, ground, white, lace, numeral, die,
} from './kit.mjs';

const { glaze, cobalt, deep, clay, olive, saffron, brown, green, emerald } = P;
// Gold comes in three strengths: old for its edges, saffron for its body, lit for its sparks
const old = mix(saffron, brown, 0.5), lit = mix(saffron, glaze, 0.5);
const QUARTERS = [0, 90, 180, 270];
const FOUR = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

// Quarter rosette used on many corners
const fan = (r, c, edge, heart, n = 8) =>
  disc(r, glaze, edge, 7) + ring(n, leaf(r * 0.8, r * 0.52, c, { shape: 'petal' }), 0, 180 / n) + disc(r * 0.26, heart, edge, 4);
// Any outline inked first and washed in slightly off its place, so the line swells on one side
const inked = (d, c, edge, w) => { const id = def(`<path d="${d}"/>`); return `<use href="#${id}" fill="${edge}" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"/><use href="#${id}" fill="${c}" transform="translate(${w * 0.2} ${w * 0.16})"/>`; };
const octagram = (r, c) => fill(poly(star(8, r, r * OCT)), c);
// Outline symmetrical about the vertical axis, given its right side
const turned = (side, k = 0) => {
  const r = side.map(([x, y]) => [x + k, y]), l = r.map(([x, y]) => [-x, y]).reverse();
  return `M${r[0].join(' ')}${smooth(r)}L${l[0].join(' ')}${smooth(l)}z`;
};
// Mason's chisel, blade down, centred on the origin and 440 long
const chiselTool = ({ wood, band, steel, bevel, edge, gap }) => {
  const handle = [[10, -224], [19, -219], [23, -200], [23, -176], [19, -146], [16, -120], [18, -96], [15, -76], [15, -66]];
  const blade = [[8, -62], [7, 0], [8, 70], [12, 130], [20, 186], [23, 218]];
  const body = (k, c, w) => fill(turned(handle, k) + turned(blade, k) + rect(-18 - k, -80 - k, 36 + 2 * k, 22 + 2 * k), c, ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`);
  return body(9, gap, 7) + body(1, edge, 7) + fill(turned(handle), wood) + fill(turned(blade), steel)
    + fill(rect(-18, -80, 36, 22) + rect(-23, -196, 46, 7) + rect(-21, -182, 42, 5), band) + fill('M-20 186h40l3 32h-46z', bevel)
    + brush([[0, -48], [0, 40], [0, 180]], 5, bevel, { n: 3 });
};
// Branch of laurel bent along a circle, from the bottom up its right side
const laurel = (r, size, stem, angles, a, b) => {
  const spot = (q) => [r * Math.sin((q * Math.PI) / 180), r * Math.cos((q * Math.PI) / 180)];
  const twig = def(at(leaf(size, size * 0.39, a, { bend: 5 }), 0, 0, 30) + at(leaf(size * 0.86, size * 0.34, b, { bend: -5 }), 0, 0, -32));
  const from = angles[0] - 6, to = angles[angles.length - 1] + 20;
  return brush([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => spot(from + (to - from) * t)), stem, a, { n: 14 }) + angles.map((q) => use(twig, ...spot(q), 90 - q)).join('');
};

const ART = {
  // --- common ---------------------------------------------------------------

  // Guild badge: a second chisel crossed over the first inside a laurel wreath
  chisel() {
    const pale = wash(cobalt, 0.45);
    const tool = def(chiselTool({ wood: clay, band: saffron, steel: cobalt, bevel: pale, edge: deep, gap: glaze }));
    return white() + corners(fan(62, pale, cobalt, clay)) + mirror(laurel(170, 56, 8, [10, 28, 46, 64, 82, 100, 118, 136, 154], cobalt, pale))
      + disc(9, clay, null, 0, 0, 170) + use(tool, 0, 0, 45) + use(tool, 0, 0, -45);
  },
  // A struck coin with the chisel for an emblem, more gold in every corner
  midas() {
    const dark = mix(saffron, brown, 0.78);
    const small = disc(100, saffron, old, 6) + ring(24, disc(4, dark, null, 0, 0, -84)) + hoop(70, 4, dark) + octagram(54, dark) + octagram(28, saffron);
    const drops = def(leaf(38, 18, saffron, { shape: 'drop', y: 211 }) + dots([[-24, -222], [24, -222]], 6, saffron));
    return ground(brown, { tone: clay, o: 0.25 }) + corners(small) + QUARTERS.map((r) => use(drops, 0, 0, r)).join('')
      + disc(200, saffron, old, 7) + ring(44, disc(5, dark, null, 0, 0, -180)) + hoop(164, 5, dark) + mirror(laurel(112, 46, 7, [22, 47, 72, 97, 122], dark, dark))
      + at(chiselTool({ wood: dark, band: saffron, steel: dark, bevel: mix(saffron, glaze, 0.6), edge: dark, gap: saffron }), 0, 0, 0, 0.7);
  },
  // The figure of a house number one, wreathed in roses
  aces() {
    const petal = leaf(178, 172, clay, { shape: 'petal', edge: brown, lw: 6, n: 8 }) + leaf(104, 74, wash(clay, 0.55), { shape: 'petal', y: 22 });
    const rose = def(ring(5, leaf(236, 74, olive, { edge: brown, vein: brown, vw: 7 }), 0, 36) + ring(5, petal) + disc(46, saffron, brown, 7) + disc(17, brown));
    return white() + mirror(laurel(196, 58, 9, [52, 68, 84, 100, 116, 132, 148], olive, mix(olive, glaze, 0.35)))
      + [[-150, 172, 0.34], [150, 172, 0.34], [0, 200, 0.4]].map(([x, y, k]) => use(rose, x, y, 0, k)).join('') + numeral(1, 0, -24, 290, cobalt, glaze, 14)
      + corners(brush([[0, 62], [44, 52], [62, 0]], 10, cobalt) + at(leaf(52, 24, wash(cobalt, 0.35), { edge: cobalt, lw: 3 }), 34, 34, 135) + dots([[78, 14], [14, 78]], 6, cobalt));
  },
  // A six in the heart of a sixfold flower
  sixes() {
    const R = 214, hex = (r, rot) => poly(star(3, r, r, rot));
    return white() + corners(fan(78, saffron, deep, clay, 6)) + fill(hex(250, 30), saffron) + fill(hex(236, 30), glaze) + fill(hex(226, 30), deep)
      + ring(6, leaf(R - 20, 82, glaze) + leaf(150, 44, saffron, { y: 18 }) + leaf(100, 10, deep, { y: 44 }))
      + ring(6, leaf(74, 34, wash(cobalt, 0.35), { y: 84, shape: 'petal' }) + disc(9, glaze, null, 0, 0, -74), 0, 30)
      + hoop(R - 14, 6, glaze) + disc(124, glaze, deep, 7) + hoop(110, 4, saffron) + numeral(6, 0, 0, 176, clay);
  },
  // Four dice thrown at once from the same hand
  fourfold() {
    const pale = wash(cobalt, 0.78);
    const g = brush([[0, 0], [-10, -60], [30, -140], [110, -186], [186, -160], [204, -96], [160, -62], [118, -86], [128, -124], [156, -120]], 44, cobalt, { n: 22, tail: true })
      + brush([[-18, -40], [-26, -120], [20, -200], [110, -238], [230, -226]], 15, green, { n: 9 })
      + brush([[-50, -80], [-60, -160], [-20, -236], [20, -270]], 11, green, { n: 7 }) + brush([[60, -110], [100, -146], [150, -144]], 11, glaze, { n: 5 }) + dots([[52, -72], [76, -58], [98, -40, 0.7]], 9, green);
    return ground(pale, { tone: glaze, o: 0.6 }) + ring(4, g) + disc(92, glaze, cobalt, 8) + numeral(4, 0, 0, 122, clay)
      + [[-1, -1, 3, 'saffron'], [1, -1, 5, 'clay'], [1, 1, 2, 'emerald'], [-1, 1, 6, 'saffron']].map(([x, y, v, c], i) => die(v, c, x * 168, y * 168, 118, { r: [-9, 7, -6, 10][i] })).join('');
  },

  // --- uncommon -------------------------------------------------------------

  // Plaster carved in a single tone: the three lowest figures between two garlands
  lowRelief() {
    const base = mix(mix(glaze, saffron, 0.24), brown, 0.12), low = mix(base, brown, 0.34), high = mix(glaze, saffron, 0.07), o = { edge: low, lw: 5 };
    const flower = def(ring(8, leaf(62, 36, high, { shape: 'petal', ...o })) + disc(17, high, low, 5) + disc(6, low));
    const wing = def(leaf(150, 58, high, { bend: 30, y: 44, ...o }) + leaf(112, 40, high, { bend: -20, y: 40, ...o }));
    const garland = def(use(wing, 0, 0, 82) + use(wing, 0, 0, -82, -1, 1) + use(flower));
    return ground(base, { tone: low, o: 0.16 }) + fill('M-256-256H256V256H-256zM-242-242V242H242V-242z', high) + stroke('M-242-242H242V242H-242z', low, 5)
      + stroke('M-216-104H216M-216 104H216', low, 5) + use(garland, 0, -170) + use(garland, 0, 170, 180)
      + [1, 2, 3].map((n) => numeral(n, (n - 2) * 146, 0, 158, high, mix(low, brown, 0.45), 8)).join('');
  },
  // Arcade whose middle column is made of equal dice
  colonnade() {
    const p = 170.667, arch = [];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (i / 7), b = Math.PI * ((i + 1) / 7), q = (r, t) => [-r * Math.cos(t), -r * Math.sin(t)];
      if (i % 2 === 0) arch.push(poly([q(56, a), q(88, a), q(88, b), q(56, b)]));
    }
    const A = def(fill('M-88 0a88 88 0 0 1 176 0z', glaze) + fill(arch.join(''), clay) + fill('M-56 0a56 56 0 0 1 112 0V330H-56z', cobalt)
      + leaf(250, 9, wash(cobalt, 0.5), { y: -330 }) + at(leaf(60, 32, wash(cobalt, 0.5)), 0, 30));
    let twist = '';
    for (let y = -70; y < 190; y += 34) twist += brush([[-20, y + 24], [0, y + 14], [20, y - 8]], 12, clay, { n: 3 });
    const C = def(fill(rect(-22, -86, 44, 288), glaze) + twist + fill('M-40-116H40L26-84H-26z', saffron) + fill(rect(-42, -124, 84, 9), brown) + fill(rect(-27, -86, 54, 8), brown)
      + fill(rect(-30, 194, 60, 14), saffron) + fill(rect(-42, 208, 84, 16), brown));
    let s = ground(wash(clay, 0.75), { tone: clay, o: 0.15 }) + fill(rect(-256, -256, 512, 22), clay) + fill(rect(-256, -228, 512, 6), brown);
    for (const x of [-1.5, -0.5, 0.5, 1.5]) s += use(A, x * p, -122);
    s += fill(rect(-256, 222, 512, 34), clay) + fill(rect(-256, 230, 512, 5), glaze);
    for (const x of [-1, 1]) s += use(C, x * p, 0);
    return s + fill('M-62-132H62L48-108H-48z', saffron) + fill(rect(-64, -142, 128, 11), brown) + [-52, 56, 164].map((y) => die(5, 'saffron', 0, y, 100)).join('');
  },
  // Three steps of a stairway climbing over a great acanthus leaf
  acanthus() {
    const dark = mix(olive, deep, 0.7), mid = mix(olive, glaze, 0.26), shade = mix(glaze, brown, 0.22);
    const { d, veins } = acanthusLeaf(spline([[0, 200], [0, 100], [0, 0], [0, -110], [0, -188]], 12), [184, 202, 198, 171, 122], 0.45);
    const half = `<path d="${d}" fill="${mid}" stroke="${dark}" stroke-width="7" stroke-linejoin="round"/>` + veins.map((v) => brush(v, 6, dark, { n: 4 })).join('');
    const step = (n) => {
      const x = (n - 2) * 160 - 80, y = 168 - n * 122;
      return fill(rect(x, y, 160, 460), glaze) + fill(rect(x + 142, y, 18, 460), shade) + fill(rect(x - 9, y - 4, 172, 20), clay) + fill(rect(x - 9, y + 16, 172, 5), brown) + numeral(n, x + 74, y + 84, 104, dark);
    };
    return ground(olive, { tone: dark, o: 0.3 }) + at(mirror(half) + brush([[0, 262], [0, 0], [0, -178]], 20, dark, { tail: true }), -26, -22, -9, 1.12) + step(1) + step(2) + step(3)
      + stroke('M-240 262V46H-80V-76H80V-198H243V262', brown, 5);
  },
  // Two pairs of equal dice, each pair held by linked rings
  doublePair() {
    const r = 95, c = 72, y = Math.sqrt(r * r - c * c);
    const circle = (x) => `M${x - r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
    const pt = (a) => `${(-c + r * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`, arc = (a, b) => `M${pt(a)}A${r} ${r} 0 0 1 ${pt(b)}`;
    // A bead every ten degrees, so those of the crossing arc fall on the ones below
    const pairOf = (ink) => {
      const band = (gap, d) => stroke(gap, glaze, 41) + stroke(d, ink, 31) + stroke(d, glaze, 8, ' stroke-linecap="round" stroke-dasharray="0 16.58"');
      const [value, color] = ink === cobalt ? [5, 'cobalt'] : [2, 'clay'];
      return disc(r, wash(ink, 0.72), null, 0, -c, 0) + disc(r, wash(ink, 0.72), null, 0, c, 0) + die(value, color, -c - 15, 0, 90) + die(value, color, c + 15, 0, 90) + band(circle(-c), circle(-c)) + band(circle(c), circle(c)) + band(arc(-61, -20), arc(-70, -10))
        + leaf(2 * y - 44, 2 * (r - c) - 14, saffron, { y: 22 - y, edge: ink, lw: 3 });
    };
    const bud = def(leaf(52, 22, cobalt) + [48, -48].map((a) => at(leaf(42, 17, wash(cobalt, 0.35)), 0, 0, a)).join(''));
    return white() + corners(fan(58, wash(cobalt, 0.35), cobalt, clay)) + at(pairOf(cobalt), 0, -121) + at(pairOf(clay), 0, 121)
      + use(bud, 252, 0, -90) + use(bud, -252, 0, 90) + ring(4, leaf(20, 14, saffron));
  },
  // A die on every corner; the middle stays bare
  corners() {
    const dark = mix(green, deep, 0.45);
    const rose = disc(168, glaze) + disc(154, dark) + ring(12, leaf(104, 46, glaze, { shape: 'petal', y: 40 })) + ring(12, disc(7, saffron, null, 0, 0, -136), 0, 15)
      + disc(62, clay, glaze, 8) + ring(8, leaf(44, 20, glaze, { shape: 'petal' })) + disc(13, saffron);
    return ground(green, { o: 0.35 }) + corners(rose) + octagram(44, dark) + octagram(33, green) + ring(4, leaf(24, 12, glaze)) + disc(4, saffron)
      + [[-1, -1, 3, 'cobalt'], [1, -1, 6, 'saffron'], [1, 1, 2, 'clay'], [-1, 1, 5, 'marble']].map(([x, y, v, c]) => die(v, c, x * 164, y * 164, 138)).join('');
  },
  // One, two and three climbing a stepped zigzag
  glazedSteps() {
    const stair = (e) => {
      const pts = [];
      for (let x = -512; x < 512; x += 64) pts.push([x + e, -x + e], [x + e, -x - 64 + e]);
      return poly([...pts, [1100, -500], [1100, 1100], [-500, 1100]]);
    };
    let s = ground(glaze);
    const bands = [[0, green], [46, glaze], [56, saffron], [64, glaze], [74, cobalt]];
    // Up and to the left there is always another band, so each one only has to cover what follows it
    const flight = def(bands.map(([e, c]) => fill(stair(e), c)).join(''));
    for (let k = -3; k < 3; k++) s += use(flight, k * 128, k * 128);
    const bud = def(ring(4, leaf(22, 17, glaze, { shape: 'petal' })) + disc(5.3, saffron)), tick = def(leaf(34, 13, glaze));
    let row = '';
    for (let i = -5; i < 5; i++) row += use(bud, i * 64 + 101, -i * 64 + 69, 45) + use(tick, i * 64 + 11, -i * 64 + 35, 45);
    const id = def(row);
    for (let k = -3; k < 3; k++) s += use(id, k * 128, k * 128);
    return s + [1, 2, 3].map((v) => die(v, 'marble', (v - 2) * 150, (2 - v) * 150, 138)).join('');
  },

  // --- rare -----------------------------------------------------------------

  // Three yellow dice for the heart of a sun, straight and flaming rays by turns
  saffron() {
    const dark = mix(saffron, clay, 0.85), warm = mix(saffron, glaze, 0.42);
    const straight = fill(poly([[0, -268], [27, -92], [-27, -92]]), dark) + fill(poly([[0, -246], [20, -92], [0, -92]]), glaze) + fill(poly([[0, -246], [-20, -92], [0, -92]]), warm);
    const wave = fill(ribbon(spline([[0, -84], [9, -118], [-9, -156], [7, -194], [0, -232]], 12), (t) => 21 * Math.pow(1 - t, 0.62)), dark);
    return ground(saffron, { tone: clay, o: 0.2 }) + ring(8, wave, 0, 22.5) + ring(8, straight)
      + disc(152, dark) + disc(143, glaze) + disc(134, clay) + die(6, 'saffron', 0, -56, 100) + die(2, 'saffron', -58, 50, 100) + die(3, 'saffron', 58, 50, 100)
      + corners(disc(50, dark) + disc(41, glaze) + disc(33, clay) + ring(8, leaf(29, 13, saffron, { shape: 'petal' })));
  },
  // Green dice in a flower of every green, edged with gold
  emerald() {
    const night = mix(emerald, mix(deep, brown, 0.35), 0.62), t = (k) => (k < 0 ? mix(emerald, night, -k) : mix(emerald, mix(glaze, olive, 0.15), k));
    return ground(t(-0.75), { tone: emerald, o: 0.55 }) + corners(disc(98, saffron) + disc(92, t(0.3)) + ring(12, leaf(84, 32, t(-0.4), { shape: 'petal', edge: saffron, lw: 2.5 })) + disc(20, saffron))
      + ring(16, leaf(238, 82, t(-0.2), { shape: 'petal', edge: saffron, lw: 3 })) + ring(16, leaf(186, 64, t(0.18), { shape: 'petal', edge: saffron, lw: 3 }), 0, 11.25)
      + disc(132, t(-0.75), saffron, 6) + die(4, 'emerald', -48, -44, 112) + die(1, 'emerald', 50, 46, 112);
  },
  // A red die beside a grey one, in an eight-pointed star of straps
  terracotta() {
    const a = 106, d = 150, B = 256, light = mix(clay, glaze, 0.3), dark = mix(clay, brown, 0.6);
    const straps = [[[-B, -a], [B, -a], [-a, B]], [[a, -B], [a, B], [-B, -a]], [[B, a], [-B, a], [a, -B]], [[-a, B], [-a, -B], [B, a]]];
    const tri = def(fill(poly([[0, -d], [44, -a], [-44, -a]]), saffron));
    return ground(clay, { tone: brown }) + octagram(d, dark) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => use(tri, 0, 0, i * 45)).join('')
      + corners(fill(poly(star(8, 150, 106)), dark) + ring(8, leaf(92, 40, light, { shape: 'petal' })) + disc(20, glaze))
      + lace(straps, 15, glaze, brown, 3.5)
      + die(3, 'clay', -61, 0, 122) + die(5, 'grey', 61, 0, 122);
  },
  // Three dice of one colour between friezes, each in a single colour too
  frieze() {
    const band = (y, h, c) => fill(rect(-256, y, 512, h), c);
    // Pigment laid along the band, thicker where the brush went twice
    const painted = (y, h, c) => band(y, h, c) + [0.2, 0.62, 0.9].map((k, i) => brush([[-300 + i * 90, y + h * k], [-60, y + h * (k + 0.03)], [60 + i * 100, y + h * k]], h * 0.17, mix(c, c === saffron ? clay : deep, 0.15), { n: 4 })).join('');
    const row = (id, n, y, dx = 0) => Array.from({ length: n + 1 }, (_, i) => use(id, -256 + ((i + dx) * 512) / n, y)).join('');
    // Cresting of stepped merlons, as on top of a Nasrid dado
    const merlon = def(fill('M-64 0V-22H-48V-44H-32V-66H-16V-84H16V-66H32V-44H48V-22H64V0z', cobalt) + at(ring(4, leaf(24, 14, glaze, { shape: 'petal' })) + disc(5, saffron), 0, -38));
    const palmette = def([-64, -32, 0, 32, 64].map((r) => at(leaf(62 - Math.abs(r) * 0.18, 19, glaze, { shape: 'petal' }), 0, 0, r)).join('') + disc(9, clay));
    const wave = def(fill(ribbon(spline([[-52, 24], [-26, 13], [-8, -14], [14, -22], [28, -8], [20, 8], [7, 4], [9, -5]], 16), (t) => 8.5 * Math.pow(1 - t, 0.45) + 1.5), glaze) + disc(4, glaze, null, 0, 37, 11));
    return white() + row(merlon, 4, -140, 0.5) + band(-141, 13, cobalt)
      + painted(-118, 74, clay) + row(palmette, 6, -50, 0.5) + dots([0, 1, 2, 3, 4, 5, 6].map((i) => [-256 + i * 85.333, -103]), 6, glaze)
      + painted(-34, 132, emerald) + [2, 5, 1].map((v, i) => die(v, 'cobalt', (i - 1) * 150, 32, 118)).join('')
      + painted(108, 90, saffron) + band(176, 10, glaze) + row(wave, 8, 154)
      + band(212, 44, cobalt) + Array.from({ length: 16 }, (_, i) => at(fill(poly(star(4, 13, 13)), glaze), -240 + i * 32, 234)).join('')
      + [-124, -39, 103, 205].map((y) => stroke(`M-256 ${y}H256`, deep, 2.5)).join('');
  },
  // One die of each colour over lozenges in the four of them
  prism() {
    const cs = [cobalt, clay, emerald, saffron], D = (w, h) => poly([[0, -h], [w, 0], [0, h], [-w, 0]]);
    const L = cs.map((c) => def(fill(D(58, 116), c) + fill(D(44, 88), glaze) + fill(D(38, 76), c) + leaf(76, 24, glaze, { y: -38 }) + leaf(40, 10, c === saffron ? clay : saffron, { y: -20 })));
    const stud = def(disc(17, brown) + disc(13, saffron) + ring(4, leaf(11, 6, brown)));
    let s = ground(glaze), k = '';
    for (let r = -2; r <= 2; r++) for (let q = -4; q <= 4; q++) {
      if ((r + q) & 1) { k += use(stud, q * 64, r * 128); continue; }
      const i = ((q + (r & 1)) / 2 + [0, 2, 1, 2][(r + 4) % 4] + 8) % 4; // wraps on every side
      s += use(L[i], q * 64, r * 128);
    }
    return s + k + [[-1, -1, 2, 'cobalt'], [1, -1, 6, 'saffron'], [-1, 1, 5, 'clay'], [1, 1, 3, 'emerald']].map(([x, y, v, c]) => die(v, c, x * 78, y * 78, 142)).join('');
  },
  // An hourglass with sand left to fall, and the coin it earns
  patience() {
    const dark = mix(brown, deep, 0.3), pale = wash(cobalt, 0.72);
    const glass = 'M-92-150H92C92-70 22-34 12 0C22 34 92 70 92 150H-92C-92 70-22 34-12 0C-22-34-92-70-92-150z';
    const sand = 'M-83-92H83C66-48 20-30 10 0V96C30 104 66 124 80 150H-80C-66 124-30 104-10 96V0C-20-30-66-48-83-92z';
    const cap = def(fill(rect(-124, -20, 248, 40), brown) + fill(rect(-116, -13, 232, 10), clay) + [-88, 0, 88].map((x) => disc(6, saffron, null, 0, x, 8)).join(''));
    const post = def(fill(rect(-7, -150, 14, 300), clay) + disc(12, brown, null, 0, 0, 0) + disc(6, saffron));
    const coin = def(disc(42, saffron, old, 6) + hoop(30, 3, old) + octagram(17, old));
    return white() + hoop(246, 7, saffron) + corners(disc(80, cobalt) + disc(66, glaze) + ring(8, leaf(56, 28, pale, { shape: 'petal' })) + disc(12, saffron))
      + mirror(laurel(206, 50, 8, [62, 80, 98, 116], olive, mix(olive, glaze, 0.4))) + use(post, -110, 0) + use(post, 110, 0)
      + fill(glass, pale) + fill(sand, saffron) + stroke(glass, dark, 9, ' stroke-linejoin="round"') + brush([[-66, -128], [-60, -96], [-40, -66]], 9, glaze, { n: 3 })
      + use(cap, 0, -164) + use(cap, 0, 164) + use(coin, 0, 112);
  },
  // Wooden screen woven in three directions, three dice in a row behind it
  lattice() {
    const p = 170.667, wood = mix(brown, saffron, 0.3), dark = mix(brown, deep, 0.35), light = mix(glaze, saffron, 0.22), laths = [];
    for (const y of [-192, -64, 64, 192]) laths.push([[-300, y], [300, y]]);
    // Slope 1.5, so that three cells fit the width and two the height
    for (let k = -4; k <= 4; k++) for (const s of [-200, 200]) laths.push([[(k + 0.5) * p - s, -300], [(k + 0.5) * p + s, 300]]);
    const hex = poly([[-42.7, -64], [42.7, -64], [85.3, 0], [42.7, 64], [-42.7, 64], [-85.3, 0]]);
    const plain = def(ring(3, leaf(44, 24, wood)) + disc(8, light));
    let s = ground(light, { tone: saffron, o: 0.3 }) + [-1, 0, 1].map((i) => at(fill(hex, wash(cobalt, 0.6)), i * p, 0)).join('');
    for (const x of [-1.5, -0.5, 0.5, 1.5]) s += use(plain, x * p, -128) + use(plain, x * p, 128);
    for (const x of [-1, 0, 1]) s += use(plain, x * p, -256) + use(plain, x * p, 256);
    return s + lace(laths, 19, wood, dark, 3.5) + [4, 1, 5].map((v, i) => die(v, 'cobalt', (i - 1) * p, 0, 112)).join('');
  },

  // --- epic -----------------------------------------------------------------

  // Two equal grey dice on a tile, all of it broken and mended with gold
  mortar() {
    const stone = '#a39c92', tone = '#5d5753', pale = mix(stone, glaze, 0.72);
    const art = def(fill(rect(-300, -300, 600, 600), stone) + corners(disc(120, tone) + disc(106, pale) + ring(8, leaf(92, 42, tone, { shape: 'petal' })))
      + disc(228, tone) + disc(217, pale) + ring(16, leaf(40, 20, stone, { shape: 'petal', y: 168 }), 0, 11.25)
      + hoop(152, 5, stone) + die(4, 'grey', -84, 0, 156, { rim: saffron, was: 'cobalt' }) + die(4, 'grey', 84, 0, 156, { rim: saffron, was: 'clay' }));
    const A = [-18, -34], B = [142, -44], C = [-34, 118], D = [122, 126], E = [-136, 2], F = [-66, -140], G = [100, -160], H = [-128, 150];
    // Corners of every shard, then how far it slipped and turned
    const shards = [
      [[[-300, -300], [-44, -300], F, A, E, [-300, -58]], -4, -3, -1.2],
      [[[-44, -300], [118, -300], G, B, A, F], 2, -5, 1],
      [[[118, -300], [300, -300], [300, -120], B, G], 6, -3, -1.5],
      [[[300, -120], [300, 104], D, B], 6, 1, 1.2],
      [[A, B, D, C], 1, 1, -0.8],
      [[[-300, -58], E, A, C, H, [-300, 122]], -5, 2, 1],
      [[[-300, 122], H, C, [10, 300], [-300, 300]], -3, 5, -1],
      [[C, D, [92, 300], [10, 300]], 1, 6, 1.5],
      [[D, [300, 104], [300, 300], [92, 300]], 5, 5, -1.2],
    ];
    // Shards shrink to leave room for the seam, and their corners are blunt, so the gold pools there
    const chip = (whole) => {
      const n = whole.length, mid = [0, 1].map((k) => whole.reduce((s, p) => s + p[k], 0) / n);
      const toward = (p, q, r) => { const m = Math.hypot(q[0] - p[0], q[1] - p[1]); return p.map((v, k) => v + ((q[k] - v) * r) / m); };
      const pts = whole.map((p) => toward(p, mid, 5));
      return 'M' + pts.map((p, i) => {
        const [a, b, c] = [toward(p, pts[(i + n - 1) % n], 20), toward(p, mid, 5), toward(p, pts[(i + 1) % n], 20)].map((q) => q.map(Math.round).join(' '));
        return `${a}Q${b} ${c}`;
      }).join('L') + 'z';
    };
    return fill(rect(-256, -256, 512, 512), saffron) + shards.map(([pts, x, y, r]) => at(`<g clip-path="url(#${clip(chip(pts))})">${use(art)}</g>`, x, y, r)).join('')
      + dots([[-40, -70, 0.7], [18, -58], [118, -66, 0.8], [164, -20, 0.7], [-62, 96], [-8, 140, 0.7], [140, 98, 0.8], [96, 150]], 5, saffron);
  },
  // A grey die among six bells, over the hexagonal columns that basalt breaks into
  basalt() {
    const night = '#24242c', rock = '#34343d', joint = '#1a1a20', stone = '#aca79e', shade = '#6f6b67', hex = (r, c) => fill(poly(star(3, r, r)), c);
    let cells = '';
    for (let q = -5; q <= 5; q++) for (let r = -4; r <= 4; r++) cells += `M${q * 57 + 34} ${Math.round(r * 65.8 + (q & 1 ? 32.9 : 0))}l-17 29h-34l-17-29l17-29h34z`;
    const side = turned([[7, -60], [21, -65], [34, -80], [39, -106], [43, -138], [52, -170], [70, -200], [86, -220]]);
    const bell = disc(19, saffron, joint, 5, 0, -226) + stroke(side, joint, 9) + fill(side, stone) + fill('M-86-220H86L73-203H-73z', saffron)
      + fill('M-66-194H66L61-187H-61zM-44-140H44L45-134H-45zM-37-94H37L38-88H-38z', shade)
      + dots([-42, -21, 0, 21, 42].map((x) => [x, -171]), 6, shade) + [-22, 0, 22].map((x) => at(leaf(26, 15, shade, { shape: 'petal' }), x, -101)).join('');
    const sprig = leaf(120, 38, joint, { y: 88 }) + leaf(106, 27, shade, { y: 95 }) + leaf(86, 9, mix(stone, glaze, 0.6), { y: 104 }) + disc(9, saffron, joint, 3, 0, -226);
    return fill(rect(-256, -256, 512, 512), joint) + fill(cells, rock)
      + corners(disc(66, joint) + disc(60, saffron) + disc(53, night) + ring(8, leaf(46, 22, stone, { shape: 'petal' }), 0, 22.5) + disc(12, saffron))
      + ring(6, sprig, 0, 30) + ring(6, bell) + hex(124, joint) + hex(115, saffron) + hex(105, night) + die(5, 'grey', 0, 0, 132, { was: 'saffron' });
  },
  // A grey die between two red ones, under the glaze that runs down and makes it count
  livingGlaze() {
    const raw = '#aaa49b', ink = '#7a746e';
    const fanOf = (bg, edge) => corners(disc(92, edge) + disc(80, bg) + ring(8, leaf(70, 35, edge, { shape: 'petal' })));
    const petals = def(ring(8, leaf(64, 26, glaze, { shape: 'petal' })) + disc(12, saffron));
    // Valleys and drops by turns; the drops are rounder than the valleys
    const run = [[-272, 90], [-214, 182], [-160, 96], [-104, 150], [-62, 102], [2, 232], [62, 110], [106, 176], [146, 112], [210, 192], [272, 104]];
    let d = `M-272-272V${run[0][1]}`;
    for (let i = 1; i < run.length; i++) { const [[a, b], [x, y]] = [run[i - 1], run[i]], w = x - a, [p, q] = i % 2 ? [0.25, 0.8] : [0.8, 0.25]; d += `C${(a + w * p).toFixed()} ${b} ${(x - w * q).toFixed()} ${y} ${x} ${y}`; }
    d += 'V-272z';
    return ground(raw, { tone: ink, o: 0.2, n: 9 }) + fanOf(raw, ink) + `<g clip-path="url(#${clip(d)})">${ground(cobalt, { o: 0.4, n: 8 })}${fanOf(cobalt, glaze)}${stroke(d, mix(cobalt, deep, 0.75), 16)}</g>`
      + use(petals, 0, -166) + die(2, 'clay', -156, -16, 136) + die(6, 'grey', 0, -16, 136) + die(3, 'clay', 156, -16, 136);
  },
  // Two pairs, each die looking at its equal in the mirror
  symmetry() {
    // Half is drawn once: plain shapes take the ink given by its `use`, currentColor the ground
    const bg = 'currentColor', ink = (d) => `<path d="${d}"/>`;
    const edge = spline([[42, -80], [78, -112], [106, -62], [66, 0], [28, 62], [34, 132], [92, 180], [162, 168], [212, 112], [226, 20], [214, -84], [170, -160], [104, -180], [60, -146], [42, -80]], 28);
    const palm = (k) => { const p = edge.map(([x, y]) => [132 + (x - 132) * k, 62 + (y - 62) * k]); return `M${p[0].map((v) => v.toFixed(1)).join(' ')}${smooth(p)}z`; };
    const petals = (n, l, w) => { const id = def(ink(leafPath(l, w, { shape: 'petal' }))); return Array.from({ length: n }, (_, i) => use(id, 0, 0, (360 / n) * i)).join(''); };
    const corner = `<circle r="78"/>${disc(64, bg)}${petals(8, 54, 28)}${disc(14, saffron)}`;
    const half = def(ink(palm(1.02)) + fill(palm(0.89), bg) + ink(palm(0.78)) + at(ink(leafPath(66, 27, { bend: 14 })), 12, 246, 20) + at(ink(leafPath(70, 29, { bend: 12 })), 20, -112, 6) + at(corner, 256, -256) + at(corner, 256, 256));
    // Gold stem between them, in bud at the top
    const bud = leaf(104, 54, saffron, { shape: 'ogee', edge: old, lw: 4, y: 148 }) + leaf(52, 17, lit, { y: 164 }) + mirror(at(leaf(46, 20, saffron, { edge: old, lw: 3, bend: 9 }), 3, -150, 52));
    const paint = (c, b, flip) => `<use href="#${half}" fill="${c}" color="${b}"${flip ? ' transform="scale(-1 1)"' : ''}/>`;
    return white() + `<g clip-path="url(#${clip(rect(-256, -256, 256, 512))})">${ground(cobalt, { o: 0.35 })}</g>` + paint(glaze, cobalt, true) + paint(cobalt, glaze)
      + fill(rect(-7.5, -256, 15, 512), old) + fill(rect(-4.5, -256, 9, 512), saffron) + bud + [[-62, 9], [-28, 11], [12, 13], [54, 11], [90, 9]].map(([y, r]) => disc(r, saffron, old, 3, 0, y)).join('')
      + [-1, 1].map((x) => die(5, 'clay', x * 128, 84, 124) + die(3, 'saffron', x * 146, -58, 104)).join('');
  },
  // The chisel splits a grey die and the dust turns to gold
  chiselDust() {
    const umber = mix(brown, clay, 0.12), dust = [[], [], []];
    for (let i = 0; i < 260; i++) {
      const a = rnd(-Math.PI, Math.PI), out = 120 + 150 * Math.pow(rnd(), 0.8);
      dust[i % 7 === 0 ? 0 : i % 3 === 0 ? 1 : 2].push([out * Math.cos(a) * 1.15, 74 + out * Math.sin(a)]);
    }
    const crack = 'M8 0L-10 34L14 62L-14 104L12 138L-4 176';
    const rays = def(leaf(118, 20, saffron, { shape: 'drop', y: 108 }));
    return ground(brown, { tone: deep, o: 0.4 }) + corners(disc(74, saffron) + disc(66, umber) + ring(8, leaf(56, 26, saffron, { shape: 'petal' })) + disc(13, glaze))
      + [-102, -74, -46, 46, 74, 102].map((a) => use(rays, 0, 84, a)).join('') + specks(dust[2], 4, saffron) + specks(dust[1], 7, saffron) + specks(dust[0], 10, lit)
      + die(5, 'grey', 0, 88, 184, { was: 'cobalt' }) + stroke(crack, brown, 13, ' stroke-linejoin="round"') + stroke(crack, saffron, 6, ' stroke-linejoin="round"')
      + at(chiselTool({ wood: clay, band: saffron, steel: mix(glaze, deep, 0.25), bevel: glaze, edge: deep, gap: glaze }), 0, -124, 0, 0.6);
  },
  // Two by two aces, light for dark, squared with gold
  aceSquare() {
    const ace = (bg, fg) => hoop(104, 6, saffron) + ring(24, disc(4, saffron, null, 0, 0, -92)) + numeral(1, 0, 0, 128, fg)
      + QUARTERS.map((r) => at(leaf(36, 23, fg, { y: 113 }), 0, 0, r + 45)).join('');
    const gem = def(fill(poly(star(4, 30, 30)), old) + fill(poly(star(4, 23, 23)), saffron) + fill(poly(star(4, 12, 12)), lit));
    const a = def(ace(clay, glaze)), b = def(ace(glaze, clay));
    return white() + `<g clip-path="url(#${clip(rect(-256, -256, 256, 256) + rect(0, 0, 256, 256))})">${ground(clay, { tone: brown })}</g>` + FOUR.map(([x, y]) => use(x === y ? a : b, x * 128, y * 128)).join('')
      + fill(rect(-256, -5, 512, 10) + rect(-5, -256, 10, 512), saffron) + use(gem) + [[0, -256], [256, 0], [0, 256], [-256, 0]].map(([x, y]) => use(gem, x, y, 0, 0.8)).join('');
  },

  // --- legendary ------------------------------------------------------------

  // Plan of the palace: arcades laid flat round a courtyard full of dice
  alhambra() {
    const leafy = mix(emerald, deep, 0.45), p = 416 / 9;
    // Horseshoe arch on its columns, foot towards the garden
    const arch = def(fill('M-23 0V-26A23 23 0 0 1 23-26V0z', saffron) + fill('M-14.500 0V-16C-19-24-16-38 0-41C16-38 19-24 14.500-16V0z', deep) + leaf(22, 10, clay, { shape: 'drop', y: 4 }));
    const post = def(fill(rect(-4, -24, 8, 24), glaze) + fill(rect(-7, -28, 14, 5), old));
    let side = '';
    for (let i = -4; i <= 4; i++) side += use(arch, i * p, -204);
    for (let i = -4; i <= 5; i++) side += use(post, (i - 0.5) * p, -204);
    const tower = def(octagram(48, saffron) + octagram(40, clay) + octagram(32, glaze) + octagram(25, cobalt) + disc(8, saffron));
    return ground(deep, { tone: cobalt, o: 0.5 }) + ring(4, side) + FOUR.map(([x, y]) => use(tower, x * 229, y * 229)).join('')
      + fill(rect(-206, -206, 412, 412), saffron) + fill(rect(-198, -198, 396, 396), leafy) + stroke(rect(-190, -190, 380, 380), glaze, 4)
      + [[3, 'cobalt'], [6, 'saffron'], [1, 'clay'], [5, 'emerald'], [2, 'marble'], [4, 'cobalt'], [6, 'clay'], [3, 'emerald'], [5, 'saffron']]
        .map(([v, c], i) => die(v, c, ((i % 3) - 1) * 122, (Math.floor(i / 3) - 1) * 122, 104)).join('');
  },
  // One, two and three in gold wire and grains
  filigree() {
    const garnet = mix(clay, brown, 0.4), wire = mix(saffron, glaze, 0.3), thread = (d, w) => stroke(d, wire, w, ' stroke-linecap="round"');
    const curl = def(thread(line(spiral(0, 0, 20, 2.5, 0, 1.6, 24)), 3.6) + disc(4.6, lit));
    const outer = disc(38, mix(saffron, glaze, 0.1)) + disc(31, mix(deep, cobalt, 0.7)) + [0, 120, 240].map((r) => at(use(curl, 0, -14.5, 60, 0.62), 0, 0, r)).join('') + disc(3.6, lit);
    const quarter = disc(104, saffron) + disc(97, deep) + ring(24, disc(3.6, lit, null, 0, 0, -87)) + stroke('M-76 0a76 76 0 1 0 152 0a76 76 0 1 0-152 0z', wire, 3) + ring(12, use(curl, 0, -52, 200, 0.86)) + disc(29, saffron) + disc(23, garnet) + ring(8, disc(3.2, lit, null, 0, 0, -14)) + disc(5, lit);
    return ground(deep, { tone: cobalt, o: 0.35 }) + corners(quarter)
      + hoop(206, 13, saffron) + ring(16, outer, 206, 11.25) + ring(16, disc(5.5, lit), 238) + ring(8, thread('M0-120C-16-134-22-150-14-166M0-120C16-134 22-150 14-166', 3.4) + disc(5, lit, null, 0, 0, -150), 0, 22.5)
      + disc(156, saffron) + disc(147, deep) + ring(32, disc(3.6, lit, null, 0, 0, -135))
      + [1, 2, 3].map((n) => numeral(n, (n - 2) * 84 + (n === 1 ? 4 : 0), 0, 104, lit, garnet, 5)).join('');
  },
  // Window of coloured glass under a lobed arch, and in the middle a die with all of its colours
  stainedGlass() {
    const lead = mix(brown, deep, 0.6), wall = mix(clay, brown, 0.35), cy = -42, n = 12, d = 41;
    const glass = [wash(cobalt, 0.12), mix(clay, '#d0482a', 0.45), mix(emerald, '#3f9a6a', 0.45), mix(saffron, '#e8b04a', 0.4)], pale = glass.map((c) => mix(c, glaze, 0.42));
    const archPath = (k, y1 = 266) => `M${14 - k} ${y1}V10C${-k - 34}-56 ${-k}-160 0-${(k * 1.2).toFixed(1)}C${k}-160 ${k + 34}-56 ${k - 14} 10V${y1}z`;
    // The leads follow the twelve lines of the star {12/5}; X is their crossing of level m
    const X = (m, a) => { const r = d / Math.cos((m * Math.PI) / n), q = (a * Math.PI) / n; return [r * Math.sin(q), -r * Math.cos(q)]; };
    const past = (p, q) => p.map((v, k) => v + (q[k] - v) * 1.6), pane = (...pts) => def(`<path d="${poly(pts)}"/>`);
    const big = pane(X(3, 0), X(4, 1), X(5, 0), X(4, -1)), small = pane(X(2, 0), X(3, 1), X(4, 0), X(3, -1)), rim = pane(X(4, 0), past(X(4, 0), X(5, 1)), past(X(4, 0), X(5, -1)));
    let panes = '';
    const put = (id, c, a) => { panes += `<use href="#${id}" fill="${c}" transform="rotate(${a})"/>`; };
    for (let i = 0; i < n; i++) { put(rim, pale[(i + 2) % 4], i * 30 + 15); put(big, glass[i % 4], i * 30); put(small, pale[(i + 1) % 4], i * 30 + 15); }
    const lancet = (c, i) => at(fill('M-35 170V36C-35 14-14 5 0-12C14 5 35 14 35 36V170z', c) + leaf(72, 36, pale[i], { y: -112 }) + leaf(42, 15, c, { y: -98 }) + disc(9, pale[i], null, 0, 0, 22), (i - 1.5) * 76, 132);
    // Gold stem climbing beside the arch up to a star in the corner
    const sprout = def(leaf(40, 18, saffron, { bend: 8 }));
    const vine = brush([[-226, 280], [-238, 200], [-218, 130], [-238, 60], [-226, -20], [-240, -90], [-214, -150], [-150, -186], [-112, -208], [-124, -236], [-148, -226]], 9, saffron, { n: 26, tail: true })
      + [[-236, 206, 40], [-221, 150, -30], [-234, 84, 38], [-229, 10, -28], [-234, -62, 44], [-230, -110, -36], [-178, -172, 8], [-150, -188, 118]].map((q) => use(sprout, ...q)).join('')
      + at(octagram(38, saffron) + octagram(30, wall) + octagram(21, glaze) + disc(8, clay), -216, -216);
    const inside = clip(archPath(181)), wheel = clip('M-162 0a162 162 0 1 0 324 0a162 162 0 1 0-324 0z');
    return ground(wall, { tone: brown, o: 0.35 }) + mirror(vine) + fill(archPath(206), old) + fill(archPath(200), saffron) + stroke(archPath(191), old, 3) + fill(archPath(184), lead)
      + `<g clip-path="url(#${inside})">${fill(rect(-256, -256, 512, 380), wash(cobalt, 0.4))}${glass.map(lancet).join('')}`
      + at(disc(170, lead) + `<g clip-path="url(#${wheel})"><g stroke="${lead}" stroke-width="7" stroke-linejoin="round">${panes}</g></g>` + disc(112, lead) + disc(103, glaze) + die(6, 'all', 0, 0, 138), 0, cy)
      + stroke(archPath(184), saffron, 19, ' stroke-linecap="round" stroke-dasharray="0 19.500"') + '</g>';
  },
  // Wheel of sixteen from the Alhambra dados around dice with the same number and the same colour
  nasridStar() {
    const B = 256, R = 245, d = 27, D = Math.PI / 8, rho = B * Math.SQRT2 - R;
    const u = (a, r = 1, [x, y] = [0, 0]) => [x + r * Math.cos(a), y + r * Math.sin(a)];
    // Wheel: points T and notches N of its star, crossings V, tips and shoulders of the petals
    const T = (i) => u(i * D, d / Math.sin(D)), N = (i) => u((i + 0.5) * D, d / Math.sin(1.5 * D)), V = (i) => u((i + 0.5) * D, d / Math.sin(D / 2));
    const reach = (i) => (i % 4 ? R : B), tip = (i) => u(i * D, reach(i)), side = (i, s) => u(i * D + (s * Math.PI) / 2, d, u(i * D, reach(i) - d / Math.tan(D)));
    // Star on the corner that petal i points at: centre C, notches and points Q
    const C = (i) => u(i * D, B * Math.SQRT2), notch = (i, s) => u(i * D + Math.PI - s * D, rho * 0.5412, C(i)), Q = (i, s) => u(i * D + Math.PI - 2 * s * D, rho, C(i));
    const bend = (i, s) => {
      const c = i + s, q = Q(c, -s), [px, py] = tip(i), [dx, dy] = u(c * D), [ex, ey] = u((c + s) * D);
      const t = ((q[0] - px) * ey - (q[1] - py) * ex) / (dx * ey - dy * ex);
      return [px + dx * t, py + dy * t];
    };
    // Where a strap goes once it leaves the wheel; s is the side it turns to
    const exit = (i, s) => {
      const k = i % 4, a = i * D, on = ([x, y], [z, t]) => [z + (z - x) * 0.4, t + (t - y) * 0.4];
      if (k === 0) return [u(a + s * D, 40, tip(i))];
      if (k === 2) return [notch(i, s), on(notch(i, s), Q(i, s))];
      if ((k === 1) === (s < 0)) return [u(a + s * D, 60, tip(i))];
      return [bend(i, s), u(a + 2 * s * D, 40, Q(i + s, -s))];
    };
    const straps = [], sino = [];
    for (let i = 0; i < 16; i++) { straps.push([...exit(i, -1).reverse(), side(i, 1), N(i + 1), side(i + 3, -1), ...exit(i + 3, 1)]); sino.push(T(i), N(i)); }
    // No two neighbouring pieces came out of the kiln quite the same
    const fired = (c, i) => [c, mix(c, deep, 0.16), mix(c, glaze, 0.08), mix(c, brown, 0.14)][i];
    const flip = ([x, y]) => [y, x], both = (pts, c) => fill(poly(pts), fired(c, 0)) + fill(poly(pts.map(flip)), fired(c, 1)), edge = [B, tip(1)[1]];
    const petal = (i) => poly([T(i), V(i), side(i, 1), tip(i), side(i, -1), V(i - 1)]), kite = (i) => poly([N(i), T(i), V(i), T(i + 1)]);
    const field = [V(1), side(1, 1), tip(1), bend(1, 1), Q(2, -1), notch(2, -1), tip(2), side(2, -1)];
    // Small stars inset in the large pieces; those on the edge are completed by the next tile
    const gem = def(octagram(27, saffron) + octagram(17, clay) + disc(6, glaze)), m = [213, 129];
    const quarter = def(both(field, cobalt) + both([V(0), side(0, 1), tip(0), edge, tip(1), side(1, -1)], emerald) + both([tip(1), edge, Q(2, -1), bend(1, 1)], deep)
      + fill(poly([C(2), Q(2, -1), notch(2, -1), tip(2), notch(2, 1), Q(2, 1)]), clay) + [0, 1, 2, 3].map((i) => fill(petal(i), fired(saffron, [0, 3, 2, 3][i]))).join('') + fill([0, 1, 2, 3].map(kite).join(''), deep)
      + use(gem, ...m, 33.75) + use(gem, ...flip(m), 56.25) + [[B, 58], [58, B], [B, -58], [-58, B]].map((q) => use(gem, ...q, 0, 0.86)).join('')
      + at(octagram(54, saffron) + octagram(44, glaze) + octagram(34, cobalt) + disc(12, saffron), ...C(2)));
    return fill(rect(-256, -256, 512, 512), deep) + QUARTERS.map((r) => use(quarter, 0, 0, r)).join('') + ring(16, leaf(96, 17, lit, { y: 114 })) + fill(poly(sino), glaze)
      + lace(straps, 10, glaze, brown, 1.9) + octagram(150, brown) + octagram(142, saffron) + octagram(130, deep) + die(5, 'clay', -55, 0, 108) + die(5, 'clay', 55, 0, 108);
  },

  // Board floor: tone on tone, seamless
  cell() {
    const base = mix(glaze, brown, 0.1), tone = mix(glaze, brown, 0.17);
    const unit = def(ring(4, leaf(150, 44, tone, { y: 15 }), 0, 45) + ring(4, disc(6, tone, null, 0, 0, -40)) + disc(9, tone));
    let s = fill(rect(-256, -256, 512, 512), base);
    for (const x of [-128, 128]) for (const y of [-128, 128]) s += use(unit, x, y);
    for (const x of [-256, 0, 256]) for (const y of [-256, 0, 256]) s += disc(9, tone, null, 0, x, y);
    return s;
  },
};

for (const [id, draw] of Object.entries(ART)) {
  begin(id);
  writeFileSync(new URL(`./${id}.svg`, import.meta.url), finish(draw()));
}
