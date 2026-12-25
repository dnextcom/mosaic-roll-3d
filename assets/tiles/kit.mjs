// Small brush toolkit: everything is a filled shape with uneven weight, like
// pigment laid by hand. Motifs are drawn pointing up (-y) from the origin.

import { GLAZE } from '../../src/scene/palette.js';
import { NUMERALS } from './numerals.mjs';

export const P = {
  glaze: '#efe6d2', cobalt: '#1f3f7a', deep: '#14294f', clay: '#a8502f',
  olive: '#6b7340', saffron: '#c98f2b', brown: '#4a2f2a', green: '#3f7a68', emerald: '#3c7a35',
};

export function mix(a, b, t) {
  const v = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(v(a, i) + (v(b, i) - v(a, i)) * t).toString(16).padStart(2, '0')).join('');
}
// Thinned cobalt turns brighter, not greyer, so it shifts to a clearer blue before mixing
export const wash = (c, t = 0.5) => mix(c === P.cobalt ? mix(c, '#2f6fc0', Math.min(1, t * 1.3)) : c, P.glaze, t);

let seed = 1;
let defs = [];
let prefix = '';
export function begin(id) {
  prefix = id;
  defs = [];
  seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
}
export function rnd(a = 0, b = 1) {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296);
}
export function finish(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs>${defs.join('')}</defs><g transform="translate(256 256)">${body}</g></svg>\n`;
}

const f = (n) => String(Math.round(n * 10) / 10 || 0);
const pair = (x, y) => f(x) + (y < 0 && f(y) !== '0' ? '' : ' ') + f(y);

// --- placement -------------------------------------------------------------
export function def(content) {
  const id = `${prefix}${defs.length}`;
  defs.push(`<g id="${id}">${content}</g>`);
  return id;
}
export function clip(d) {
  const id = `${prefix}${defs.length}`;
  defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  return id;
}
export function at(content, x = 0, y = 0, r = 0, sx = 1, sy = sx) {
  const t = [];
  if (x || y) t.push(`translate(${f(x)} ${f(y)})`);
  if (r) t.push(`rotate(${f(r)})`);
  if (sx !== 1 || sy !== 1) t.push(`scale(${+sx.toFixed(3)}${sy !== sx ? ' ' + +sy.toFixed(3) : ''})`);
  return `<g transform="${t.join('')}">${content}</g>`;
}
export function use(id, x = 0, y = 0, r = 0, sx = 1, sy = sx) {
  const g = at('', x, y, r, sx, sy).match(/transform="([^"]*)"/)[1];
  return `<use href="#${id}"${g ? ` transform="${g}"` : ''}/>`;
}
// Stamps shared by many tiles. Their id says what they are, so that a test can tell whether a tile shows it
function stamp(name, draw) {
  const id = `${prefix}-${name}`;
  if (!defs.some((d) => d.startsWith(`<g id="${id}">`))) defs.push(`<g id="${id}">${draw()}</g>`);
  return id;
}
// A figure of a house number, inked wider than its paint. h: height
export function numeral(n, x, y, h, c, edge = null, w = 9) {
  const id = stamp(`n${n}`, () => `<path d="${NUMERALS[n]}" stroke-linejoin="round"/>`);
  const k = +(h / 100).toFixed(3), g = ` transform="translate(${f(x)} ${f(y)})scale(${k})"`;
  return (edge ? `<use href="#${id}" fill="${edge}" stroke="${edge}" stroke-width="${f((w * 2) / k)}"${g}/>` : '') + `<use href="#${id}" fill="${c}"${g}/>`;
}
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 3, 6, 2, 5, 8] };
const FIRED = '#8d8880';
// A die seen from above. color: a glaze, 'all' for the four at once, or 'grey', and then pips keep the glaze given in was
export function die(value, color, x, y, size = 100, { r = 0, was = 'clay', rim = P.glaze } = {}) {
  const id = stamp(`d${color}${value}${color === 'grey' ? was : ''}`, () => {
    const box = 'M-32-48H32Q48-48 48-32V32Q48 48 32 48H-32Q-48 48-48 32V-32Q-48-48-32-48z';
    const four = ['cobalt', 'saffron', 'emerald', 'clay'].map((c, i) => `<path d="M0 0L-60-60H60z" fill="${GLAZE[c].body}" transform="rotate(${i * 90})"/>`).join('');
    const body = color === 'all' ? `<g clip-path="url(#${clip(box)})">${four}<path d="M-60-60L60 60M60-60L-60 60" stroke="${P.glaze}" stroke-width="4"/></g>`
      : `<path d="${box}" fill="${color === 'grey' ? FIRED : GLAZE[color].body}"/><path d="M-37 30V-30Q-37-37-30-37H28" fill="none" stroke="${P.glaze}" stroke-opacity=".34" stroke-width="5" stroke-linecap="round"/>`;
    const ink = color === 'grey' ? GLAZE[was].body : color === 'all' ? P.glaze : GLAZE[color].pip;
    return `<path d="${box}" fill="${P.brown}" stroke="${P.brown}" stroke-width="9"/>${body}`
      + PIPS[value].map((i) => `<circle cx="${(i % 3) * 25 - 25}" cy="${Math.floor(i / 3) * 25 - 25}" r="${value === 1 ? 13 : 10.5}" fill="${ink}"/>`).join('');
  });
  const box = rim ? at(`<path d="M-34-55H34Q55-55 55-34V34Q55 55 34 55H-34Q-55 55-55 34V-34Q-55-55-34-55z" fill="${rim}"/>`, x, y, r, size / 100) : '';
  return box + use(id, x, y, r, size / 100);
}

// n copies around the centre, pushed out by r
export function ring(n, content, r = 0, start = 0) {
  const id = def(content);
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = start + (360 / n) * i;
    const q = (a * Math.PI) / 180;
    s += use(id, r * Math.sin(q), -r * Math.cos(q), a);
  }
  return s;
}
// The motif and its reflection in the vertical axis
export function mirror(content) {
  const id = def(content);
  return use(id) + use(id, 0, 0, 0, -1, 1);
}
// A whole motif on each corner, so four neighbouring tiles complete it
export function corners(content, d = 256) {
  const id = def(content);
  return [[-d, -d, 0], [d, -d, 90], [d, d, 180], [-d, d, 270]].map((p) => use(id, ...p)).join('');
}

// --- curves ----------------------------------------------------------------
export function spline(pts, n = 10) {
  const out = [];
  const k = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = Math.min((i / n) * k, k - 1e-6);
    const j = Math.floor(u), t = u - j;
    const [a, b, c, d] = [pts[j - 1] || pts[j], pts[j], pts[j + 1], pts[j + 2] || pts[j + 1]];
    out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
  }
  return out;
}
export function spiral(cx, cy, r0, r1, a0, turns, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + turns * 2 * Math.PI * t, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}
export function smooth(pts) {
  const n = pts.length, g = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  let s = '', [px, py] = pts[0].map((v) => Math.round(v * 10) / 10);
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const q = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]];
    s += 'c' + [0, 2, 4].map((j) => pair(q[j] - px, q[j + 1] - py)).join(' ');
    px = Math.round(c[0] * 10) / 10; py = Math.round(c[1] * 10) / 10;
  }
  return s;
}
export const poly = (pts) => `M${pts.map((p) => pair(...p)).join('L')}z`;
export const line = (pts) => `M${pts.map((p) => pair(...p)).join('L')}`;
export const fill = (d, c, extra = '') => `<path d="${d}" fill="${c}"${extra}/>`;
export const stroke = (d, c, w, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${extra}/>`;

// Outline of a centre line whose half width is h(t). The far end closes to a
// point, or to a round tip.
export function ribbon(center, h, round = false) {
  const n = center.length - 1, L = [], R = [];
  center.forEach(([x, y], i) => {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(n, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, w = h(i / n);
    L.push([x + (dy / m) * w, y - (dx / m) * w]);
    R.unshift([x - (dy / m) * w, y + (dx / m) * w]);
  });
  if (round) return `M${pair(...L[0])}${smooth([...L, ...R.slice(1)])}z`;
  return `M${pair(...L[0])}${smooth(L)}L${pair(...R[0])}${smooth(R)}z`;
}
// A single brush stroke: lands thin, presses, lifts
export function brush(pts, w, c, { n = 8, tail = false, raw = false } = {}) {
  const j = [rnd(-0.12, 0.12), rnd(-0.12, 0.12)];
  const h = tail
    ? (t) => (w / 2) * (t < 0.08 ? 0.75 : 1.05 * Math.pow(1 - t, 0.7) + 0.05)
    : (t) => (w / 2) * (0.1 + (0.9 + (t < 0.5 ? j[0] : j[1])) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.85))), 0.7));
  return fill(ribbon(raw ? pts : spline(pts, n), h), c);
}

// --- shapes ----------------------------------------------------------------
const profiles = {
  leaf: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 1.1),
  petal: (t) => 1.02 * Math.pow(t, 0.75) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 5))) * 1.12,
  drop: (t) => Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 4))) * Math.pow(1 - t, 0.75) * 1.45,
  // Round belly and a long concave neck
  ogee: (t) => Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, t / 0.3), 2))) * (t < 0.3 ? 1 : Math.pow(Math.cos(((t - 0.3) / 0.7) * Math.PI / 2), 1.5)),
};
export function leafPath(len, wid, { shape = 'leaf', bend = 0, y = 0, dx = 0, n = 7 } = {}) {
  const c = [];
  for (let i = 0; i <= n; i++) {
    const t = (1 - Math.cos((Math.PI * i) / n)) / 2;
    c.push([t, [dx + bend * t * t, -y - len * t]]);
  }
  const ts = c.map((q) => q[0]);
  return ribbon(c.map((q) => q[1]), (u) => (wid / 2) * profiles[shape](ts[Math.round(u * n)]), shape === 'petal');
}
// Painted leaf or petal: dark shape, then a lighter wash slightly off-centre,
// which leaves an outline that swells on one side
export function leaf(len, wid, c, o = {}) {
  const { edge, lw = 5, vein, vw = 5, y = 0, bend = 0 } = o;
  let s = '';
  if (edge) {
    s += fill(leafPath(len, wid, o), edge);
    s += fill(leafPath(len - lw * 2.6, wid - lw * 1.9, { ...o, y: y + lw * 1.1, dx: lw * 0.28, bend: bend * 0.92 }), c);
  } else s += fill(leafPath(len, wid, o), c);
  if (vein) s += brush([[0, -y - len * 0.1], [bend * 0.2, -y - len * 0.42], [bend * 0.62, -y - len * 0.78]], vw, vein, { tail: true, n: 4 });
  return s;
}
// Half an acanthus leaf: toothed lobes along the left of a spine, one for each
// height given, leaning over the next like the crest of a wave. Returns the
// outline and the vein of every lobe.
export function acanthus(spine, heights, lean) {
  const n = spine.length - 1, step = 1 / heights.length, veins = [];
  // Point at t along the spine (past its end too) and off to its left
  const spot = (t, off = 0) => {
    const i = Math.min(n - 1, Math.floor(Math.max(0, t) * n)), u = t * n - i, [a, b] = [spine[i], spine[i + 1]];
    const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
    return [a[0] + dx * u + (dy * off) / m, a[1] + dy * u - (dx * off) / m];
  };
  let d = `M${pair(...spot(0))}`;
  const curve = (...pts) => { d += `C${pts.map((q) => pair(...q)).join(' ')}`; };
  heights.forEach((h, k) => {
    const t = k * step, next = heights[k + 1], p = (u, v) => spot(t + step * u, h * v);
    // The tip only leans as far as the next lobe leaves it room
    const room = next ? (0.98 * h) / next : 2, over = room > 1.06 ? lean : Math.min(lean, Math.max(0.03, (room - 0.78) * 1.1));
    curve(p(-0.12, 0.45), p(-0.08, 0.72), p(0.14, 0.8));
    curve(p(0.1, 0.92), p(0.3, 1.02), p(0.54, 0.98));
    curve(p(0.56, 1.08), p(0.8, 1.14), p(1 + over, 0.98));
    curve(p(1.12, 0.9), p(0.98, 0.7), next ? spot(t + step, next * 0.46) : spot(1));
    veins.push([spot(Math.max(0, t - step * 0.95), 3), p(0.1, 0.36), p(0.86, 0.8)]);
  });
  const back = [...spine].reverse();
  return { d: `${d}L${pair(...back[0])}${smooth(back)}z`, veins };
}
export function disc(r, c, edge, lw = 5, x = 0, y = 0) {
  const o = (R, X, Y, k) => `<circle${X ? ` cx="${f(X)}"` : ''}${Y ? ` cy="${f(Y)}"` : ''} r="${f(R)}" fill="${k}"/>`;
  return edge ? o(r, x, y, edge) + o(r - lw, x + lw * 0.3, y + lw * 0.2, c) : o(r, x, y, c);
}
export function hoop(r, w, c, x = 0, y = 0) {
  const o = (R, X, Y) => `M${f(X - R)} ${f(Y)}a${f(R)} ${f(R)} 0 1 0 ${f(2 * R)} 0a${f(R)} ${f(R)} 0 1 0 ${f(-2 * R)} 0z`;
  return fill(o(r + w / 2, x, y) + o(r - w / 2, x + w * 0.16, y - w * 0.12), c, ' fill-rule="evenodd"');
}
export function dots(list, r, c) {
  return `<g fill="${c}">${list.map(([x, y, k = 1]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * k * rnd(0.92, 1.08))}"/>`).join('')}</g>`;
}
// Specks of one size, cheap enough to scatter by the hundred
export const specks = (list, w, c) => `<path d="${list.map(([x, y]) => `M${Math.round(x)} ${Math.round(y)}h0`).join('')}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
export function star(n, R, r, rot = 0) {
  const out = [];
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (180 / n) * i) * Math.PI) / 180, q = i % 2 ? r : R;
    out.push([q * Math.sin(a), -q * Math.cos(a)]);
  }
  return out;
}
export const OCT = 0.7654; // inner radius of the star made by two squares
export const rect = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;

// Glaze ground: flat colour plus long translucent strokes, so that it reads as
// pigment and not as a vector fill
export function ground(c, { tone = mix(c, P.deep, 0.3), n = 11, o = 0.22, angle = -12 } = {}) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const y = -300 + (600 / n) * (i + rnd(0, 0.9)), x = rnd(-90, 90), l = rnd(150, 330), w = rnd(4, 13);
    d += ribbon(spline([[x - l, y + rnd(-9, 9)], [x, y + rnd(-9, 9)], [x + l, y + rnd(-9, 9)]], 3), (t) => 2 + w * Math.sin(Math.PI * t));
  }
  return fill(rect(-256, -256, 512, 512), c) + at(fill(d, tone, ` opacity="${+(o * 0.7).toFixed(2)}"`), 0, 0, angle, 1.15);
}
export const white = () => ground(P.glaze, { tone: mix(P.glaze, P.saffron, 0.25), o: 0.28 });

// Interlaced straps. Each path is a list of points; along it, crossings go
// alternately over and under.
export function lace(paths, w, c, edge, ew) {
  const hits = [], along = paths.map(() => []), parity = [];
  const seg = paths.map((p) => p.slice(1).map((q, i) => [p[i], q]));
  seg.forEach((A, i) => A.forEach(([p, q], m) => seg.forEach((B, j) => B.forEach(([a, b], n) => {
    if (j < i || (j === i && n <= m + 1)) return;
    const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [b[0] - a[0], b[1] - a[1]];
    const k = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(k) < 1e-6) return;
    const t = ((a[0] - p[0]) * d2[1] - (a[1] - p[1]) * d2[0]) / k;
    const u = ((a[0] - p[0]) * d1[1] - (a[1] - p[1]) * d1[0]) / k;
    if (t < 0.005 || t > 0.995 || u < 0.005 || u > 0.995) return;
    const hit = { i, j, at: [m + t, n + u], sin: Math.abs(k) / Math.hypot(...d1) / Math.hypot(...d2) };
    hits.push(hit); along[i].push([m + t, hit, 0]); along[j].push([n + u, hit, 1]);
  }))));
  along.forEach((list) => list.sort((x, y) => x[0] - y[0]).forEach(([, hit, side], n) => { (hit.n ||= [])[side] = n; }));
  // Every strap may start over or under; neighbours have to agree
  paths.forEach((_, start) => {
    if (parity[start] !== undefined) return;
    parity[start] = 0;
    for (const queue = [start]; queue.length;) {
      const i = queue.pop();
      for (const [, h, side] of along[i]) {
        const j = side ? h.i : h.j;
        if (parity[j] === undefined) { parity[j] = (1 + h.n[0] + h.n[1] + parity[i]) % 2; queue.push(j); }
      }
    }
  });
  const piece = (path, pos, reach) => {
    const walk = (dir) => {
      const out = [];
      let m = Math.floor(pos), left = reach, from = [0, 1].map((k) => path[m][k] + (path[m + 1][k] - path[m][k]) * (pos - m));
      for (let next = dir > 0 ? m + 1 : m; path[next]; next += dir) {
        const len = Math.hypot(path[next][0] - from[0], path[next][1] - from[1]);
        if (len >= left) { out.push([0, 1].map((k) => from[k] + ((path[next][k] - from[k]) * left) / len)); break; }
        out.push(path[next]); left -= len; from = path[next];
      }
      return out;
    };
    return line([...walk(-1).reverse(), ...walk(1)]);
  };
  const over = hits.map((h) => {
    const side = (h.n[0] + parity[h.i]) % 2 ? 1 : 0;
    const reach = ((w / 2 + ew) * (1 + Math.sqrt(Math.max(0, 1 - h.sin * h.sin)))) / h.sin;
    return [reach, reach + 2].map((r) => piece(paths[side ? h.j : h.i], h.at[side], r));
  });
  const layer = (d) => def(`<path d="${d}"/>`), ink = (id, col, width) => `<use href="#${id}" stroke="${col}" stroke-width="${width}"/>`;
  const all = layer(paths.map(line).join('')), low = layer(over.map((o) => o[0]).join('')), top = layer(over.map((o) => o[1]).join(''));
  return `<g fill="none" stroke-linejoin="round">${ink(all, edge, w + ew * 2)}${ink(all, c, w)}${ink(low, edge, w + ew * 2)}${ink(top, c, w)}</g>`;
}
