import * as THREE from 'three';
import { ALL_COLORS, COLORS } from '../core/catalog.js';
import { GLAZE, greyPips } from './palette.js';

const BISCUIT = '#8d8880';
const CREAM = '#f1e7d0';
const GILT = '#e5b44a';
const DARK = '#241a14';

const FACE = 128;
const PIPS = {
  1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};
export const pipSpots = (value) => PIPS[value].map((i) => [0.24 + (i % 3) * 0.26, 0.24 + Math.floor(i / 3) * 0.26]);
const pipRadius = (value) => (value === 1 ? 0.125 : 0.1);

const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

export function canvasOf(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Stains of the glaze, the same ones for every die on the same side
const stains = (seed) => cached(`stains${seed}`, () => {
  const canvas = canvasOf(FACE);
  const ctx = canvas.getContext('2d');
  let s = seed * 9301 + 49297;
  const next = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 70; i++) {
    const r = 2 + next() * 16;
    const x = next() * FACE;
    const y = next() * FACE;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = next() > 0.5 ? '255,240,215' : '20,10,5';
    g.addColorStop(0, `rgba(${tone},${0.13 * next()})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FACE, FACE);
  }
  return canvas;
});

const polygon = (ctx, points) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

function paintBody(ctx, colors) {
  const seam = () => { ctx.strokeStyle = CREAM; ctx.lineWidth = 0.022; ctx.stroke(); };
  if (colors.length === ALL_COLORS.length) {
    // Multicolour: the four glazes meet in the middle, as in a cuerda seca tile
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    COLORS.forEach((color, i) => {
      polygon(ctx, [corners[i], corners[(i + 1) % 4], [0.5, 0.5]]);
      ctx.fillStyle = GLAZE[color].body;
      ctx.fill();
      seam();
    });
  } else {
    ctx.fillStyle = GLAZE[colors[0]].body;
    ctx.fillRect(0, 0, 1, 1);
    if (colors.length > 1) {
      polygon(ctx, [[1, 0], [1, 1], [0, 1]]);
      ctx.fillStyle = GLAZE[colors[1]].body;
      ctx.fill();
      seam();
    }
  }
  if (colors.length === 1 && colors[0] === 'marble') {
    ctx.lineWidth = 0.014;
    for (const [a, b, c, d] of [[0.1, 0, 0.55, 1], [0.62, 0, 0.9, 1], [0, 0.55, 0.45, 0.3]]) {
      ctx.strokeStyle = 'rgba(92,98,112,.38)';
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.bezierCurveTo(a + 0.25, b + 0.3, c - 0.3, d - 0.25, c, d);
      ctx.stroke();
    }
  }
}

function star(ctx, radius) {
  const points = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? radius * 0.52 : radius;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
  });
  polygon(ctx, points);
}

function frame(ctx, inset, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.roundRect(inset, inset, 1 - 2 * inset, 1 - 2 * inset, 0.1);
  ctx.stroke();
}

// Border of a die that is heard once more: black for its numbers, of every colour for its colours
const BORDER = 0.095;
function border(ctx, tones) {
  const long = 1 / tones.length;
  ctx.save();
  ctx.translate(0.5, 0.5);
  for (let side = 0; side < 4; side++) {
    ctx.rotate(Math.PI / 2);
    tones.forEach((tone, i) => {
      ctx.fillStyle = tone;
      // They overlap a little so that nothing shows between them
      ctx.fillRect(-0.5 + i * long, -0.5, long + 0.004, BORDER);
    });
  }
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 0.014;
  ctx.strokeRect(BORDER - 0.5, BORDER - 0.5, 1 - 2 * BORDER, 1 - 2 * BORDER);
  ctx.restore();
}

// Never grey: two loops without end, in the gap that no number uses
function endless(ctx, y, scale = 1) {
  const path = () => {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const k = (0.15 * scale) / (1 + Math.sin(a) ** 2);
      ctx.lineTo(0.5 + k * Math.cos(a), y + k * 1.15 * Math.sin(a) * Math.cos(a));
    }
    ctx.closePath();
  };
  for (const [tone, width] of [[DARK, 0.07], ['#fffaf0', 0.04]]) {
    path();
    ctx.strokeStyle = tone;
    ctx.lineWidth = width * scale;
    ctx.stroke();
  }
}

// The corners of a joker, like the ones of a playing card
function anyNumber(ctx, inner, gild = false) {
  ctx.font = '600 100px "Source Serif 4", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  const far = 0.385 - inner * 1.15 - (gild ? 0.045 : 0);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.save();
    ctx.translate(0.5 + x * far, 0.5 + y * far);
    ctx.scale(0.0026, 0.0026);
    ctx.strokeText('?', 0, 6);
    ctx.fillText('?', 0, 6);
    ctx.restore();
  }
}

// tones: one, or several that share the pip out. twice: its points count double, so there are two. coin: it gives gold
function pip(ctx, x, y, r, tones, { twice, coin: gold, rim }) {
  if (twice) {
    const d = r * 0.52;
    for (const side of [-1, 1]) pip(ctx, x + side * d, y + side * d, r * 0.84, tones, { coin: gold, rim: rim ?? DARK });
    return;
  }
  if (gold) {
    for (const [tone, k] of [['#7a4f12', 1.24], [GILT, 1.1], ['#a87820', 0.72], ['#f0c766', 0.58]]) {
      ctx.beginPath();
      ctx.arc(x, y, r * k, 0, Math.PI * 2);
      ctx.fillStyle = tone;
      ctx.fill();
    }
    return;
  }
  const slice = (Math.PI * 2) / tones.length;
  tones.forEach((tone, i) => {
    ctx.beginPath();
    if (tones.length > 1) ctx.moveTo(x, y);
    ctx.arc(x, y, r, i * slice - Math.PI / 4, (i + 1) * slice - Math.PI / 4);
    ctx.fillStyle = tone;
    ctx.fill();
  });
  if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = 0.02; ctx.stroke(); }
}

// One face of a coloured die, with everything the kiln has done to it.
// look: colors, baked, wild (this face), grey, seed
export function paintFace(ctx, x, y, size, value, { colors, baked = {}, wild = false, grey = false, seed = 1 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();
  if (grey) { ctx.fillStyle = BISCUIT; ctx.fillRect(0, 0, 1, 1); } else paintBody(ctx, colors);
  ctx.drawImage(stains(seed), 0, 0, 1, 1);

  // An echo has the edge for itself, and the rest makes room
  const inner = baked.numberEcho || baked.colorEcho ? 0.075 : 0;
  const mixed = colors.length > 1;
  let ink = mixed ? CREAM : GLAZE[colors[0]].pip;
  let rim = mixed ? DARK : null;
  const wildFace = Boolean(wild && !grey);
  if (grey) rim = '#5d5850';
  else {
    if (baked.gild) frame(ctx, 0.05 + inner, GILT, 0.034);
    if (wildFace) {
      anyNumber(ctx, inner, Boolean(baked.gild));
      // Leave room for the top/bottom infinity loops when combined with eternal
      const radius = (baked.eternal ? 0.27 : 0.35) - inner * 0.65;
      star(ctx, radius);
      ctx.fillStyle = baked.gild ? GILT : CREAM;
      ctx.fill();
      ctx.strokeStyle = baked.gild ? '#7a4f12' : DARK;
      ctx.lineWidth = 0.024;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }
  if (baked.numberEcho) border(ctx, [DARK]);
  if (baked.colorEcho) border(ctx, COLORS.map((c) => GLAZE[c].body));
  if (baked.eternal && !grey) for (const y of [0.125, 0.875]) endless(ctx, y + Math.sign(0.5 - y) * inner * 0.8, inner ? 0.8 : 1);
  if (!wildFace) {
    const r = pipRadius(value);
    const fired = grey && greyPips(colors, value);
    pipSpots(value).forEach(([px, py], i) => {
      pip(ctx, px, py, r, fired ? fired[i] : [ink], { twice: baked.double, coin: baked.gild && !grey, rim });
    });
  }
  ctx.restore();
}

// A concave pip as seen by the normal map: it leans towards the centre along its rim
const dent = () => cached('dent', () => {
  const size = 48;
  const canvas = canvasOf(size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / (size / 2) - 1;
      const dy = (y + 0.5) / (size / 2) - 1;
      const dist = Math.hypot(dx, dy);
      const slope = dist < 1 ? 0.75 * dist ** 2 : 0;
      image.data.set([128 - dx * slope * 127, 128 + dy * slope * 127, 255 * Math.sqrt(Math.max(0.2, 1 - slope ** 2)), dist < 1 ? 255 : 0], (y * size + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
});

// The two textures of a die, repainted whenever it changes: colour and relief
export class Skin {
  constructor() {
    const texture = (size) => {
      const t = new THREE.CanvasTexture(canvasOf(size * 3, size * 2));
      t.flipY = false;
      t.anisotropy = 4;
      return t;
    };
    this.map = texture(FACE);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.normalMap = texture(FACE / 2);
  }

  // sides: the six faces in atlas order, as { value, wild }
  paint(sides, look) {
    const color = this.map.image.getContext('2d');
    const relief = this.normalMap.image.getContext('2d');
    const half = FACE / 2;
    relief.fillStyle = 'rgb(128,128,255)';
    relief.fillRect(0, 0, half * 3, half * 2);
    sides.forEach(({ value, wild }, i) => {
      const x = i % 3;
      const y = Math.floor(i / 3);
      paintFace(color, x * FACE, y * FACE, FACE, value, { ...look, wild, seed: i + 1 });
      if (wild && !look.grey) return;
      const r = pipRadius(value) * half * 1.05;
      for (const [px, py] of pipSpots(value)) relief.drawImage(dent(), (x + px) * half - r, (y + py) * half - r, 2 * r, 2 * r);
    });
    this.map.needsUpdate = this.normalMap.needsUpdate = true;
  }

  dispose() {
    this.map.dispose();
    this.normalMap.dispose();
  }
}

// ---- Figures of the unique dice ----

const SAND = '#dcb877';
const arrow = (ctx, angle, from, to) => {
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(from, -8);
  ctx.lineTo(to - 22, -8);
  ctx.lineTo(to - 22, -24);
  ctx.lineTo(to, 0);
  ctx.lineTo(to - 22, 24);
  ctx.lineTo(to - 22, 8);
  ctx.lineTo(from, 8);
  ctx.closePath();
  ctx.restore();
};
const WAYS = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

function coin(ctx, text) {
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fillStyle = GILT;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#8a5f1c';
  ctx.stroke();
  letters(ctx, text, 84, { fill: '#3a2410', edge: 'rgba(255,240,200,.5)' });
}

function letters(ctx, text, size, { fill, edge }, x = 64, width = 122) {
  ctx.font = `600 ${size}px "Source Serif 4", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size / 14;
  ctx.strokeStyle = edge;
  ctx.fillStyle = fill;
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(text);
  const y = (FACE + up - down) / 2;
  ctx.strokeText(text, x, y, width);
  ctx.fillText(text, x, y, width);
}

function drawFigure(ctx, id, value, extra, ink) {
  const outlined = (paint) => { ctx.fillStyle = paint; ctx.fill(); ctx.strokeStyle = ink.edge; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke(); };
  if (id === 'twin') {
    letters(ctx, String(value), 88, ink, 33, 60);
    letters(ctx, String(extra ?? (value % 6) + 1), 88, ink, 95, 60);
    ctx.fillStyle = ink.fill;
    ctx.fillRect(62, 22, 4, 84);
  } else if (id === 'mult') {
    letters(ctx, String(value), 88, ink, 47, 90);
    letters(ctx, '%', 52, ink, 109, 38);
  } else if (id === 'merchant') coin(ctx, String(value));
  else if (id === 'pick') {
    const ways = { cross: ['left', 'right', 'up', 'down'], row: ['left', 'right'] }[value] ?? [value];
    for (const way of ways) { arrow(ctx, WAYS[way], ways.length > 1 ? 8 : -52, ways.length > 1 ? 60 : 56); outlined(ink.fill); }
  } else if (id === 'brush') {
    const [way, shade] = value.split(':');
    ctx.save();
    if (way === 'col') { ctx.translate(128, 0); ctx.rotate(Math.PI / 2); }
    const shades = shade === 'all' ? COLORS : [shade];
    const thick = shades.length > 1 ? 21 : 52;
    ctx.lineCap = 'round';
    shades.forEach((color, i) => {
      const y = 64 + (i - (shades.length - 1) / 2) * thick;
      for (const [width, tone] of [[thick + 6, ink.edge], [thick, GLAZE[color].body]]) {
        ctx.strokeStyle = tone;
        ctx.lineWidth = width * (shades.length > 1 ? 0.9 : 1);
        ctx.beginPath();
        ctx.moveTo(22 + (i % 2) * 6, y + 3);
        ctx.quadraticCurveTo(64, y - 7, 106 - (i % 2) * 8, y);
        ctx.stroke();
      }
    });
    ctx.restore();
  } else if (id === 'imprint') {
    const [kind, color] = value.split(':');
    if (kind === 'double') letters(ctx, '×2', 84, ink);
    if (kind === 'gold') coin(ctx, '+2');
    if (kind === 'fragile') {
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4;
        const r = 7.2 * Math.sqrt(i);
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 5, 0, Math.PI * 2);
        ctx.fillStyle = i % 3 ? SAND : '#a97f45';
        ctx.fill();
      }
    }
    if (kind === 'glaze') {
      ctx.beginPath();
      ctx.moveTo(64, 8);
      ctx.bezierCurveTo(84, 44, 108, 58, 108, 84);
      ctx.arc(64, 78, 44, 0.1, Math.PI - 0.1);
      ctx.bezierCurveTo(20, 58, 44, 44, 64, 8);
      ctx.closePath();
      outlined(GLAZE[color].body);
    }
  } else if (AROUND[id]) {
    letters(ctx, String(value), 104, ink, 64, 62);
    AROUND[id](ctx, outlined);
  } else letters(ctx, String(value), String(value).length > 1 ? 98 : 140, ink);
}

const wedge = (ctx, x, y, angle, size = 15) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  polygon(ctx, [[size * 0.8, 0], [-size * 0.6, -size], [-size * 0.6, size]]);
  ctx.restore();
};
const tablet = (ctx, x, y, size) => { ctx.beginPath(); ctx.roundRect(x - size / 2, y - size / 2, size, size, size / 5); };
// What some of them do to the dice beside them, told around their number
const AROUND = {
  // Its number goes to the whole row, or up and down its column
  matrix: (ctx, draw) => { for (const [x, a] of [[14, Math.PI], [114, 0]]) { wedge(ctx, x, 64, a, 19); draw('#e9b84c'); } },
  steps: (ctx, draw) => { for (const [y, a] of [[11, -Math.PI / 2], [117, Math.PI / 2]]) { wedge(ctx, 64, y, a, 14); draw('#e9b84c'); } },
  // Every colour, along the diagonals
  glass: (ctx, draw) => COLORS.forEach((color, i) => { const [x, y] = [[16, 16], [112, 16], [112, 112], [16, 112]][i]; tablet(ctx, x, y, 25); draw(GLAZE[color].body); }),
  // The grey copies it leaves
  bud: (ctx, draw) => { for (const x of [13, 115]) { tablet(ctx, x, 64, 25); draw(BISCUIT); } },
  // A flame at every side
  kiln: (ctx, draw) => {
    for (const [x, y] of [[64, 14], [116, 66], [64, 118], [12, 66]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 15);
      ctx.bezierCurveTo(x + 14, y - 2, x + 11, y + 11, x, y + 11);
      ctx.bezierCurveTo(x - 11, y + 11, x - 14, y - 2, x, y - 15);
      draw('#f08a2c');
    }
  },
  compass: (ctx, draw) => { for (const [x, y, a] of [[64, 13, -1], [115, 64, 0], [64, 115, 1], [13, 64, 2]]) { wedge(ctx, x, y, (a * Math.PI) / 2, 13); draw('#e9b84c'); } },
  // Two arrows that go round
  invert: (ctx) => {
    for (const from of [-0.3, 0.7]) {
      for (const [tone, width] of [['rgba(255,248,230,.85)', 15], ['#2f5f9e', 9]]) {
        ctx.beginPath();
        ctx.arc(64, 64, 54, (from - 0.3) * Math.PI, (from + 0.3) * Math.PI);
        ctx.strokeStyle = ctx.fillStyle = tone;
        ctx.lineWidth = width;
        ctx.stroke();
        const a = (from + 0.32) * Math.PI;
        wedge(ctx, 64 + 54 * Math.cos(a), 64 + 54 * Math.sin(a), a + Math.PI / 2, width * 1.35);
        ctx.fill();
      }
    }
  },
  bridge: (ctx, draw) => { for (const x of [14, 114]) for (const y of [55, 74]) { ctx.beginPath(); ctx.rect(x - 12, y - 4, 24, 8); draw('#e9b84c'); } },
};

// Unique dice carry figures instead of pips, over bodies that come dressed from Blender
export function figure(id, value, extra, light) {
  return cached(`f${id}${value}${extra ?? ''}${light}`, () => {
    const canvas = canvasOf(FACE);
    drawFigure(canvas.getContext('2d'), id, value, extra, light
      ? { fill: '#fbf3e0', edge: 'rgba(16,10,7,.85)' } : { fill: '#1d130d', edge: 'rgba(255,248,230,.8)' });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}
