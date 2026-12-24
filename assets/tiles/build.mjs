// Generates every azulejo of the game. Run with: node assets/tiles/build.mjs
import { writeFileSync } from 'node:fs';
import { TILES } from '../../src/core/catalog.js';
import {
  P, mix, wash, begin, finish, rnd, def, clip, at, use, ring, corners, spline, spiral, blob, poly, line, fill, stroke,
  ribbon, brush, smooth, leaf, leafPath, disc, hoop, dots, star, OCT, rect, ground, white, weave,
} from './kit.mjs';

const { glaze, cobalt, deep, clay, olive, saffron, brown, green } = P;
const flower = (n, len, wid, c, edge, heart, o = {}) =>
  ring(n, leaf(len, wid, c, { shape: 'petal', edge, lw: 4, ...o })) + disc(o.hr || len * 0.24, heart, edge, 4);
// Quarter rosette used on many corners
const fan = (r, c, edge, heart, n = 8) =>
  disc(r, glaze, edge, 7) + ring(n, leaf(r * 0.8, r * 0.52, c, { shape: 'petal' }), 0, 180 / n) + disc(r * 0.26, heart, edge, 4);

const ART = {
  // Two identical palms facing each other
  twins() {
    const edge = spline([[42, -80], [78, -112], [106, -62], [66, 0], [28, 62], [34, 132], [92, 180], [162, 168], [212, 112], [226, 20], [214, -84], [170, -160], [104, -180], [60, -146], [42, -80]], 28);
    const shape = (q) => { const p = edge.map(([x, y]) => [132 + (x - 132) * q, 62 + (y - 62) * q]); return `M${p[0].map((v) => v.toFixed(1)).join(' ')}${smooth(p)}z`; };
    const half = fill(shape(1), cobalt) + fill(shape(0.87), glaze) + fill(shape(0.76), green)
      + at(flower(8, 46, 27, glaze, null, saffron), 124, 92) + at(flower(6, 30, 20, glaze, null, saffron), 146, 16) + at(flower(5, 20, 14, glaze, null, saffron), 164, -40)
      + dots([[164, -78], [156, -98, 0.8]], 6, glaze)
      + at(leaf(58, 26, cobalt, { bend: 10 }), 20, 168, 8) + at(leaf(66, 28, cobalt, { bend: -10 }), 8, -84, 22);
    const id = def(half);
    return white() + corners(fan(60, clay, cobalt, saffron)) + use(id) + use(id, 0, 0, 0, -1, 1)
      + brush([[0, 236], [0, 60], [0, -190]], 11, cobalt) + at(leaf(72, 40, clay, { edge: cobalt }), 0, -166)
      + dots([[0, 40], [0, -4, 0.8], [0, -40, 0.7]], 12, clay) + at(leaf(44, 34, clay, { edge: cobalt }), 0, 246);
  },
  // Threefold palm
  graces() {
    const petal = leaf(204, 158, glaze, { shape: 'petal' }) + leaf(158, 104, clay, { shape: 'petal', y: 22 })
      + leaf(116, 52, glaze, { shape: 'drop', y: 40 }) + leaf(64, 22, clay, { y: 58 });
    return white() + corners(fan(92, clay, clay, saffron)) + disc(238, green) + hoop(226, 5, glaze)
      + ring(3, leaf(196, 60, saffron, { vein: brown, vw: 8 }), 0, 60)
      + ring(3, petal) + ring(3, disc(11, glaze, null, 0, 48, -192) + disc(11, glaze, null, 0, -48, -192), 0, 60)
      + disc(34, saffron, clay, 7) + ring(3, leaf(24, 14, clay));
  },
  // Stepped zigzag climbing to the right
  stairs() {
    const stair = (e) => {
      const pts = [];
      for (let x = -512; x < 512; x += 64) pts.push([x + e, -x + e], [x + e, -x - 64 + e]);
      return poly([...pts, [600, -500], [600, 600], [-500, 600]]);
    };
    let s = ground(glaze);
    const bands = [[0, green], [46, glaze], [56, saffron], [64, glaze], [74, cobalt]];
    for (let k = -3; k < 3; k++) for (const [e, c] of bands) s += fill(stair(k * 128 + e), c);
    const bud = def(flower(4, 22, 17, glaze, null, saffron)), tick = def(leaf(34, 13, glaze));
    let row = '';
    for (let i = -5; i < 5; i++) row += use(bud, i * 64 + 101, -i * 64 + 69, 45) + use(tick, i * 64 + 11, -i * 64 + 35, 45);
    const id = def(row);
    for (let k = -3; k < 3; k++) s += use(id, k * 128, k * 128);
    return s;
  },
  // Blue only: white flower and scrolls reserved on cobalt
  cobalt() {
    const pale = wash(cobalt, 0.6);
    const petal = leaf(112, 74, glaze, { shape: 'petal', y: 8 }) + leaf(76, 20, pale, { y: 14 }) + brush([[0, -20], [0, -92]], 6, cobalt, { tail: true, n: 3 });
    const vine = brush([[0, -120], [8, -160], [46, -196], [92, -190], [100, -152], [72, -140], [62, -162]], 13, glaze, { n: 14, tail: true })
      + at(leaf(56, 24, glaze, { bend: 14 }), 14, -166, -22) + at(leaf(46, 20, pale, { bend: 12 }), 44, -194, 8) + at(leaf(44, 20, glaze, { bend: 12 }), 90, -190, 38);
    const id = def(vine);
    let s = ground(cobalt, { o: 0.4 });
    for (let i = 0; i < 4; i++) s += `<g transform="rotate(${i * 90})">${use(id)}${use(id, 0, 0, 0, -1, 1)}</g>`;
    return s + ring(8, petal) + disc(30, cobalt, glaze, 6) + dots([[0, 0], ...star(4, 15, 15)], 4.5, glaze)
      + corners(disc(84, glaze) + disc(70, cobalt) + ring(8, leaf(62, 34, glaze, { shape: 'petal' })) + disc(14, cobalt));
  },
  // Terracotta strapwork, eight-pointed star
  clay() {
    const a = 106, d = 150, B = 256, light = mix(clay, glaze, 0.3), dark = mix(clay, brown, 0.6);
    const segs = [
      [[-B, -a], [B, -a], 0], [[a, -B], [a, B], 0], [[B, a], [-B, a], 0], [[-a, B], [-a, -B], 0],
      [[B, -a], [-a, B], 1], [[a, B], [-B, -a], 1], [[-B, a], [a, -B], 1], [[-a, -B], [B, a], 1],
    ];
    const tri = def(fill(poly([[0, -d], [44, -a], [-44, -a]]), saffron));
    return ground(clay, { tone: brown }) + fill(poly(star(8, d, d * OCT)), dark)
      + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => use(tri, 0, 0, i * 45)).join('')
      + corners(fill(poly(star(8, 150, 106)), dark) + ring(8, leaf(92, 40, light, { shape: 'petal' })) + disc(20, glaze))
      + weave(segs, 15, glaze, brown, 3.5)
      + ring(8, leaf(84, 42, light, { shape: 'petal' })) + ring(8, leaf(66, 15, glaze), 0, 22.5) + disc(20, glaze, brown, 5);
  },
  // Olive branches turning around the centre
  olive() {
    const pale = mix(olive, glaze, 0.5), dark = mix(olive, deep, 0.55);
    const L = def(leaf(82, 27, glaze, { vein: olive, vw: 5, bend: 7 })), M = def(leaf(76, 25, pale, { vein: dark, vw: 4, bend: -7 }));
    const stem = spline([[14, -26], [30, -100], [84, -160], [170, -186], [262, -170]], 12);
    let b = brush([[14, -26], [30, -100], [84, -160], [170, -186], [262, -170]], 10, dark, { n: 9 });
    [[2, -12, 58], [4, 6, 78], [6, 34, 98], [8, 50, 116], [10, 62, 138]].forEach(([i, l, r]) => {
      b += use(L, ...stem[i], l - 26) + use(M, ...stem[i], r + 26);
    });
    b += [[1, 26, 10], [5, 6, 28], [7, 2, 30], [9, 6, 28]].map(([i, x, y]) => disc(15, dark, null, 0, stem[i][0] + x, stem[i][1] + y) + disc(4, pale, null, 0, stem[i][0] + x - 4, stem[i][1] + y - 4)).join('');
    return ground(olive, { tone: dark, o: 0.3 }) + ring(4, b) + disc(30, glaze, dark, 6) + ring(4, leaf(26, 16, olive, { shape: 'petal' }));
  },
  // Crocus flowers with their red threads
  saffron() {
    const dark = mix(saffron, clay, 0.75);
    const thread = brush([[0, -30], [5, -90], [22, -158]], 9, clay, { tail: true });
    const crocus = at(leaf(150, 58, glaze, { edge: dark, bend: 46 }), 6, -34, 14) + at(leaf(150, 58, glaze, { edge: dark, bend: -46 }), -6, -34, -14)
      + leaf(168, 66, glaze, { edge: dark, y: 30, lw: 5 }) + brush([[0, -46], [0, -110], [0, -176]], 11, clay, { tail: true })
      + at(thread, 0, -14, 8) + `<g transform="scale(-1 1)">${at(thread, 0, -14, 8)}</g>`;
    return ground(saffron, { tone: clay, o: 0.2 }) + ring(4, leaf(238, 44, dark, { bend: 0 }) + leaf(150, 14, saffron, { y: 40 }))
      + ring(4, crocus, 0, 45) + disc(38, clay, glaze, 7) + ring(6, leaf(26, 13, saffron))
      + ring(4, disc(52, dark, null, 0, 0, -256) + disc(36, glaze, null, 0, 0, -256) + disc(18, clay, null, 0, 0, -256));
  },
  // Counterchanged quarters: two and two
  evens() {
    const Q = (bg, fg) => ring(4, leaf(116, 82, fg, { shape: 'petal' }) + leaf(74, 30, bg, { y: 20 }), 0, 45)
      + ring(4, disc(12, fg, null, 0, -17, -98) + disc(12, fg, null, 0, 17, -98)) + disc(24, saffron, bg, 6);
    const a = def(Q(cobalt, glaze)), b = def(Q(glaze, cobalt));
    return white() + fill(rect(-256, -256, 256, 256) + rect(0, 0, 256, 256), cobalt)
      + use(a, -128, -128) + use(a, 128, 128) + use(b, 128, -128) + use(b, -128, 128);
  },
  // Fivefold rose
  odds() {
    const petal = leaf(178, 172, clay, { shape: 'petal', edge: brown, lw: 6, n: 8 }) + leaf(104, 74, wash(clay, 0.55), { shape: 'petal', y: 22 })
      + brush([[0, -30], [0, -128]], 9, brown, { tail: true, n: 3 }) + brush([[-14, -36], [-30, -112]], 6, brown, { tail: true, n: 3 }) + brush([[14, -36], [30, -112]], 6, brown, { tail: true, n: 3 });
    return white() + corners(hoop(92, 10, olive) + ring(8, leaf(74, 24, olive), 0, 0) + disc(16, clay))
      + ring(5, leaf(236, 74, olive, { edge: brown, vein: brown, vw: 7 }), 0, 36) + ring(5, petal)
      + disc(44, saffron, brown, 7) + ring(5, disc(6, brown, null, 0, 0, -21)) + disc(6, brown);
  },
  // One sprig, one or two small flowers, plenty of bare glaze
  humble() {
    const bloom = flower(5, 38, 30, wash(cobalt, 0.35), cobalt, saffron, { hr: 11 });
    return white() + brush([[0, 92], [-3, 30], [-34, -30]], 9, olive) + brush([[-1, 44], [16, 4], [42, -14]], 7, olive, { tail: true })
      + at(leaf(62, 22, olive, { bend: 12 }), 0, 66, 48) + at(leaf(62, 22, olive, { bend: -12 }), 0, 74, -50)
      + at(bloom, -36, -42, 0, 1.25) + at(bloom, 48, -20, 20, 0.95)
      + corners(brush([[0, 62], [44, 52], [62, 0]], 10, cobalt) + at(leaf(52, 24, wash(cobalt, 0.35), { edge: cobalt, lw: 3 }), 34, 34, 135) + dots([[78, 14], [14, 78]], 6, cobalt));
  },
  // Sun rising from the lower edge
  dawn() {
    const sky = wash(cobalt, 0.72);
    let rays = '', c = def(leaf(470, 84, saffron, { y: 70 })), t = def(leaf(400, 34, clay, { y: 80 }));
    for (let i = -4; i <= 4; i++) rays += use(c, 0, 256, i * 22.5);
    for (let i = -4; i < 4; i++) rays += use(t, 0, 256, i * 22.5 + 11.25);
    return white() + `<g fill="none" stroke="${sky}">${[214, 300, 386].map((r, i) => `<circle cy="256" r="${r}" stroke-width="${[30, 24, 18][i]}"/>`).join('')}</g>` + rays
      + at(disc(150, glaze) + disc(138, clay) + ring(16, leaf(128, 44, saffron, { shape: 'petal' })) + disc(74, glaze) + disc(64, saffron) + ring(16, leaf(56, 15, clay)) + disc(16, glaze), 0, 256);
  },
  // Full lattice with one flower left unpainted
  gaps() {
    const p = 170.667, r = p / 2;
    const cell = def(disc(80, cobalt) + ring(4, leaf(74, 54, glaze, { shape: 'petal' }), 0, 45) + ring(4, leaf(66, 18, wash(cobalt, 0.6))) + disc(15, clay, glaze, 4));
    const knot = def(leaf(26, 20, clay, { y: 2 }) + at(leaf(26, 20, clay, { y: 2 }), 0, 0, 90) + at(leaf(26, 20, clay, { y: 2 }), 0, 0, 180) + at(leaf(26, 20, clay, { y: 2 }), 0, 0, 270));
    let s = white();
    for (let i = 0; i < 9; i++) if (i !== 5) s += use(cell, ((i % 3) - 1) * p, (Math.floor(i / 3) - 1) * p);
    for (const x of [-1, 1]) for (const y of [-1, 1]) if (x < 0) s += use(knot, x * r, y * r);
    s += [-1, 1].map((y) => use(knot, -3 * r, y * r) + use(knot, y * r, -3 * r) + use(knot, y * r, 3 * r)).join('');
    return s + `<circle cx="${p}" r="78" fill="none" stroke="${wash(cobalt, 0.55)}" stroke-width="2.5" stroke-dasharray="3 9"/>`;
  },
  // An old rosette, broken and put back with lime mortar
  ruins() {
    const mortar = mix(brown, glaze, 0.32), old = mix(glaze, brown, 0.1), tone = mix(brown, olive, 0.35), faint = mix(tone, glaze, 0.45);
    const art = def(fill(rect(-300, -300, 600, 600), old) + corners(disc(120, tone) + disc(100, old) + ring(8, leaf(88, 40, faint, { shape: 'petal' })), 256)
      + hoop(222, 12, tone) + ring(8, leaf(200, 92, faint, { shape: 'petal', edge: tone, lw: 7, vein: tone, vw: 9 })) + disc(44, clay, tone, 8) + ring(8, disc(10, clay, null, 0, 0, -204), 0, 22.5));
    const shards = [
      [[[-270, -270], [-34, -270], [-60, -120], [-16, -30], [-140, -2], [-270, -50]], -4, -4, -1.5],
      [[[-26, -270], [120, -270], [100, -150], [150, -34], [-6, -30], [-52, -122]], 5, -6, 2],
      [[[-270, -42], [-138, 6], [-14, -22], [-44, 112], [-120, 156], [-270, 126]], -7, 4, 1.5],
      [[[-6, -22], [152, -26], [270, 34], [270, 128], [126, 124], [-36, 112]], 6, 4, -1.5],
      [[[-270, 134], [-118, 164], [-42, 120], [16, 270], [-270, 270]], -5, 7, -1.5],
      [[[-34, 120], [122, 132], [96, 270], [26, 270]], 3, 8, 2],
      [[[158, -110], [270, -160], [270, 26], [160, -30]], 7, -2, 3],
    ];
    return ground(mortar, { tone: brown }) + shards.map(([pts, x, y, r]) => at(`<g clip-path="url(#${clip(poly(pts))})">${use(art)}</g>`, x, y, r)).join('');
  },
  // A pomegranate that keeps its golden seeds
  purse() {
    const body = [[0, -112], [70, -104], [128, -44], [132, 40], [82, 116], [0, 142], [-82, 116], [-132, 40], [-128, -44], [-70, -104]];
    const inner = body.map(([x, y]) => [x * 0.91 + 2, (y - 14) * 0.91 + 15]);
    const seeds = [];
    for (let r = -4; r <= 4; r++) for (let k = -1; k <= 1; k++) if (Math.abs(k) * 26 < 44 * Math.cos((r / 5) * 1.5)) seeds.push([k * 26 + (r % 2 ? 13 : 0) - (r % 2 && k > 0 ? 26 : 0), r * 21 + 14]);
    const spray = [[30, 170, 100, 96], [120, 176, 66, 104], [178, 96, 36, 104], [196, 4, 10, 100], [178, -86, -18, 96]].map(([x, y, r, l]) => at(leaf(l, 38, olive, { edge: brown, lw: 3.5, bend: -14, vein: brown, vw: 4 }), x, y, r)).join('');
    const id = def(brush([[0, 172], [110, 178], [184, 92], [198, -20], [160, -130]], 10, brown) + spray);
    return white() + corners(fan(70, clay, brown, saffron)) + use(id) + use(id, 0, 0, 0, -1, 1)
      + [-32, 0, 32].map((r) => at(leaf(104, 48, clay, { edge: brown }), 0, -88, r)).join('')
      + fill(blob(body), brown) + fill(blob(inner), clay)
      + fill(leafPath(226, 124, { y: -127 }), brown) + fill(leafPath(206, 106, { y: -117 }), glaze) + dots(seeds.filter(([x, y]) => Math.abs(x) < 46 * Math.cos((y - 14) / 72)), 11.5, saffron);
  },
  // Amphora under a pointed niche
  amphora() {
    const dark = mix(green, deep, 0.5);
    const side = [[24, -168], [34, -160], [26, -104], [40, -84], [98, -38], [102, 20], [68, 96], [28, 150], [44, 176]];
    const outline = (k) => {
      const p = side.map(([x, y]) => [x * k, y]), q = p.map(([x, y]) => [-x, y]).reverse();
      return `M${p[0].join(' ')}${smooth(p)}L${q[0].join(' ')}${smooth(q)}z`;
    };
    const id = clip(outline(1));
    const handle = brush([[28, -148], [88, -146], [104, -96], [78, -50]], 19, glaze, { n: 9 });
    const spray = brush([[52, 178], [150, 150], [190, 40], [168, -70], [120, -150]], 9, glaze)
      + [[128, 164, 70], [172, 104, 40], [190, 24, 16], [180, -40, -2], [150, -104, -22]].map(([x, y, r]) => at(leaf(64, 27, wash(green, 0.6), { bend: 12 }), x, y, r)).join('') + disc(13, saffron, null, 0, 146, 96) + disc(13, saffron, null, 0, 152, 8) + disc(13, saffron, null, 0, 138, -66);
    const h = def(handle + spray);
    return ground(green, { o: 0.35 }) + corners(disc(86, dark) + ring(8, leaf(76, 38, glaze, { shape: 'petal' })) + disc(17, saffron)) + use(h) + use(h, 0, 0, 0, -1, 1)
      + fill(outline(1.08), dark) + fill(outline(1), glaze)
      + `<g clip-path="url(#${id})">${fill(rect(-120, -46, 240, 12) + rect(-120, 38, 240, 12) + rect(-120, 92, 240, 40) + rect(-120, -122, 240, 14), clay)}${dots([-3, -2, -1, 0, 1, 2, 3].map((i) => [i * 24, 112]), 6, glaze)}</g>`
      + [-60, -20, 20, 60].map((x) => at(leaf(58, 30, clay), x, 32)).join('')
      + fill(leafPath(92, 26, { shape: 'oval', y: -46 }), glaze, ' transform="translate(0 -168)rotate(90)"')
      + fill(leafPath(112, 26, { shape: 'oval', y: -56 }), glaze, ' transform="translate(0 176)rotate(90)"');
  },
  // Tongues of fire opening like a palm
  ember() {
    const tongue = (l, w, bend) => [[1, clay, 0], [0.8, saffron, 10], [0.56, glaze, 18], [0.34, clay, 24]].map(([k, c, y]) => fill(leafPath(l * k, w * k, { shape: 'ogee', bend: bend * k, y, n: 9 }), c)).join('');
    const a = def(tongue(196, 82, 64)), b = def(tongue(262, 96, 60)), c = def(tongue(330, 104, 44));
    const both = (id, r) => use(id, 0, 168, r) + use(id, 0, 168, -r, -1, 1);
    const lick = def(leaf(62, 26, clay, { bend: 12 }) + leaf(38, 12, saffron, { bend: 7, y: 6 }));
    return ground(brown, { tone: clay, o: 0.3 }) + [-206, -124, 124, 206].map((x, i) => use(lick, x, -166 + (i % 3 ? -26 : 20), 0, i < 2 ? 1 : -1, 1)).join('') + dots([[-164, -140], [164, -140], [-232, -84], [232, -84], [-86, -214], [86, -214]], 6, saffron)
      + both(a, 82) + both(b, 52) + both(c, 24) + at(tongue(396, 142, 0), 0, 176)
      + at(disc(70, brown) + disc(60, clay) + ring(12, leaf(52, 21, saffron, { shape: 'petal' })) + disc(17, glaze), 0, 184)
      + fill(rect(-256, 220, 512, 36), clay) + fill(rect(-256, 226, 512, 5), glaze) + dots([-7, -5, -3, -1, 1, 3, 5, 7].map((i) => [i * 32, 243]), 6, saffron);
  },
  // Compass-drawn sixfold flower
  sixes() {
    const R = 214, hex = (r, rot) => poly(star(3, r, r, rot));
    return white() + corners(fan(78, saffron, deep, clay, 6)) + fill(hex(250, 30), saffron) + fill(hex(236, 30), glaze) + fill(hex(226, 30), deep)
      + ring(6, leaf(R - 20, 82, glaze, { vein: null }) + leaf(150, 44, saffron, { y: 18 }) + leaf(100, 10, deep, { y: 44 }))
      + ring(6, leaf(74, 34, wash(cobalt, 0.35), { y: 84, shape: 'petal' }) + disc(9, glaze, null, 0, 0, -74), 0, 30)
      + hoop(R - 14, 6, glaze) + disc(20, clay, glaze, 5);
  },
  // Horizontal bands: sky, line, sea
  horizon() {
    const wave = def(fill(ribbon(spline([[-50, 28], [-26, 14], [-8, -14], [14, -22], [28, -8], [20, 8], [7, 4], [9, -5]], 16), (t) => 8.5 * Math.pow(1 - t, 0.45) + 1.5), glaze) + disc(4, glaze, null, 0, 37, 13));
    const row = (y, s = 1) => fill(rect(-256, y + 23, 512, 7), glaze) + [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => use(wave, i * 64, y, 0, s, 1)).join('');
    const tooth = [];
    for (let i = -4; i < 4; i++) tooth.push(at(leaf(50, 34, green, { edge: deep, lw: 3 }), i * 64 + 32, -92));
    return white() + fill(rect(-256, -256, 512, 26) + rect(-256, 226, 512, 30), green) + fill(rect(-256, -222, 512, 5) + rect(-256, 216, 512, 5), cobalt)
      + fill(rect(-256, -204, 512, 40), wash(cobalt, 0.6)) + brush([[-262, -184], [-80, -186], [90, -182], [262, -184]], 9, glaze)
      + tooth.join('') + dots([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => [i * 64, -112]), 8, clay)
      + fill(rect(-256, -86, 512, 10), cobalt) + fill(rect(-256, -68, 512, 38), saffron) + fill(rect(-256, -55, 512, 7), clay) + fill(rect(-256, -22, 512, 10), cobalt)
      + fill(rect(-256, -4, 512, 72), cobalt) + row(34) + fill(rect(-256, 76, 512, 46), mix(cobalt, green, 0.55)) + brush([[-264, 92], [-130, 86], [0, 94], [130, 86], [264, 92]], 9, glaze) + brush([[-264, 108], [-130, 102], [0, 110], [130, 102], [264, 108]], 6, glaze) + fill(rect(-256, 130, 512, 72), deep) + row(168, -1);
  },
  // Arcade seen from the front
  columns() {
    const p = 170.667, arch = [];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (i / 7), b = Math.PI * ((i + 1) / 7), q = (r, t) => [-r * Math.cos(t), -r * Math.sin(t)];
      if (i % 2 === 0) arch.push(poly([q(56, a), q(88, a), q(88, b), q(56, b)]));
    }
    const A = def(fill(`M-88 0a88 88 0 0 1 176 0z`, glaze) + fill(arch.join(''), clay) + fill(`M-56 0a56 56 0 0 1 112 0V330H-56z`, cobalt)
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
  // Rows of struck coins
  merchant() {
    const p = 170.667, dark = mix(saffron, brown, 0.6);
    const base = disc(76, saffron, dark, 5) + hoop(58, 4, dark);
    const a = def(base + ring(4, leaf(48, 34, dark, { shape: 'petal' })) + disc(10, glaze));
    const b = def(base + fill(poly(star(8, 46, 46 * OCT)), dark) + fill(poly(star(8, 24, 24 * OCT)), saffron));
    const bit = def(ring(4, leaf(24, 14, glaze)));
    let s = ground(deep, { tone: cobalt, o: 0.6 });
    for (let r = -2; r < 2; r++) for (let i = -2; i <= 2; i++) {
      const x = (i + (r & 1 ? 0.5 : 0)) * p, y = r * 128 + 64;
      if (Math.abs(x) < 330) s += use((r & 1) ? a : b, x, y);
    }
    return s;
  },
  // A chain of lozenges; the arcs jump over the missing one
  leap() {
    const p = 128, d = 'M-128 0a128 128 0 0 1 256 0', arc = (c, w, k = 1) => stroke(d, c, w, k === 1 ? '' : ` transform="scale(${k})"`);
    const A = [clay, olive].map((c) => def(arc(glaze, 46) + arc(c, 36) + arc(glaze, 5, 1.04)
      + [-60, -36, -12, 12, 36, 60].map((a) => at(disc(4.5, glaze), -119 * Math.sin((a * Math.PI) / 180), -119 * Math.cos((a * Math.PI) / 180))).join('')));
    const palm = (c, e) => def([-52, 52].map((r) => at(leaf(54, 24, c, { bend: r / 6 }), 0, -26, r)).join('') + leaf(70, 32, c, { y: 24 }) + leaf(40, 10, glaze, { y: 32 }) + disc(29, glaze) + disc(24, c) + disc(10, e));
    const B = [palm(clay, saffron), palm(olive, saffron)];
    const bud = def(ring(4, leaf(27, 20, saffron, { shape: 'petal' }), 0, 45) + disc(6, brown) + [-90, 90].map((r) => at(leaf(38, 14, brown, { y: 18 }), 0, 0, r)).join(''));
    const cols = [-3, -2, -1, 0, 1, 2, 3], odd = (i) => Math.abs(i % 2);
    const id = def(cols.map((i) => use(A[odd(i + 1)], i * p, 0)).join('') + cols.map((i) => use(B[odd(i)], i * p, 6) + use(bud, i * p + 64, 60)).join(''));
    return white() + use(id, 0, -97) + use(id, 0, 159);
  },
  // Water wheel
  wheel() {
    const jar = fill(blob([[-28, -13], [-6, -23], [18, -13], [32, -17], [32, 17], [18, 13], [-6, 23], [-28, 13]]), brown) + fill(blob([[-22, -9], [-5, -17], [16, -8], [26, -10], [26, 11], [16, 9], [-5, 18], [-22, 10]]), clay);
    const curl = brush(spiral(-256, -256, 124, 22, 1.75, -0.95, 14), 22, cobalt, { raw: true });
    return white() + corners(disc(112, wash(cobalt, 0.7)) + hoop(112, 9, cobalt) + hoop(84, 14, cobalt) + hoop(54, 9, cobalt) + disc(28, cobalt))
      + ring(12, jar, 208) + hoop(178, 15, brown) + hoop(136, 9, brown) + ring(24, brush([[0, 22], [0, -22]], 9, brown, { n: 2 }), 157)
      + ring(6, leaf(142, 36, saffron, { edge: brown, lw: 5 })) + ring(6, leaf(128, 9, brown), 0, 30)
      + disc(42, cobalt, brown, 7) + ring(6, leaf(28, 14, glaze, { shape: 'petal' }));
  },
  // East wind: four curling gusts
  breeze() {
    const pale = wash(cobalt, 0.78);
    const arm = (w, c, k) => brush([[0, 0], [-10 * k, -60], [30 * k, -140], [110, -186 * k], [186, -160 * k], [204, -96], [160, -62], [118, -86], [128, -124], [156, -120]], w, c, { n: 22, tail: true });
    const g = arm(44, cobalt, 1) + brush([[-18, -40], [-26, -120], [20, -200], [110, -238], [230, -226]], 15, green, { n: 9 })
      + brush([[-50, -80], [-60, -160], [-20, -236], [20, -270]], 11, green, { n: 7 }) + brush([[60, -110], [100, -146], [150, -144]], 11, glaze, { n: 5 }) + dots([[52, -72], [76, -58], [98, -40, 0.7]], 9, green);
    return ground(pale, { tone: glaze, o: 0.6 }) + ring(4, g) + disc(20, glaze, cobalt, 5);
  },
  // Small star and cross tiling in the four clays
  mosaic() {
    const colors = [cobalt, clay, green, saffron];
    const S = colors.map((c) => def(fill(poly(star(8, 60, 60 * OCT)), c) + fill(poly(star(8, 31, 31 * OCT)), glaze) + fill(poly(star(8, 19, 19 * OCT)), c === saffron ? clay : saffron)));
    const X = def(fill(poly([0, 1, 2, 3].flatMap((k) => [[57, 0], [43, 14.5], [14.5, 14.5]].map((v) => [v, [-v[1], v[0]], [-v[0], -v[1]], [v[1], -v[0]]][k]))), deep) + ring(4, leaf(38, 11, glaze, { y: 3 })));
    let s = ground(glaze);
    for (let r = 0; r < 5; r++) for (let q = 0; q < 5; q++) {
      s += use(X, q * 128 - 256, r * 128 - 256);
      if (r < 4 && q < 4) s += use(S[(q + 2 * (r % 2) + (r > 1 ? 1 : 0)) % 4], q * 128 - 192, r * 128 - 192, rnd(-2, 2));
    }
    return s;
  },
  // Diamond-point block with chisel marks
  mason() {
    const facet = [mix(glaze, saffron, 0.4), saffron, brown, clay];
    const tick = def(brush([[-9, 6], [9, -6]], 7, brown, { n: 2 })), pale = def(brush([[-9, 6], [9, -6]], 7, wash(clay, 0.25), { n: 2 }));
    let block = '';
    facet.forEach((c, i) => {
      let m = fill(poly([[-116, -116], [116, -116], [0, 0]]), c);
      for (let r = 0; r < 4; r++) for (let q = 0; q < 6 - r * 1.6; q++) m += use(i === 2 ? pale : tick, (q - (Math.ceil(6 - r * 1.6) - 1) / 2) * 30, -101 + r * 21, rnd(-8, 8));
      block += `<g transform="rotate(${i * 90})">${m}</g>`;
    });
    const id = def(block + stroke('M-116-116L116 116M116-116L-116 116', glaze, 7) + fill(poly(star(4, 27, 27)), glaze) + fill(poly(star(4, 18, 18)), clay));
    let s = ground(glaze) + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => use(id, x * 128, y * 128)).join('');
    for (const x of [-256, 0, 256]) for (const y of [-256, 0, 256]) s += disc(27, glaze, null, 0, x, y) + disc(19, cobalt, null, 0, x, y) + disc(7, glaze, null, 0, x, y);
    return s;
  },
  // Vine that ages season after season
  solera() {
    // Each row of grapes is a darker year than the one above
    const plum = mix(brown, deep, 0.3);
    const row = [0, 1, 2, 3, 4, 5].map((r) => def(disc(31, plum) + hoop(23, 3, glaze) + disc(20, mix(mix(clay, glaze, 0.15), plum, r / 5))));
    let g = '';
    [4, 5, 4, 3, 2, 1].forEach((n, r) => { for (let i = 0; i < n; i++) g += use(row[r], (i - (n - 1) / 2) * 60, -56 + r * 50); });
    const vine = [[0, 0, 128], [44, -14, 118], [-44, -14, 118], [88, -8, 92], [-88, -8, 92]].map(([r, x, l]) => at(leaf(l, 66, olive), 0, 0, r)).join('')
      + [0, 44, -44, 88, -88].map((r) => at(brush([[0, 0], [0, -84]], 7, glaze, { tail: true, n: 3 }), 0, 0, r)).join('');
    const V = def(vine), T = def(brush(spiral(178, 120, 58, 8, -1.9, 1.6, 16), 11, saffron, { raw: true }) + brush([[158, 66], [190, 20], [196, -40]], 9, saffron));
    return white() + hoop(246, 7, saffron) + corners(disc(80, olive) + disc(66, glaze) + ring(8, leaf(56, 28, plum, { shape: 'petal' })) + disc(12, saffron))
      + use(T) + use(T, 0, 0, 0, -1, 1) + brush([[-190, -150], [-90, -196], [0, -150], [90, -196], [190, -150]], 15, brown, { n: 12 })
      + use(V, 126, -96, 62) + use(V, -126, -96, -62) + use(V, 0, -128, 0, 0.8) + g;
  },
  // Sun sinking in a dark sea
  dusk() {
    let sea = '';
    [[24, 196], [66, 168], [108, 132], [150, 92], [192, 52]].forEach(([y, w], i) => {
      sea += brush([[-262, y + 16], [-120, y + 8], [0, y + 18], [120, y + 8], [262, y + 16]], 9, wash(cobalt, 0.35), { n: 8 }) + brush([[-w, y + 2], [0, y + 6], [w, y + 2]], 21, i % 2 ? saffron : clay, { n: 5 });
    });
    let rays = '';
    const r = def(leaf(72, 30, clay, { y: 178 })), r2 = def(leaf(46, 12, saffron, { y: 176 }));
    for (let i = -4; i <= 4; i++) rays += use(r, 0, 0, i * 20);
    for (let i = -4; i < 4; i++) rays += use(r2, 0, 0, i * 20 + 10);
    return ground(deep, { tone: cobalt, o: 0.6, angle: 0 }) + rays + fill('M-164 0a164 164 0 0 1 328 0z', saffron) + fill('M-148 0a148 148 0 0 1 296 0z', clay)
      + `<g clip-path="url(#${clip(rect(-256, -256, 512, 256))})">${ring(16, leaf(134, 34, saffron, { shape: 'petal' }), 0, 11.25)}${disc(62, deep)}${disc(50, saffron)}${ring(16, leaf(46, 12, clay), 0, 11.25)}</g>`
      + brush([[-262, 2], [-90, -2], [90, 4], [262, 2]], 13, glaze) + sea + dots([[-216, -204], [216, -204], [-128, -226], [128, -226], [0, -240]], 6, glaze);
  },
  // Plan of a garden court: fountain, channels, four beds
  courtyard() {
    const water = wash(cobalt, 0.45), leafy = mix(green, deep, 0.35);
    const tree = def(disc(80, leafy) + ring(10, leaf(72, 30, green, { shape: 'petal' })) + ring(5, disc(13, saffron, null, 0, 0, -46)) + disc(13, clay, saffron, 4));
    let s = ground(deep, { tone: cobalt, o: 0.5 });
    const merlon = def(fill('M-26 0V-14A26 26 0 0 1 26-14V0z', saffron) + fill('M-15 0V-12A15 15 0 0 1 15-12V0z', clay));
    for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) { const x = (i - 3) * 64; s += `<g transform="rotate(${k * 90})">${use(merlon, x, -212)}</g>`; }
    s += fill(rect(-212, -212, 424, 424), saffron) + fill(rect(-204, -204, 408, 408), glaze);
    s += [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => fill(rect(x * 115 - 81, y * 115 - 81, 162, 162), olive) + use(tree, x * 115, y * 115)).join('');
    s += fill(rect(-22, -204, 44, 408) + rect(-204, -22, 408, 44), cobalt);
    s += ring(4, brush([[0, -90], [-9, -118], [9, -146], [-7, -174], [0, -200]], 9, water, { n: 8 }));
    return s + fill(poly(star(8, 112, 112 * OCT)), saffron) + fill(poly(star(8, 101, 101 * OCT)), glaze) + fill(poly(star(8, 84, 84 * OCT)), cobalt)
      + ring(8, leaf(62, 26, glaze, { shape: 'petal' })) + hoop(26, 6, saffron) + disc(17, clay) + corners(disc(52, saffron) + disc(42, clay) + ring(8, leaf(36, 16, glaze)));
  },
  // One colour in every depth, edged with gold
  enamel() {
    const t = (k) => (k < 0 ? mix(green, deep, -k) : wash(green, k));
    return ground(t(-0.55), { tone: green, o: 0.5 }) + corners(disc(98, saffron) + disc(92, t(0.25)) + ring(12, leaf(84, 32, t(-0.4), { shape: 'petal', edge: saffron, lw: 2.5 })) + disc(20, saffron))
      + ring(16, leaf(238, 82, t(-0.25), { shape: 'petal', edge: saffron, lw: 3 })) + ring(16, leaf(186, 64, t(0.12), { shape: 'petal', edge: saffron, lw: 3 }), 0, 11.25)
      + ring(16, leaf(136, 46, t(0.42), { shape: 'petal', edge: t(-0.4), lw: 2.5 })) + ring(8, leaf(88, 54, t(0.72), { shape: 'petal', edge: t(-0.4), lw: 3 }), 0, 11.25)
      + disc(34, t(-0.55), saffron, 6) + ring(8, leaf(24, 11, saffron));
  },
  // Lozenges in the four colours with gold studs
  harlequin() {
    const cs = [cobalt, clay, olive, saffron];
    const D = (w, h) => poly([[0, -h], [w, 0], [0, h], [-w, 0]]);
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
  // Wind rose turned into a light
  beacon() {
    const point = (l, w, a, b, y = 0) => fill(poly([[0, -l], [w, -y], [0, 0]]), a) + fill(poly([[0, -l], [-w, -y], [0, 0]]), b);
    const glow = mix(deep, cobalt, 0.75);
    return ground(deep, { tone: cobalt, o: 0.4 }) + [330, 252, 176].map((r, i) => disc(r, i % 2 ? deep : glow)).join('')
      + ring(32, disc(5, saffron, null, 0, 0, -232)) + ring(8, point(214, 25, clay, wash(clay, 0.5), 62), 0, 22.5) + ring(4, point(300, 38, saffron, glaze, 76), 0, 45) + ring(4, point(252, 38, saffron, glaze, 76))
      + disc(72, saffron) + disc(65, deep) + ring(16, leaf(58, 17, glaze)) + disc(30, saffron) + disc(18, glaze);
  },
  // The same star again and again, inwards
  echo() {
    const lvl = [[cobalt, glaze], [glaze, cobalt], [clay, glaze], [glaze, clay], [cobalt, saffron], [saffron, cobalt]];
    let s = ground(clay, { tone: brown, o: 0.3 }) + corners(disc(74, glaze) + disc(62, clay) + ring(8, leaf(54, 24, glaze, { shape: 'petal' })));
    let R = 300;
    lvl.forEach(([c, d], i) => {
      s += fill(poly(star(8, R, R * OCT, 22.5)), i % 2 ? c : saffron) + fill(poly(star(8, R * 0.965, R * 0.965 * OCT, 22.5)), c)
        + ring(8, leaf(R * 0.15, R * 0.12, d, { y: R * 0.755 }), 0, 22.5);
      R *= 0.72;
    });
    return s + ring(8, leaf(26, 12, glaze)) + disc(7, clay);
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

for (const id of [...Object.keys(TILES), 'cell']) {
  begin(id);
  writeFileSync(new URL(`./${id}.svg`, import.meta.url), finish(ART[id]()));
}
