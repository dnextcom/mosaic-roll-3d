// Generates every azulejo of the game. Run with: node assets/tiles/build.mjs
import { writeFileSync } from 'node:fs';
import {
  P, mix, wash, begin, finish, rnd, def, clip, at, use, ring, mirror, corners, spline, spiral, poly, line, fill, stroke,
  ribbon, brush, smooth, leaf, leafPath, acanthus as acanthusLeaf, disc, hoop, dots, specks, star, OCT, rect, ground, white, lace,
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
  // A single rose on a bare tile, like the one pip of an ace
  aces() {
    const petal = leaf(178, 172, clay, { shape: 'petal', edge: brown, lw: 6, n: 8 }) + leaf(104, 74, wash(clay, 0.55), { shape: 'petal', y: 22 })
      + brush([[0, -30], [0, -128]], 9, brown, { tail: true, n: 3 }) + brush([[-14, -36], [-30, -112]], 6, brown, { tail: true, n: 3 }) + brush([[14, -36], [30, -112]], 6, brown, { tail: true, n: 3 });
    const rose = ring(5, leaf(236, 74, olive, { edge: brown, vein: brown, vw: 7 }), 0, 36) + ring(5, petal) + disc(46, saffron, brown, 7) + disc(17, brown);
    return white() + at(rose, 0, 0, 0, 0.66)
      + corners(brush([[0, 62], [44, 52], [62, 0]], 10, cobalt) + at(leaf(52, 24, wash(cobalt, 0.35), { edge: cobalt, lw: 3 }), 34, 34, 135) + dots([[78, 14], [14, 78]], 6, cobalt));
  },
  // Compass-drawn sixfold flower
  sixes() {
    const R = 214, hex = (r, rot) => poly(star(3, r, r, rot));
    return white() + corners(fan(78, saffron, deep, clay, 6)) + fill(hex(250, 30), saffron) + fill(hex(236, 30), glaze) + fill(hex(226, 30), deep)
      + ring(6, leaf(R - 20, 82, glaze) + leaf(150, 44, saffron, { y: 18 }) + leaf(100, 10, deep, { y: 44 }))
      + ring(6, leaf(74, 34, wash(cobalt, 0.35), { y: 84, shape: 'petal' }) + disc(9, glaze, null, 0, 0, -74), 0, 30)
      + hoop(R - 14, 6, glaze) + disc(20, clay, glaze, 5);
  },
  // Four gusts thrown at once from the same hand
  fourfold() {
    const pale = wash(cobalt, 0.78);
    const g = brush([[0, 0], [-10, -60], [30, -140], [110, -186], [186, -160], [204, -96], [160, -62], [118, -86], [128, -124], [156, -120]], 44, cobalt, { n: 22, tail: true })
      + brush([[-18, -40], [-26, -120], [20, -200], [110, -238], [230, -226]], 15, green, { n: 9 })
      + brush([[-50, -80], [-60, -160], [-20, -236], [20, -270]], 11, green, { n: 7 }) + brush([[60, -110], [100, -146], [150, -144]], 11, glaze, { n: 5 }) + dots([[52, -72], [76, -58], [98, -40, 0.7]], 9, green);
    return ground(pale, { tone: glaze, o: 0.6 }) + ring(4, g) + disc(20, glaze, cobalt, 5);
  },

  // --- uncommon -------------------------------------------------------------

  // Plaster carved in a single tone: cones with one, two and three scales
  lowRelief() {
    const base = mix(mix(glaze, saffron, 0.24), brown, 0.12), low = mix(base, brown, 0.3), high = mix(glaze, saffron, 0.07), o = { edge: low, lw: 5 };
    const scale = def(leaf(60, 62, high, { shape: 'petal', ...o }) + disc(8.5, base, null, 0, 0, -36));
    const cone = [[0, 176], [-25, 142], [25, 142], [-49, 108], [0, 108], [49, 108]].map(([x, y]) => use(scale, x, 14 - y, x * 0.14)).join('')
      + [-1, 1].map((s) => at(leaf(86, 34, high, { bend: s * 16, ...o }), 0, -52, s * 58)).join('') + leaf(52, 40, high, { shape: 'petal', y: 50, ...o });
    const wing = def(leaf(196, 66, high, { bend: 40, y: 62, ...o }) + brush([[3, -84], [10, -150], [32, -224]], 8, low, { tail: true, n: 3 }) + brush(spiral(66, -254, 32, 6, 2.7, 1.2, 14), 15, high, { raw: true, tail: true }) + disc(8, high, null, 0, 66, -254));
    return ground(base, { tone: low, o: 0.16 }) + fill('M-256-256H256V256H-256zM-242-242V242H242V-242z', high) + stroke('M-242-242H242V242H-242z', low, 5)
      + ring(4, use(wing, 0, 0, 3) + use(wing, 0, 0, -3, -1, 1), 0, 45) + ring(4, cone)
      + ring(8, leaf(62, 42, high, { shape: 'petal', ...o }), 0, 22.5) + disc(20, high, low, 5) + disc(7, low);
  },
  // Arcade seen from the front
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
    for (const x of [-1, 0, 1]) s += use(C, x * p, 0);
    return s;
  },
  // One great leaf, lobe after lobe like the steps of a straight
  acanthus() {
    const dark = mix(olive, deep, 0.7), pale = mix(olive, glaze, 0.92), mid = mix(olive, glaze, 0.56);
    const { d, veins } = acanthusLeaf(spline([[0, 200], [0, 100], [0, 0], [0, -110], [0, -188]], 12), [184, 202, 198, 171, 122], 0.45);
    const blade = def(`<path d="${d}" stroke="${dark}" stroke-linejoin="round"/>`);
    const half = `<use href="#${blade}" fill="${dark}" stroke-width="8" transform="translate(1.6 1.2)"/><use href="#${blade}" fill="${pale}" stroke-width="5"/>`
      + veins.slice(1).map((v) => brush(v.map(([x, y]) => [x + 2, y + 9]), 20, mid, { n: 4 })).join('') + veins.map((v) => brush(v, 6, dark, { n: 4 })).join('')
      // From the tip down, the lobes carry one to five dots along their vein
      + dots(veins.flatMap(([, [x, y], [z, t]], k) => { const m = Math.hypot(z - x, t - y), [i, j] = [(z - x) / m, (t - y) / m]; return Array.from({ length: 5 - k }, (_, q) => [x + i * (q * 21 - 14) - j * 15, y + j * (q * 21 - 14) + i * 15]); }), 5, dark);
    return ground(olive, { tone: dark, o: 0.3 }) + corners(fan(62, olive, dark, saffron)) + mirror(half)
      + leaf(92, 66, pale, { edge: dark, lw: 6, y: 158, shape: 'ogee' }) + brush([[0, -166], [0, -218]], 6, dark, { n: 2 })
      + brush([[0, 262], [0, 100], [0, -100], [0, -178]], 24, dark, { tail: true }) + brush([[0, 262], [0, 100], [0, -100], [0, -162]], 13, pale, { tail: true });
  },
  // Two pairs of rings drawn with the compass, each pair linked
  doublePair() {
    const r = 95, c = 72, y = Math.sqrt(r * r - c * c);
    const circle = (x) => `M${x - r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
    const pt = (a) => `${(-c + r * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`, arc = (a, b) => `M${pt(a)}A${r} ${r} 0 0 1 ${pt(b)}`;
    // A bead every ten degrees, so those of the crossing arc fall on the ones below
    const pairOf = (ink) => {
      const band = (gap, d) => stroke(gap, glaze, 41) + stroke(d, ink, 31) + stroke(d, glaze, 8, ' stroke-linecap="round" stroke-dasharray="0 16.58"');
      const rose = def(ring(8, leaf(62, 38, ink, { shape: 'petal' }) + leaf(42, 14, glaze, { y: 14 }), 0, 22.5) + disc(15, glaze, ink, 5));
      return use(rose, -c - 12, 0) + use(rose, c + 12, 0) + band(circle(-c), circle(-c)) + band(circle(c), circle(c)) + band(arc(-61, -20), arc(-70, -10))
        + leaf(2 * y - 44, 2 * (r - c) - 14, saffron, { y: 22 - y, edge: ink, lw: 3 });
    };
    const bud = def(leaf(52, 22, cobalt) + [48, -48].map((a) => at(leaf(42, 17, wash(cobalt, 0.35)), 0, 0, a)).join(''));
    return white() + corners(fan(58, wash(cobalt, 0.35), cobalt, clay)) + at(pairOf(cobalt), 0, -121) + at(pairOf(clay), 0, 121)
      + use(bud, 252, 0, -90) + use(bud, -252, 0, 90) + ring(4, leaf(20, 14, saffron));
  },
  // Everything happens in the corners; the middle stays bare
  corners() {
    const dark = mix(green, deep, 0.45);
    const rose = disc(168, glaze) + disc(154, dark) + ring(12, leaf(104, 46, glaze, { shape: 'petal', y: 40 })) + ring(12, disc(7, saffron, null, 0, 0, -136), 0, 15)
      + disc(62, clay, glaze, 8) + ring(8, leaf(44, 20, glaze, { shape: 'petal' })) + disc(13, saffron);
    return ground(green, { o: 0.35 }) + corners(rose) + octagram(44, dark) + octagram(33, green) + ring(4, leaf(24, 12, glaze)) + disc(4, saffron);
  },
  // Stepped zigzag climbing to the right
  glazedSteps() {
    const stair = (e) => {
      const pts = [];
      for (let x = -512; x < 512; x += 64) pts.push([x + e, -x + e], [x + e, -x - 64 + e]);
      return poly([...pts, [600, -500], [600, 600], [-500, 600]]);
    };
    let s = ground(glaze);
    const bands = [[0, green], [46, glaze], [56, saffron], [64, glaze], [74, cobalt]];
    for (let k = -3; k < 3; k++) for (const [e, c] of bands) s += fill(stair(k * 128 + e), c);
    const bud = def(ring(4, leaf(22, 17, glaze, { shape: 'petal' })) + disc(5.3, saffron)), tick = def(leaf(34, 13, glaze));
    let row = '';
    for (let i = -5; i < 5; i++) row += use(bud, i * 64 + 101, -i * 64 + 69, 45) + use(tick, i * 64 + 11, -i * 64 + 35, 45);
    const id = def(row);
    for (let k = -3; k < 3; k++) s += use(id, k * 128, k * 128);
    return s;
  },

  // --- rare -----------------------------------------------------------------

  // The crocus opened into a sun, straight and flaming rays by turns
  saffron() {
    const dark = mix(saffron, clay, 0.85), warm = mix(saffron, glaze, 0.42);
    const straight = fill(poly([[0, -268], [27, -92], [-27, -92]]), dark) + fill(poly([[0, -246], [20, -92], [0, -92]]), glaze) + fill(poly([[0, -246], [-20, -92], [0, -92]]), warm);
    const wave = fill(ribbon(spline([[0, -84], [9, -118], [-9, -156], [7, -194], [0, -232]], 12), (t) => 21 * Math.pow(1 - t, 0.62)), dark);
    const petal = leaf(92, 56, glaze, { edge: dark, lw: 4 }) + brush([[0, -14], [0, -72]], 5, warm, { tail: true, n: 2 });
    return ground(saffron, { tone: clay, o: 0.2 }) + ring(8, wave, 0, 22.5) + ring(8, straight)
      + disc(108, dark) + disc(99, glaze) + disc(92, clay) + ring(6, petal) + ring(3, leaf(72, 15, clay, { shape: 'petal' }), 0, 60) + disc(11, saffron, clay, 2.5)
      + corners(disc(50, dark) + disc(41, glaze) + disc(33, clay) + ring(8, leaf(29, 13, saffron, { shape: 'petal' })));
  },
  // One green in every depth, edged with gold
  emerald() {
    const night = mix(emerald, mix(deep, brown, 0.35), 0.62), t = (k) => (k < 0 ? mix(emerald, night, -k) : mix(emerald, mix(glaze, olive, 0.15), k));
    return ground(t(-0.75), { tone: emerald, o: 0.55 }) + corners(disc(98, saffron) + disc(92, t(0.3)) + ring(12, leaf(84, 32, t(-0.4), { shape: 'petal', edge: saffron, lw: 2.5 })) + disc(20, saffron))
      + ring(16, leaf(238, 82, t(-0.2), { shape: 'petal', edge: saffron, lw: 3 })) + ring(16, leaf(186, 64, t(0.18), { shape: 'petal', edge: saffron, lw: 3 }), 0, 11.25)
      + ring(16, leaf(136, 46, t(0.46), { shape: 'petal', edge: t(-0.5), lw: 2.5 })) + ring(8, leaf(88, 54, t(0.78), { shape: 'petal', edge: t(-0.5), lw: 3 }), 0, 11.25)
      + disc(34, t(-0.75), saffron, 6) + ring(8, leaf(24, 11, saffron));
  },
  // Terracotta strapwork, eight-pointed star
  terracotta() {
    const a = 106, d = 150, B = 256, light = mix(clay, glaze, 0.3), dark = mix(clay, brown, 0.6);
    const straps = [[[-B, -a], [B, -a], [-a, B]], [[a, -B], [a, B], [-B, -a]], [[B, a], [-B, a], [a, -B]], [[-a, B], [-a, -B], [B, a]]];
    const tri = def(fill(poly([[0, -d], [44, -a], [-44, -a]]), saffron));
    return ground(clay, { tone: brown }) + octagram(d, dark) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => use(tri, 0, 0, i * 45)).join('')
      + corners(fill(poly(star(8, 150, 106)), dark) + ring(8, leaf(92, 40, light, { shape: 'petal' })) + disc(20, glaze))
      + lace(straps, 15, glaze, brown, 3.5)
      + ring(8, leaf(84, 42, light, { shape: 'petal' })) + ring(8, leaf(66, 15, glaze), 0, 22.5) + disc(20, glaze, brown, 5);
  },
  // Four friezes, each in a single colour
  frieze() {
    const band = (y, h, c) => fill(rect(-256, y, 512, h), c);
    // Pigment laid along the band, thicker where the brush went twice
    const painted = (y, h, c) => band(y, h, c) + [0.2, 0.62, 0.9].map((k, i) => brush([[-300 + i * 90, y + h * k], [-60, y + h * (k + 0.03)], [60 + i * 100, y + h * k]], h * 0.17, mix(c, c === saffron ? clay : deep, 0.15), { n: 4 })).join('');
    const row = (id, n, y, dx = 0) => Array.from({ length: n + 1 }, (_, i) => use(id, -256 + ((i + dx) * 512) / n, y)).join('');
    // Cresting of stepped merlons, as on top of a Nasrid dado
    const merlon = def(fill('M-64 0V-22H-48V-44H-32V-66H-16V-84H16V-66H32V-44H48V-22H64V0z', cobalt) + at(ring(4, leaf(24, 14, glaze, { shape: 'petal' })) + disc(5, saffron), 0, -38));
    const palmette = def([-64, -32, 0, 32, 64].map((r) => at(leaf(62 - Math.abs(r) * 0.18, 19, glaze, { shape: 'petal' }), 0, 0, r)).join('') + disc(9, clay));
    const dart = def(leaf(66, 40, glaze, { shape: 'petal' }) + leaf(50, 24, emerald, { shape: 'petal', y: 4 }) + at(leaf(66, 11, glaze), 32, 0));
    const wave = def(fill(ribbon(spline([[-52, 24], [-26, 13], [-8, -14], [14, -22], [28, -8], [20, 8], [7, 4], [9, -5]], 16), (t) => 8.5 * Math.pow(1 - t, 0.45) + 1.5), glaze) + disc(4, glaze, null, 0, 37, 11));
    return white() + row(merlon, 4, -140, 0.5) + band(-141, 13, cobalt)
      + painted(-114, 88, clay) + row(palmette, 6, -39, 0.5) + dots([0, 1, 2, 3, 4, 5, 6].map((i) => [-256 + i * 85.333, -97]), 6, glaze)
      + painted(-12, 98, emerald) + row(dart, 8, 71, 0.5)
      + painted(100, 98, saffron) + band(172, 12, glaze) + row(wave, 8, 150)
      + band(212, 44, cobalt) + Array.from({ length: 16 }, (_, i) => at(fill(poly(star(4, 13, 13)), glaze), -240 + i * 32, 234)).join('')
      + [-121, -19, 93, 205].map((y) => stroke(`M-256 ${y}H256`, deep, 2.5)).join('');
  },
  // Lozenges in the four colours with gold studs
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
    return s + k;
  },
  // Vine that ages row by row until its last grapes turn to gold
  patience() {
    const plum = mix(brown, deep, 0.3), dark = mix(olive, deep, 0.55), pale = mix(olive, glaze, 0.75);
    const grape = (c, edge) => def(disc(31, edge) + hoop(23, 3, glaze) + disc(20, c));
    const row = [0, 1, 2, 3].map((r) => grape(mix(mix(clay, glaze, 0.15), plum, r / 3.4), plum)).concat([grape(saffron, old), grape(saffron, old)]);
    let g = '';
    [4, 5, 4, 3, 2, 1].forEach((n, r) => { for (let i = 0; i < n; i++) g += use(row[r], (i - (n - 1) / 2) * 60, -44 + r * 50); });
    // Vine leaf: teeth and cuts of its right side, from the stalk to the tip
    const edge = [[0, 12], [12, 34], [44, 54], [50, 38], [80, 38], [64, 12], [94, 8], [88, -10], [116, -30], [90, -38], [94, -64], [48, -50], [58, -84], [40, -86], [46, -112], [22, -112], [0, -150]];
    const outline = poly([...edge, ...edge.slice(1, -1).reverse().map(([x, y]) => [-x, y])]);
    const vein = (x, y) => brush([[0, 6], [x * 0.45, y * 0.42], [x, y]], 7, pale, { tail: true, n: 3 });
    const V = def(inked(outline, olive, dark, 7.5) + vein(0, -128) + [[96, -28], [44, -84], [64, 32]].map(([x, y]) => vein(x, y) + vein(-x, y)).join(''));
    const tendril = brush([[176, -40], [206, 10], [216, 72], [196, 136], [150, 160], [118, 134], [126, 100], [156, 98], [162, 122], [148, 130]], 12, saffron, { n: 22, tail: true });
    return white() + hoop(246, 7, saffron) + corners(disc(80, olive) + disc(66, glaze) + ring(8, leaf(56, 28, plum, { shape: 'petal' })) + disc(12, saffron))
      + mirror(tendril) + brush([[-190, -150], [-90, -196], [0, -150], [90, -196], [190, -150]], 15, brown, { n: 12 })
      + g + use(V, 128, -118, 48, 0.94) + use(V, -128, -118, -48, 0.94) + use(V, 0, -126, 0, 0.72);
  },
  // Wooden screen woven in three directions, three lights in a row behind it
  lattice() {
    const p = 170.667, wood = mix(brown, saffron, 0.3), dark = mix(brown, deep, 0.35), light = mix(glaze, saffron, 0.22), laths = [];
    for (const y of [-192, -64, 64, 192]) laths.push([[-300, y], [300, y]]);
    // Slope 1.5, so that three cells fit the width and two the height
    for (let k = -4; k <= 4; k++) for (const s of [-200, 200]) laths.push([[(k + 0.5) * p - s, -300], [(k + 0.5) * p + s, 300]]);
    const hex = poly([[-42.7, -64], [42.7, -64], [85.3, 0], [42.7, 64], [-42.7, 64], [-85.3, 0]]);
    const bloom = def(ring(3, leaf(54, 42, glaze, { shape: 'petal' })) + ring(3, leaf(40, 17, saffron), 0, 60)), plain = def(ring(3, leaf(44, 24, wood)) + disc(8, light));
    let s = ground(light, { tone: saffron, o: 0.3 }) + [cobalt, clay, emerald].map((c, i) => at(fill(hex, c) + use(bloom) + disc(10, c), (i - 1) * p, 0)).join('');
    for (const x of [-1.5, -0.5, 0.5, 1.5]) s += use(plain, x * p, -128) + use(plain, x * p, 128);
    for (const x of [-1, 0, 1]) s += use(plain, x * p, -256) + use(plain, x * p, 256);
    return s + lace(laths, 19, wood, dark, 3.5);
  },

  // --- epic -----------------------------------------------------------------

  // A grey rosette, broken and mended with gold
  mortar() {
    const stone = '#a39c92', tone = '#5d5753', pale = mix(stone, glaze, 0.72);
    const art = def(fill(rect(-300, -300, 600, 600), stone) + corners(disc(120, tone) + disc(106, pale) + ring(8, leaf(92, 42, tone, { shape: 'petal' })))
      + disc(228, tone) + disc(217, pale) + ring(16, leaf(40, 20, stone, { shape: 'petal', y: 168 }), 0, 11.25)
      + ring(8, leaf(196, 96, stone, { shape: 'petal', edge: tone, lw: 6, vein: tone, vw: 8 })) + disc(46, tone) + disc(36, pale) + ring(8, leaf(30, 15, tone, { shape: 'petal' })));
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
  // Wheel of six bells, mouths outward, over the hexagonal columns that basalt breaks into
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
      + ring(6, sprig, 0, 30) + ring(6, bell) + hex(72, joint) + hex(64, saffron) + hex(55, night) + ring(6, leaf(42, 22, stone, { shape: 'petal' })) + disc(11, saffron, night, 4);
  },
  // Glaze running down a raw grey tile and waking its colours
  livingGlaze() {
    const raw = '#aaa49b', ink = '#7a746e', faint = '#cdc7bd';
    const motif = (bg, edge, long, short, d) => corners(disc(108, edge) + disc(95, bg) + ring(8, leaf(83, 41, edge, { shape: 'petal' })))
      + at(ring(4, leaf(206, 104, edge, { shape: 'petal' }) + leaf(172, 68, long, { shape: 'petal', y: 16 }) + leaf(100, 20, d, { y: 36 })) + ring(4, leaf(190, 96, edge, { shape: 'petal' }) + leaf(156, 60, short, { shape: 'petal', y: 16 }) + leaf(94, 18, d, { y: 34 }), 0, 45)
        + disc(48, d) + disc(35, edge) + ring(8, leaf(30, 15, bg)), 0, -44);
    const cold = def(motif(raw, ink, faint, faint, ink)), hot = def(ground(cobalt, { o: 0.4, n: 8 }) + motif(cobalt, glaze, clay, emerald, saffron));
    // Valleys and drops by turns; the drops are rounder than the valleys
    const run = [[-272, 40], [-214, 132], [-160, 46], [-104, 100], [-62, 52], [2, 222], [62, 60], [106, 126], [146, 62], [210, 142], [272, 54]];
    let d = `M-272-272V${run[0][1]}`;
    for (let i = 1; i < run.length; i++) { const [[a, b], [x, y]] = [run[i - 1], run[i]], w = x - a, [p, q] = i % 2 ? [0.25, 0.8] : [0.8, 0.25]; d += `C${(a + w * p).toFixed()} ${b} ${(x - w * q).toFixed()} ${y} ${x} ${y}`; }
    d += 'V-272z';
    return ground(raw, { tone: ink, o: 0.2, n: 9 }) + use(cold) + `<g clip-path="url(#${clip(d)})">${use(hot)}${stroke(d, mix(cobalt, deep, 0.75), 16)}</g>`;
  },
  // The same palm in the mirror, light for dark
  symmetry() {
    // Half is drawn once: plain shapes take the ink given by its `use`, currentColor the ground
    const bg = 'currentColor', ink = (d) => `<path d="${d}"/>`;
    const edge = spline([[42, -80], [78, -112], [106, -62], [66, 0], [28, 62], [34, 132], [92, 180], [162, 168], [212, 112], [226, 20], [214, -84], [170, -160], [104, -180], [60, -146], [42, -80]], 28);
    const palm = (k) => { const p = edge.map(([x, y]) => [132 + (x - 132) * k, 62 + (y - 62) * k]); return `M${p[0].map((v) => v.toFixed(1)).join(' ')}${smooth(p)}z`; };
    const petals = (n, l, w, c) => { const d = leafPath(l, w, { shape: 'petal' }), id = def(c ? fill(d, c) : ink(d)); return Array.from({ length: n }, (_, i) => use(id, 0, 0, (360 / n) * i)).join(''); };
    const rose = (n, l, w, r) => petals(n, l, w, bg) + disc(r, saffron);
    const corner = `<circle r="78"/>${disc(64, bg)}${petals(8, 54, 28)}${disc(14, saffron)}`;
    const half = def(ink(palm(1.02)) + fill(palm(0.89), bg) + ink(palm(0.78)) + at(rose(8, 48, 28, 12), 124, 92) + at(rose(6, 32, 21, 8), 146, 16) + at(rose(5, 21, 15, 6), 164, -40)
      + dots([[164, -78], [156, -98, 0.8]], 6, bg) + at(ink(leafPath(66, 27, { bend: 14 })), 12, 246, 20) + at(ink(leafPath(70, 29, { bend: 12 })), 20, -112, 6) + at(corner, 256, -256) + at(corner, 256, 256));
    // Gold stem between them, in bud at the top
    const bud = leaf(104, 54, saffron, { shape: 'ogee', edge: old, lw: 4, y: 148 }) + leaf(52, 17, lit, { y: 164 }) + mirror(at(leaf(46, 20, saffron, { edge: old, lw: 3, bend: 9 }), 3, -150, 52));
    const paint = (c, b, flip) => `<use href="#${half}" fill="${c}" color="${b}"${flip ? ' transform="scale(-1 1)"' : ''}/>`;
    return white() + `<g clip-path="url(#${clip(rect(-256, -256, 256, 512))})">${ground(cobalt, { o: 0.35 })}</g>` + paint(glaze, cobalt, true) + paint(cobalt, glaze)
      + fill(rect(-7.5, -256, 15, 512), old) + fill(rect(-4.5, -256, 9, 512), saffron) + bud + [[-62, 9], [-28, 11], [12, 13], [54, 11], [90, 9]].map(([y, r]) => disc(r, saffron, old, 3, 0, y)).join('');
  },
  // Diamond point fresh from the chisel, in a bed of gold dust
  chiselDust() {
    const cream = mix(glaze, saffron, 0.35), umber = mix(brown, clay, 0.12), blush = mix(clay, glaze, 0.42), R = 200, r = 146;
    // Each side: facet of the point, its marks, then the bevel around it, which slopes the other way
    const sides = [[cream, brown, umber, blush], [saffron, brown, clay, brown], [umber, blush, cream, brown], [clay, brown, saffron, brown]];
    const bite = def(`<path d="${ribbon(spline([[-10, 6], [10, -6]], 2), (t) => 0.4 + 3.6 * Math.sin(Math.PI * t))}"/>`);
    let marks = '', hatch = '';
    for (let k = 0; k < 4; k++) { const n = 8 - k * 2; for (let q = 0; q < n; q++) marks += use(bite, (q - (n - 1) / 2) * 32, -r + 21 + k * 29, rnd(-9, 9)); }
    for (let q = 0; q < 10; q++) hatch += use(bite, (q - 4.5) * 34, -(R + r) / 2, -52 + rnd(-6, 6), 1.25);
    const cuts = def(marks), dents = def(hatch);
    const block = sides.map(([c, m, e, h], i) => `<g transform="rotate(${i * 90})">${fill(poly([[-R, -R], [R, -R], [r, -r], [-r, -r]]), e)}${fill(poly([[-r, -r], [r, -r], [0, 0]]), c)}<use href="#${cuts}" fill="${m}"/><use href="#${dents}" fill="${h}"/></g>`).join('');
    // Dust thins out towards the edge of the tile
    const dust = [[], [], []];
    for (let i = 0; i < 330; i++) {
      const out = R + 4 + 54 * Math.pow(rnd(), 1.35), along = rnd(-256, 256);
      dust[i % 7 === 0 ? 0 : i % 3 === 0 ? 1 : 2].push([[along, -out], [out, along], [along, out], [-out, along]][i % 4]);
    }
    return ground(brown, { tone: deep, o: 0.4 }) + specks(dust[2], 4, saffron) + specks(dust[1], 7, saffron) + specks(dust[0], 10, lit)
      + fill(rect(-R - 6, -R - 6, 2 * R + 12, 2 * R + 12), glaze) + block + stroke(`M${-R}${-R}L${R} ${R}M${R}${-R}L${-R} ${R}M${-r}${-r}H${r}V${r}H${-r}z`, glaze, 7)
      + fill(poly(star(8, 68, 36)), glaze) + fill(poly(star(8, 57, 31)), saffron) + ring(8, leaf(30, 9, lit, { y: 20 })) + disc(20, glaze) + disc(14, brown) + disc(6, saffron);
  },
  // Two by two aces, light for dark, squared with gold
  aceSquare() {
    const ace = (bg, fg) => hoop(104, 6, saffron) + ring(24, disc(4, saffron, null, 0, 0, -92)) + ring(8, leaf(82, 50, fg, { shape: 'petal' }) + leaf(52, 16, bg, { y: 20 })) + disc(27, saffron, bg, 6) + disc(10, bg)
      + QUARTERS.map((r) => at(leaf(36, 23, fg, { y: 113 }), 0, 0, r + 45)).join('');
    const gem = def(fill(poly(star(4, 30, 30)), old) + fill(poly(star(4, 23, 23)), saffron) + fill(poly(star(4, 12, 12)), lit));
    const a = def(ace(clay, glaze)), b = def(ace(glaze, clay));
    return white() + `<g clip-path="url(#${clip(rect(-256, -256, 256, 256) + rect(0, 0, 256, 256))})">${ground(clay, { tone: brown })}</g>` + FOUR.map(([x, y]) => use(x === y ? a : b, x * 128, y * 128)).join('')
      + fill(rect(-256, -5, 512, 10) + rect(-5, -256, 10, 512), saffron) + use(gem) + [[0, -256], [256, 0], [0, 256], [-256, 0]].map(([x, y]) => use(gem, x, y, 0, 0.8)).join('');
  },

  // --- legendary ------------------------------------------------------------

  // Plan of the palace: arcades laid flat round a garden with its channels and fountain
  alhambra() {
    const leafy = mix(emerald, deep, 0.45), p = 416 / 9;
    // Horseshoe arch on its columns, foot towards the garden
    const arch = def(fill('M-23 0V-26A23 23 0 0 1 23-26V0z', saffron) + fill('M-14.500 0V-16C-19-24-16-38 0-41C16-38 19-24 14.500-16V0z', deep) + leaf(22, 10, clay, { shape: 'drop', y: 4 }));
    const post = def(fill(rect(-4, -24, 8, 24), glaze) + fill(rect(-7, -28, 14, 5), old));
    let side = '';
    for (let i = -4; i <= 4; i++) side += use(arch, i * p, -204);
    for (let i = -4; i <= 5; i++) side += use(post, (i - 0.5) * p, -204);
    const tower = def(octagram(48, saffron) + octagram(40, clay) + octagram(32, glaze) + octagram(25, cobalt) + disc(8, saffron));
    // Garden bed: an orange tree in fruit, clipped myrtle in the corners
    const myrtle = def(disc(34, leafy) + disc(27, saffron) + disc(22, leafy) + disc(10, glaze));
    const bed = def(fill(rect(-75, -75, 150, 150), old) + fill(rect(-70, -70, 140, 140), emerald) + `<g clip-path="url(#${clip(rect(-70, -70, 140, 140))})">${FOUR.map(([x, y]) => use(myrtle, x * 70, y * 70)).join('')}</g>`
      + ring(12, leaf(58, 24, green, { shape: 'petal', edge: leafy, lw: 2.5 })) + disc(33, leafy) + ring(6, disc(9, saffron, null, 0, 0, -39)) + ring(6, leaf(27, 13, glaze, { shape: 'petal' }), 0, 30) + disc(7, clay));
    return ground(deep, { tone: cobalt, o: 0.5 }) + ring(4, side) + FOUR.map(([x, y]) => use(tower, x * 229, y * 229)).join('')
      + fill(rect(-206, -206, 412, 412), saffron) + fill(rect(-198, -198, 396, 396), glaze) + stroke(rect(-192, -192, 384, 384), old, 3) + FOUR.map(([x, y]) => use(bed, x * 112, y * 112)).join('')
      + fill(rect(-20, -190, 40, 380) + rect(-190, -20, 380, 40), cobalt) + stroke('M-24-190V190M24-190V190M-190-24H190M-190 24H190', saffron, 4)
      + ring(4, [-8, 0, 8].map((x, i) => brush([[x, -112 - (i % 2) * 8], [x + 3, -126], [x - 3, -142], [x, -166 + (i % 2) * 8]], 4, wash(cobalt, 0.45), { n: 6 })).join('') + at(fill(poly(star(4, 19, 19)), saffron) + fill(poly(star(4, 13, 13)), glaze) + disc(5, cobalt), 0, -188))
      // Twelve-sided fountain, one side for each lion
      + [[112, 90, old], [106, 86, saffron], [95, 77, glaze], [85, 69, clay], [77, 63, glaze], [71, 58, cobalt]].map(([R, r, c]) => fill(poly(star(12, R, r)), c)).join('')
      + ring(12, leaf(52, 17, glaze, { shape: 'petal' })) + ring(12, disc(3.5, saffron, null, 0, 0, -56), 0, 15) + disc(25, saffron, old, 3) + disc(17, cobalt) + ring(6, leaf(14, 7, glaze, { shape: 'petal' }));
  },
  // Gold wire and grains: one curl in the inner cells, two in the next, three in the outer
  filigree() {
    const garnet = mix(clay, brown, 0.4), wire = mix(saffron, glaze, 0.3), thread = (d, w) => stroke(d, wire, w, ' stroke-linecap="round"');
    const curl = def(thread(line(spiral(0, 0, 20, 2.5, 0, 1.6, 24)), 3.6) + disc(4.6, lit));
    const frame = (path, c) => `<path d="${path(0)}" fill="${c}" stroke="${mix(saffron, glaze, 0.1)}" stroke-width="7.500"/>` + thread(path(1), 2);
    const inner = frame((k) => leafPath(72 - k * 17, 46 - k * 18, { shape: 'petal', y: 42 + k * 8, n: 9 }), garnet) + disc(6.5, lit, null, 0, 0, -91);
    const mid = frame((k) => leafPath(118 - k * 25, 82 - k * 21, { shape: 'ogee', y: 58 + k * 7, n: 12 }), deep) + use(curl, 0, -86, -90, 0.86) + use(curl, 0, -121, 90, 0.62) + disc(4, lit, null, 0, 0, -146);
    const outer = disc(38, mix(saffron, glaze, 0.1)) + disc(31, mix(deep, cobalt, 0.7)) + [0, 120, 240].map((r) => at(use(curl, 0, -14.5, 60, 0.62), 0, 0, r)).join('') + disc(3.6, lit);
    const quarter = disc(104, saffron) + disc(97, deep) + ring(24, disc(3.6, lit, null, 0, 0, -87)) + stroke('M-76 0a76 76 0 1 0 152 0a76 76 0 1 0-152 0z', wire, 3) + ring(12, use(curl, 0, -52, 200, 0.86)) + disc(29, saffron) + disc(23, garnet) + ring(8, disc(3.2, lit, null, 0, 0, -14)) + disc(5, lit);
    return ground(deep, { tone: cobalt, o: 0.35 }) + corners(quarter)
      + hoop(206, 13, saffron) + ring(16, outer, 206, 11.25) + ring(16, disc(5.5, lit), 238) + ring(8, thread('M0-120C-16-134-22-150-14-166M0-120C16-134 22-150 14-166', 3.4) + disc(5, lit, null, 0, 0, -150), 0, 22.5)
      + ring(8, mid) + ring(8, inner, 0, 22.5)
      + disc(47, saffron) + disc(40, deep) + ring(16, disc(3.6, lit, null, 0, 0, -32)) + disc(24, saffron) + octagram(19, garnet) + disc(8, lit);
  },
  // Window of coloured glass under a lobed arch; every colour springs from one clear star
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
      + at(disc(170, lead) + `<g clip-path="url(#${wheel})"><g stroke="${lead}" stroke-width="7" stroke-linejoin="round">${panes}</g></g>` + disc(52, lead) + disc(45, glaze) + fill(poly(star(12, 43, 27)), saffron) + ring(6, leaf(24, 12, glaze, { shape: 'petal' })) + disc(8, clay), 0, cy)
      + stroke(archPath(184), saffron, 19, ' stroke-linecap="round" stroke-dasharray="0 19.500"') + '</g>';
  },
  // Wheel of sixteen from the Alhambra dados: straps that never end, eight-pointed stars on the corners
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
      + lace(straps, 10, glaze, brown, 1.9) + octagram(46, cobalt) + octagram(35, glaze) + octagram(27, clay) + disc(12, saffron);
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
