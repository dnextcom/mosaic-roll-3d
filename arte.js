import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { hasFace, powers } from './catalogo.js?v=esmaltes-34';
import { t } from './idioma.js?v=esmaltes-34';

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii = 0) {
    const r = Array.isArray(radii) ? Number(radii[0]) || 0 : Number(radii) || 0;
    const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
    return this;
  };
}

// Glazed ceramic dice for the «Taller» look. Every drawing works in a 256-unit square and is scaled to the canvas.
const GOLD = '#C9A227', GOLD_DARK = '#7E5F0F', INK = '#1A2340', CREAM = '#F1EADC', PORCELAIN = '#F6F3EC';
// Body and pip colour for each glaze index of catalogo.js: cobalt, saffron, emerald, terracotta, amethyst, marble, kintsugi.
const dieGlazes = [
  ['#24418F', CREAM], ['#D99A22', '#24418F'], ['#3F7A5C', CREAM], ['#A9472A', CREAM], ['#5B3E7A', CREAM], ['#ECEAE4', '#3A4150'], ['#EFE7D6', '#2E2A26'],
];
const stoneColors = ['#E0BE98', '#8E5D3C'];
const rainbowGlazes = [0, 1, 2, 3, 4].map(index => dieGlazes[index][0]);
const pipSpots = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]],
  5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]], 6: [[.27, .25], [.73, .25], [.27, .5], [.73, .5], [.27, .75], [.73, .75]] };
const pipRadius = .085;
const isPipValue = value => Number.isInteger(value) && value >= 1 && value <= 6;
// Geometry chamfer of each unique die: rounder or sharper bodies help tell them apart.
const relicCuts = { bud: .16, matrix: .105, glass: .23, twin: .15, steps: .075, seal: .19, kiln: .12, compass: .215, invert: .09,
  bridge: .175, imprint: .13, colossus: .2, mult: .165, pick: .14, merchant: .185, brush: .11 };
const specialUniques = new Set(['imprint', 'colossus', 'mult', 'pick', 'merchant', 'brush']);

// Seeded noise keeps every texture identical between rebuilds.
let seed = 1;
const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const speckle = (g, count, alpha) => {
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(0,0,0,${alpha * (.4 + noise())})`;
    dot(g, noise() * 256, noise() * 256, .4 + noise() * 1.4);
  }
};
const drawPips = (g, value, radius = pipRadius * 256 * .97) => { for (const [x, y] of pipSpots[value]) dot(g, x * 256, y * 256, radius); };
function roundedRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function star(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}
function spark(g, cx, cy, long, short, turn = 0) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn - Math.PI / 2 + i * Math.PI / 4, r = i % 2 ? short : long;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
}

// Real ceramic techniques for each kind of body. `mask` draws only the metallic parts, white on black.
const bodies = {
  solid: color => (g, mask) => { if (mask) return; g.fillStyle = color; g.fillRect(0, 0, 256, 256); speckle(g, 90, .05); },
  stone: () => (g, mask) => { if (mask) return; g.fillStyle = stoneColors[0]; g.fillRect(0, 0, 256, 256); speckle(g, 520, .05); },
  marble: () => (g, mask) => {
    if (mask) return;
    g.fillStyle = '#ECEAE4'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) {
      g.strokeStyle = `rgba(105,112,124,${.25 + noise() * .35})`; g.lineWidth = .8 + noise() * 2.6;
      g.beginPath(); g.moveTo(-10, noise() * 256); g.bezierCurveTo(77, noise() * 256, 154, noise() * 256, 266, noise() * 256); g.stroke();
    }
  },
  // Kintsugi: cream porcelain mended with veins of gold.
  kintsugi: () => (g, mask) => {
    if (!mask) { g.fillStyle = '#EFE7D6'; g.fillRect(0, 0, 256, 256); speckle(g, 50, .04); }
    g.strokeStyle = mask ? '#fff' : GOLD; g.lineWidth = 5; g.lineJoin = 'round';
    for (const path of [[[0, 70], [60, 92], [96, 150], [170, 166], [256, 214]], [[150, 0], [140, 52], [186, 96], [256, 104]], [[0, 196], [52, 186], [80, 256]]]) {
      g.beginPath(); path.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    }
  },
  // Dipped in two glazes: the chimera counts as both colours.
  dip: (a, b) => (g, mask) => {
    if (mask) return;
    g.fillStyle = a; g.fillRect(0, 0, 256, 256);
    g.beginPath(); g.moveTo(0, 256);
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, 138 + Math.sin(x / 22) * 9 + Math.sin(x / 9) * 3);
    g.lineTo(256, 256); g.closePath(); g.fillStyle = b; g.fill();
    g.strokeStyle = 'rgba(30,20,10,.25)'; g.lineWidth = 3; g.stroke(); speckle(g, 80, .05);
  },
  // Neriage: clays of every glaze kneaded together, for dice that count as all colours.
  neriage: colors => (g, mask) => {
    if (mask) return;
    g.fillStyle = colors[0]; g.fillRect(0, 0, 256, 256); g.lineWidth = 19;
    for (let i = 0; i < 18; i++) {
      g.strokeStyle = colors[i % colors.length]; g.beginPath();
      for (let x = -10; x <= 266; x += 6) g.lineTo(x, -14 + i * 16 + Math.sin(x / 28 + i * 1.3) * 10);
      g.stroke();
    }
    speckle(g, 60, .05);
  },
  obsidian: () => (g, mask) => {
    if (mask) return;
    g.fillStyle = '#0A0B0D'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = 'rgba(70,110,100,.18)'; g.lineWidth = 6 + noise() * 10;
      g.beginPath(); g.moveTo(-10, noise() * 256); g.lineTo(266, noise() * 256); g.stroke();
    }
  },
  // Manises lustre: a half-metallic sheen that shifts colour with the light.
  lustre: () => (g, mask) => {
    if (mask) { g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 256, 256); return; }
    g.fillStyle = '#D9C391'; g.fillRect(0, 0, 256, 256); speckle(g, 70, .04);
  },
};

// Everything needed to paint one face of an ordinary die.
function lookFor(spec, face, stone) {
  if (stone) return { body: bodies.stone(), ink: stoneColors[1], value: spec.faces[face] };
  const look = { gloss: .18 };
  const glaze = spec.tint ?? spec.glaze ?? 0;
  const [color, ink] = dieGlazes[glaze] ?? dieGlazes[0];
  look.ink = ink;
  if (spec.tint != null) look.body = bodies.solid(color);
  else if (spec.rainbow) Object.assign(look, { body: bodies.neriage(rainbowGlazes), ink: CREAM, ring: INK });
  else if (spec.second != null) Object.assign(look, { body: bodies.dip(color, dieGlazes[spec.second][0]), ink: CREAM, ring: INK });
  else if (glaze === 5) Object.assign(look, { body: bodies.marble(), gloss: .1 });
  else if (glaze === 6) Object.assign(look, { body: bodies.kintsugi(), metal: true });
  else look.body = bodies.solid(color);
  if (spec.obsidian) Object.assign(look, { body: bodies.obsidian(), ink: '#E9DFC8', gloss: .04, ring: null });
  if (spec.eternal) Object.assign(look, { body: bodies.lustre(), ink: '#5A3410', iridescent: true, metal: true, gloss: .16, ring: null });
  look.gild = hasFace(spec.gild, face);
  const value = spec.faces[face];
  if (hasFace(spec.wild, face) && !spec.numberChanged) look.glyph = 'star';
  const boost = hasFace(spec.boost, face) ? (spec.boostMult || 2) : 1;
  const mult = boost * (spec.sealed ? 2 : 1);
  if (mult > 1) look.glyph = `×${mult}`;
  // Dice with any ability wear a gold frame on every face, so they stand out in the hand.
  look.edge = Boolean(spec.gild || spec.boost || spec.wild || spec.eternal || spec.obsidian || spec.sealed);
  look.changed = Boolean(spec.numberChanged);
  look.metal = Boolean(look.metal || look.edge || look.gild || look.glyph);
  look.value = value;
  return look;
}

function paintFace(g, look, mask) {
  if (mask) { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); }
  look.body(g, mask);
  const metal = mask ? '#fff' : GOLD;
  if (look.edge) { g.strokeStyle = metal; g.lineWidth = 7; g.strokeRect(9, 9, 238, 238); }
  if (look.changed && !mask) {
    g.strokeStyle = look.ink; g.lineWidth = 4; g.setLineDash([12, 9]);
    roundedRect(g, 24, 24, 208, 208, 22); g.stroke(); g.setLineDash([]);
  }
  if (isPipValue(look.value)) {
    // Gold pips get a ring of the pip colour so they stay readable on saffron and marble.
    if (look.gild && !mask) { g.fillStyle = look.ink; drawPips(g, look.value, pipRadius * 256 * 1.2); }
    else if (look.ring && !mask) { g.fillStyle = look.ring; drawPips(g, look.value, pipRadius * 256 * 1.22); }
    g.fillStyle = look.gild ? metal : mask ? '#000' : look.ink;
    drawPips(g, look.value);
  } else {
    g.fillStyle = mask ? '#000' : look.ink; g.font = '700 96px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(look.value), 128, 136);
  }
  // Ability marks sit top-centre, the one spot no pip layout uses, outlined in the pip colour so gold reads on any glaze.
  if (look.glyph) {
    g.lineJoin = 'round';
    g.strokeStyle = mask ? '#fff' : look.ink; g.lineWidth = 7; g.fillStyle = metal;
    if (look.glyph === 'star') { star(g, 128, 44, 30); g.stroke(); g.fill(); }
    else {
      g.font = '700 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeText(look.glyph, 128, 46); g.fillText(look.glyph, 128, 46);
    }
  }
}

function drawArrow(g, angle, length, head, cy) {
  g.save(); g.translate(128, cy); g.rotate(angle);
  g.beginPath(); g.moveTo(-length, 0); g.lineTo(length, 0); g.moveTo(length - head, -head); g.lineTo(length, 0); g.lineTo(length - head, head); g.stroke();
  g.restore();
}

// Each unique die carries its own gold maker's mark, drawn as paths so it never depends on the phone's fonts.
function emblem(g, key, cx, cy, r, color) {
  g.save(); g.fillStyle = color; g.strokeStyle = color; g.lineWidth = r * .26; g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (...points) => { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  if (key === 'bud') {
    line([cx, cy + r], [cx, cy - r * .15]);
    g.beginPath(); g.ellipse(cx - r * .45, cy + r * .1, r * .5, r * .24, -.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + r * .45, cy - r * .15, r * .5, r * .24, .6, 0, Math.PI * 2); g.fill();
    dot(g, cx, cy - r * .55, r * .26);
  }
  if (key === 'matrix') { line([cx - r, cy - r * .32], [cx + r, cy - r * .32]); line([cx - r, cy + r * .32], [cx + r, cy + r * .32]); }
  if (key === 'glass') {
    line([cx, cy - r], [cx + r * .75, cy], [cx, cy + r], [cx - r * .75, cy], [cx, cy - r]);
    line([cx - r * .37, cy - r * .5], [cx + r * .37, cy + r * .5]); line([cx + r * .37, cy - r * .5], [cx - r * .37, cy + r * .5]);
  }
  if (key === 'twin') {
    roundedRect(g, cx - r, cy - r * .85, r * 1.15, r * 1.15, r * .2); g.stroke();
    roundedRect(g, cx - r * .15, cy - r * .3, r * 1.15, r * 1.15, r * .2); g.stroke();
  }
  if (key === 'steps') line([cx - r, cy + r], [cx - r, cy + r * .33], [cx - r * .33, cy + r * .33], [cx - r * .33, cy - r * .33], [cx + r * .33, cy - r * .33], [cx + r * .33, cy - r], [cx + r, cy - r]);
  if (key === 'seal') {
    g.beginPath(); g.arc(cx, cy, r * .88, 0, Math.PI * 2); g.stroke();
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) dot(g, cx + dx * r * .42, cy + dy * r * .42, r * .17);
  }
  if (key === 'kiln') {
    g.beginPath(); g.moveTo(cx, cy - r);
    g.bezierCurveTo(cx + r * .95, cy - r * .05, cx + r * .6, cy + r, cx, cy + r);
    g.bezierCurveTo(cx - r * .6, cy + r, cx - r * .95, cy - r * .05, cx, cy - r); g.fill();
  }
  if (key === 'compass') { spark(g, cx, cy, r * .62, r * .18, Math.PI / 4); spark(g, cx, cy, r, r * .2); }
  if (key === 'invert') {
    line([cx - r, cy], [cx + r, cy]);
    line([cx - r * .5, cy - r * .45], [cx - r, cy], [cx - r * .5, cy + r * .45]);
    line([cx + r * .5, cy - r * .45], [cx + r, cy], [cx + r * .5, cy + r * .45]);
  }
  if (key === 'bridge') {
    g.beginPath(); g.arc(cx, cy + r * .2, r * .75, Math.PI, 0); g.stroke();
    line([cx - r * .75, cy + r * .2], [cx - r * .75, cy + r]); line([cx + r * .75, cy + r * .2], [cx + r * .75, cy + r]);
  }
  if (key === 'imprint') {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = cx + dx * r * .52, y = cy + dy * r * .52, q = r * .4;
      g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.closePath(); g.fill();
    }
  }
  if (key === 'colossus') spark(g, cx, cy, r * 1.05, r * .28);
  if (key === 'mult') { line([cx - r * .7, cy - r * .7], [cx + r * .7, cy + r * .7]); line([cx + r * .7, cy - r * .7], [cx - r * .7, cy + r * .7]); }
  if (key === 'pick') { g.beginPath(); g.arc(cx, cy + r * .9, r * 1.15, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); line([cx, cy - r * .2], [cx, cy + r]); }
  if (key === 'merchant') { g.beginPath(); g.arc(cx, cy, r * .88, 0, Math.PI * 2); g.stroke(); dot(g, cx, cy, r * .36); }
  if (key === 'brush') {
    line([cx + r * .85, cy - r * .85], [cx - r * .05, cy + r * .05]);
    g.beginPath(); g.moveTo(cx - r * .25, cy - r * .1); g.lineTo(cx + r * .1, cy + r * .25); g.lineTo(cx - r * .95, cy + r * .95); g.closePath(); g.fill();
  }
  g.restore();
}

function goldCoin(g, x, y, r, mask) {
  g.fillStyle = mask ? '#fff' : GOLD; dot(g, x, y, r);
  if (!mask) { g.strokeStyle = GOLD_DARK; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * .66, 0, Math.PI * 2); g.stroke(); }
}

// The centre of a unique face: pips for ordinary values, a drawing for the special effects.
function uniqueContent(g, key, value, ink, mask) {
  const cy = 148;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (!specialUniques.has(key) || (key !== 'pick' && key !== 'brush' && key !== 'imprint' && !Number.isFinite(Number(value)))) {
    if (mask) return;
    g.fillStyle = ink;
    if (isPipValue(value)) drawPips(g, value);
    else { g.font = '700 96px Georgia, serif'; g.fillText(String(value), 128, cy + 4); }
    return;
  }
  if (key === 'merchant') {
    const spots = { 1: [[128, cy]], 2: [[100, cy], [156, cy]], 3: [[100, cy - 22], [156, cy - 22], [128, cy + 26]], 4: [[100, cy - 24], [156, cy - 24], [100, cy + 28], [156, cy + 28]] }[value] ?? [[128, cy]];
    spots.forEach(([x, y]) => goldCoin(g, x, y, 24, mask));
    return;
  }
  if (key === 'imprint' && value === 'double') { g.fillStyle = mask ? '#fff' : GOLD; g.font = '700 78px Georgia, serif'; g.fillText('×2', 128, cy); return; }
  if (key === 'imprint' && value === 'gold') {
    goldCoin(g, 98, cy, 28, mask);
    if (!mask) { g.fillStyle = ink; g.font = '700 54px Georgia, serif'; g.fillText('+2', 168, cy + 2); }
    return;
  }
  if (mask) return;
  g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 16; g.lineCap = 'round'; g.lineJoin = 'round';
  if (key === 'colossus') { g.font = '700 96px Georgia, serif'; g.fillText(String(value), 128, cy + 4); }
  else if (key === 'mult') { g.fillStyle = '#A9472A'; g.font = '700 52px Georgia, serif'; g.fillText(`+0,${String(value).padStart(2, '0')}×`, 128, cy); }
  else if (key === 'pick') {
    if (value === 'row') { g.beginPath(); g.moveTo(62, cy - 18); g.lineTo(194, cy - 18); g.moveTo(62, cy + 18); g.lineTo(194, cy + 18); g.stroke(); }
    else if (value === 'cross') for (const a of [0, 1, 2, 3]) drawArrow(g, a * Math.PI / 2, 44, 20, cy);
    else drawArrow(g, { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[value] ?? 0, 50, 28, cy);
  } else if (key === 'brush') {
    const [axis, shade] = String(value).split(':');
    const colors = shade === 'rainbow' ? rainbowGlazes.slice(0, 4) : [dieGlazes[Number(shade) || 0][0]];
    const row = axis === 'row', length = row ? 172 : 140, step = length / colors.length;
    colors.forEach((color, i) => {
      g.fillStyle = color;
      if (row) g.fillRect(42 + i * step, cy - 22, step + .5, 44); else g.fillRect(106, 80 + i * step, 44, step + .5);
    });
  } else if (key === 'imprint') {
    if (value === 'fragile') {
      g.setLineDash([12, 10]); g.lineWidth = 6; roundedRect(g, 70, cy - 56, 116, 112, 14); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#B8956A'; for (let i = 0; i < 26; i++) dot(g, 84 + noise() * 88, cy - 40 + noise() * 80, 3 + noise() * 3);
    } else {
      g.fillStyle = dieGlazes[Number(String(value).split(':')[1]) || 0][0];
      g.beginPath(); g.moveTo(128, cy - 58); g.bezierCurveTo(170, cy - 6, 168, cy + 50, 128, cy + 50); g.bezierCurveTo(88, cy + 50, 86, cy - 6, 128, cy - 58); g.fill();
    }
  }
}

// Unique dice are white porcelain with a thick gold frame and a maker's mark, unlike any ordinary die.
function paintUnique(g, spec, face, stone, mask) {
  const value = spec.faces[face];
  const tinted = !stone && spec.tint != null;
  const metal = mask ? '#fff' : stone ? stoneColors[1] : GOLD;
  if (mask) { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); }
  else if (stone) bodies.stone()(g, false);
  else { g.fillStyle = tinted ? dieGlazes[spec.tint][0] : PORCELAIN; g.fillRect(0, 0, 256, 256); speckle(g, 40, .03); }
  if (!stone || !mask) { g.strokeStyle = metal; g.lineWidth = 26; g.strokeRect(13, 13, 230, 230); }
  // The maker's mark is a deeper gold than the frame so it reads against the white porcelain.
  if (!stone || !mask) emblem(g, spec.unique, 128, 54, 26, mask || stone ? metal : '#8C6A12');
  const ink = stone ? stoneColors[1] : tinted ? CREAM : spec.echo ? '#157769' : INK;
  uniqueContent(g, spec.unique, value, ink, mask || false);
  if (spec.sealed && !stone) { g.fillStyle = mask ? '#fff' : GOLD; g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('×2', 128, 214); }
  if (spec.numberChanged && !mask) { g.strokeStyle = ink; g.lineWidth = 4; g.setLineDash([12, 9]); roundedRect(g, 40, 40, 176, 176, 18); g.stroke(); g.setLineDash([]); }
}

// The upgrade token sold in the market for a combo: porcelain with a gold frame.
function paintCombo(g, spec) {
  g.fillStyle = PORCELAIN; g.fillRect(0, 0, 256, 256); speckle(g, 40, .03);
  g.strokeStyle = GOLD; g.lineWidth = 18; g.strokeRect(9, 9, 238, 238);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
  g.font = '700 26px Georgia, serif'; g.fillText(String(spec.name || 'Combo').toUpperCase(), 128, 74, 200);
  g.font = '700 60px Georgia, serif'; g.fillText(`${spec.level || 1}`, 92, 146);
  g.fillStyle = GOLD; g.font = '700 44px Georgia, serif'; g.fillText('→', 132, 144);
  g.fillStyle = '#A9472A'; g.font = '700 60px Georgia, serif'; g.fillText(`${spec.nextLevel || 2}`, 174, 146);
  g.fillStyle = GOLD; star(g, 128, 206, 18);
}

// Draws one face. `size` is the canvas size in pixels; `mask` gives the metalness map instead of the colour.
function dieFace(spec, face, stone, size = 128, mask = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.scale(size / 256, size / 256);
  seed = 7 + face * 131 + (spec.glaze ?? 0) * 17;
  if (spec.combo) paintCombo(g, spec);
  else if (spec.unique) paintUnique(g, spec, face, stone, mask);
  else paintFace(g, lookFor(spec, face, stone), mask);
  return canvas;
}

const needsMetal = (spec, stone) => !stone && Boolean(spec.unique || spec.combo || spec.gild || spec.boost || spec.wild || spec.eternal || spec.obsidian || spec.sealed || spec.glaze === 6);

// Shallow dimples where the pips sit, shared by every face that shows the same value.
const pipNormals = new Map();
function pipNormal(value) {
  if (!isPipValue(value)) return null;
  if (pipNormals.has(value)) return pipNormals.get(value);
  const size = 128;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let depth = 0;
    for (const [px, py] of pipSpots[value]) {
      const r = Math.hypot(x / size - px, y / size - py) / pipRadius;
      if (r < 1) depth = Math.max(depth, (Math.cos(Math.PI * r) + 1) / 2);
    }
    height[y * size + x] = -depth;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const image = g.createImageData(size, size);
  const k = 3.5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const left = Math.max(0, x - 1), right = Math.min(size - 1, x + 1), up = Math.max(0, y - 1), down = Math.min(size - 1, y + 1);
    const nx = (height[y * size + left] - height[y * size + right]) * k, ny = (height[down * size + x] - height[up * size + x]) * k;
    const length = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    image.data[i] = (nx / length * .5 + .5) * 255; image.data[i + 1] = (ny / length * .5 + .5) * 255;
    image.data[i + 2] = (1 / length * .5 + .5) * 255; image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.NoColorSpace;
  pipNormals.set(value, map);
  return map;
}

function texture(canvas, color = true) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.anisotropy = 4;
  return map;
}

const portraits = new WeakMap();

// Flat picture of one face, with rounded corners and a soft glaze highlight, for menus, the market and the guides.
export function diePicture(spec, face = 0, stone = false) {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.save();
  g.beginPath(); g.roundRect(4, 4, size - 8, size - 8, size * .17); g.clip();
  g.drawImage(dieFace(spec, face, stone, size), 0, 0);
  if (needsMetal(spec, stone)) {
    // The flat picture has no light to reflect, so metal parts get a warm sheen instead.
    const sheen = g.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, 'rgba(255,255,255,.16)'); sheen.addColorStop(.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.12)');
    g.fillStyle = sheen; g.fillRect(0, 0, size, size);
  }
  const shade = g.createRadialGradient(size * .32, size * .26, size * .05, size * .5, size * .5, size * .78);
  shade.addColorStop(0, 'rgba(255,255,255,.22)'); shade.addColorStop(.55, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = shade; g.fillRect(0, 0, size, size);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(4, 4, size - 8, size - 8, size * .17); g.stroke();
  return canvas.toDataURL();
}

// The most telling face of a die: the first one with an ability mark, if any.
export function diePortrait(spec) {
  if (!portraits.has(spec)) {
    const mark = spec.gild | spec.boost | spec.wild;
    const marked = spec.faces.findIndex((_, index) => hasFace(mark, index));
    portraits.set(spec, diePicture(spec, Math.max(0, marked)));
  }
  return portraits.get(spec);
}

export class DiceArt {
  constructor() {
    this.geometry = new RoundedBoxGeometry(.86, .86, .86, 4, .12);
    this.relicGeometry = Object.fromEntries(Object.entries(relicCuts).map(([key, cut]) => [key, new RoundedBoxGeometry(.86, .86, .86, 4, cut)]));
    this.cache = new Map();
  }

  create(spec, stone = false) {
    const key = JSON.stringify([stone, spec.faces, spec.unique, spec.numberChanged, Boolean(spec.obsidian), stone ? 0 : [spec.glaze, spec.second, spec.boost, spec.boostMult, spec.gild, spec.wild, spec.eternal, spec.rainbow, spec.tint, spec.echo, spec.sealed]]);
    let item = this.cache.get(key);
    if (!item) {
      const metal = needsMetal(spec, stone);
      const iridescent = !stone && !spec.unique && Boolean(spec.eternal);
      const rough = stone ? .93 : spec.unique ? .14 : spec.obsidian ? .04 : spec.eternal ? .16 : spec.glaze === 5 ? .1 : .18;
      // Material slots +x, −x, +y, −y, +z, −z show these face indices.
      const materials = [2, 3, 0, 5, 1, 4].map(face => {
        const special = spec.unique && specialUniques.has(spec.unique);
        return new THREE.MeshPhysicalMaterial({
          map: texture(dieFace(spec, face, stone)),
          metalnessMap: metal ? texture(dieFace(spec, face, stone, 128, true), false) : null,
          metalness: metal ? 1 : 0,
          normalMap: special || spec.combo ? null : pipNormal(spec.faces[face]),
          normalScale: new THREE.Vector2(1.1, 1.1),
          roughness: rough,
          // A softer coat keeps reflections from washing out pips and marks at the playing angle.
          clearcoat: stone ? 0 : .6,
          clearcoatRoughness: .2,
          envMapIntensity: .8,
          iridescence: iridescent ? 1 : 0,
          iridescenceIOR: 1.8,
          iridescenceThicknessRange: [120, 420],
        });
      });
      item = { count: 0, materials };
      this.cache.set(key, item);
    }
    item.count++;
    const mesh = new THREE.Mesh(spec.unique ? this.relicGeometry[spec.unique] ?? this.geometry : this.geometry, item.materials);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.art = key;
    return mesh;
  }

  release(mesh) {
    const key = mesh.userData.art;
    const item = this.cache.get(key);
    if (!item || --item.count) return;
    // Normal maps are shared between dice, so only the face and metal maps are freed.
    item.materials.forEach(material => { material.map.dispose(); material.metalnessMap?.dispose(); material.dispose(); });
    this.cache.delete(key);
  }

  createPlateMesh(comboKey, level = 1, size = 1) {
    return createPlateMesh(comboKey, level, size);
  }
}

const tiles = new Map();

// Power tiles: a pictogram of what triggers the tile above, and what it gives below.
// Reward colours: cobalt adds base points, terracotta adds to the multiplier, gold gives coins, grey changes a rule.
const tileInk = { ink: '#1E2A52', base: '#24418F', mult: '#A9472A', gold: '#8C6A12', rule: '#6E625A', cobalt: '#24418F', saffron: '#D99A22', emerald: '#3F7A5C', terra: '#A9472A', stone: '#D9B48F' };
// Frame colour by rarity: common, uncommon, rare, epic, legendary.
const rarityFrames = ['#7D8794', '#3F7A5C', '#24418F', '#6E3B5C', '#B08A2E', '#C9A227'];
function dieIcon(g, cx, cy, s, value, fill = '#FFFFFF', pip = tileInk.ink, stroke = tileInk.ink) {
  roundedRect(g, cx - s / 2, cy - s / 2, s, s, s * .18); g.fillStyle = fill; g.fill();
  g.lineWidth = Math.max(2, s * .05); g.strokeStyle = stroke; g.stroke();
  g.fillStyle = pip;
  for (const [px, py] of pipSpots[value]) dot(g, cx - s / 2 + px * s, cy - s / 2 + py * s, s * .085);
}
const stoneIcon = (g, cx, cy, s, value) => dieIcon(g, cx, cy, s, value, tileInk.stone, '#7A4B2E', '#9C7350');
function coin(g, cx, cy, r) {
  g.fillStyle = GOLD; dot(g, cx, cy, r);
  g.strokeStyle = GOLD_DARK; g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(cx, cy, r * .62, 0, Math.PI * 2); g.stroke();
}
function chiselIcon(g, cx, cy, s) {
  g.save(); g.translate(cx, cy); g.rotate(-Math.PI / 4);
  roundedRect(g, -s * .1, -s * .5, s * .2, s * .52, s * .06); g.fillStyle = '#8A5A36'; g.fill();
  g.beginPath(); g.moveTo(-s * .08, s * .04); g.lineTo(s * .08, s * .04); g.lineTo(s * .11, s * .46); g.lineTo(-s * .11, s * .46); g.closePath();
  g.fillStyle = '#7C8794'; g.fill();
  g.restore();
}
const squares = (g, colors, cx, cy, s = 38, gap = 6) => colors.forEach((color, i) => {
  const x = cx - (colors.length * (s + gap) - gap) / 2 + i * (s + gap);
  roundedRect(g, x, cy - s / 2, s, s, 6); g.fillStyle = color; g.fill();
});
function gridIcon(g, cx, cy, cols, rows, s, fillAt) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = cx - (cols * (s + 5) - 5) / 2 + c * (s + 5), y = cy - (rows * (s + 5) - 5) / 2 + r * (s + 5), fill = fillAt(c, r);
    roundedRect(g, x, y, s, s, 4);
    if (fill) { g.fillStyle = fill; g.fill(); } else { g.strokeStyle = tileInk.ink; g.lineWidth = 2.5; g.stroke(); }
  }
}
function hourglassIcon(g, cx, cy, s) {
  g.fillStyle = tileInk.ink; g.fillRect(cx - s * .36, cy - s * .5, s * .72, 7); g.fillRect(cx - s * .36, cy + s * .5 - 7, s * .72, 7);
  g.beginPath(); g.moveTo(cx - s * .3, cy - s * .42); g.lineTo(cx + s * .3, cy - s * .42); g.lineTo(cx, cy); g.closePath(); g.fillStyle = tileInk.terra; g.fill();
  g.beginPath(); g.moveTo(cx - s * .3, cy + s * .42); g.lineTo(cx + s * .3, cy + s * .42); g.lineTo(cx, cy); g.closePath(); g.strokeStyle = tileInk.ink; g.lineWidth = 3; g.stroke();
}
function nasrid(g, cx, cy, r) {
  for (const turn of [0, Math.PI / 4]) {
    g.save(); g.translate(cx, cy); g.rotate(turn); g.fillStyle = turn ? tileInk.cobalt : GOLD;
    g.fillRect(-r * .7, -r * .7, r * 1.4, r * 1.4); g.restore();
  }
  g.fillStyle = '#F4EFE6'; dot(g, cx, cy, r * .32);
}
function rainbowDie(g, cx, cy, s) {
  const h = s / 2;
  [[tileInk.cobalt, -1, -1], [tileInk.saffron, 0, -1], [tileInk.emerald, -1, 0], [tileInk.terra, 0, 0]].forEach(([color, ix, iy]) => { g.fillStyle = color; g.fillRect(cx + ix * h, cy + iy * h, h, h); });
  roundedRect(g, cx - h, cy - h, s, s, s * .18); g.lineWidth = 5; g.strokeStyle = tileInk.ink; g.stroke();
  g.fillStyle = CREAM; dot(g, cx, cy, s * .1);
}
const four = [tileInk.cobalt, tileInk.saffron, tileInk.emerald, tileInk.terra];
// [pictogram, reward label, reward kind]. Labels in words go through the translation table.
const tilePictures = {
  chisel: [g => chiselIcon(g, 128, 104, 118), '+1', 'rule'],
  midas: [g => { chiselIcon(g, 104, 104, 100); coin(g, 172, 128, 26); }, '+2', 'gold'],
  aces: [g => dieIcon(g, 128, 104, 92, 1), '+5', 'base'],
  sixes: [g => dieIcon(g, 128, 104, 92, 6), '+4', 'base'],
  fourfold: [g => [2, 3, 4, 5].forEach((value, i) => dieIcon(g, 62 + i * 44, 104, 40, value)), '+7', 'base'],
  colonnade: [g => [0, 1, 2].forEach(i => dieIcon(g, 128, 58 + i * 46, 42, 4)), '+3', 'base'],
  acanthus: [g => [3, 4, 5].forEach((value, i) => dieIcon(g, 78 + i * 50, 134 - i * 30, 46, value)), '+5', 'base'],
  doublePair: [g => [[96, 80, 2], [144, 80, 2], [96, 128, 5], [144, 128, 5]].forEach(([x, y, value]) => dieIcon(g, x, y, 42, value)), '+12', 'base'],
  corners: [g => gridIcon(g, 128, 104, 4, 3, 30, (c, r) => (c === 0 || c === 3) && (r === 0 || r === 2) ? tileInk.cobalt : null), '+5', 'base'],
  glazedSteps: [g => [3, 4, 5].forEach((value, i) => dieIcon(g, 78 + i * 50, 134 - i * 30, 46, value, tileInk.cobalt, CREAM)), '+0,15×', 'mult'],
  cobalt: [g => dieIcon(g, 128, 104, 92, 4, tileInk.cobalt, CREAM), '+0,15×', 'mult'],
  saffron: [g => dieIcon(g, 128, 104, 92, 4, tileInk.saffron, tileInk.ink), '+4', 'base'],
  emerald: [g => dieIcon(g, 128, 104, 92, 4, tileInk.emerald, CREAM), '+0,12×', 'mult'],
  terracotta: [g => dieIcon(g, 128, 104, 92, 4, tileInk.terra, CREAM), '+6', 'base'],
  frieze: [g => squares(g, [tileInk.cobalt, tileInk.cobalt, tileInk.cobalt, tileInk.cobalt], 128, 104), '+0,25×', 'mult'],
  prism: [g => squares(g, four, 128, 104), '+0,15×', 'mult'],
  patience: [g => hourglassIcon(g, 128, 104, 104), '+1', 'gold'],
  lattice: [g => { squares(g, [tileInk.cobalt, tileInk.cobalt, tileInk.cobalt], 128, 92); squares(g, [tileInk.cobalt, tileInk.saffron, tileInk.terra], 128, 140, 30, 6); }, '3 bastan', 'rule'],
  mortar: [g => {
    stoneIcon(g, 128, 104, 92, 5);
    g.strokeStyle = GOLD; g.lineWidth = 5; g.beginPath(); g.moveTo(84, 70); g.lineTo(112, 100); g.lineTo(104, 116); g.lineTo(146, 140); g.lineTo(172, 132); g.stroke();
  }, 'suman', 'rule'],
  basalt: [g => { stoneIcon(g, 98, 104, 58, 3); stoneIcon(g, 160, 104, 58, 5); }, '+0,08×', 'mult'],
  livingGlaze: [g => {
    stoneIcon(g, 128, 104, 92, 4);
    g.save(); roundedRect(g, 82, 58, 92, 92, 16); g.clip(); g.fillStyle = tileInk.cobalt; g.fillRect(82, 58, 92, 40); g.restore();
  }, 'color', 'rule'],
  symmetry: [g => {
    [[86, 82], [86, 128], [170, 82], [170, 128]].forEach(([x, y]) => dieIcon(g, x, y, 40, 2));
    g.setLineDash([8, 7]); g.strokeStyle = tileInk.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 52); g.lineTo(128, 156); g.stroke(); g.setLineDash([]);
  }, '+0,45×', 'mult'],
  chiselDust: [g => {
    chiselIcon(g, 108, 96, 96);
    g.fillStyle = tileInk.stone; for (const [x, y, r] of [[160, 140, 10], [178, 122, 7], [150, 158, 6], [184, 150, 8]]) dot(g, x, y, r);
  }, '+0,12×', 'mult'],
  alhambra: [g => gridIcon(g, 128, 104, 4, 3, 30, (c, r) => four[(c + r) % 4]), '×1,35', 'mult'],
  stainedGlass: [g => rainbowDie(g, 128, 104, 92), '+0,20×', 'mult'],
  nasridStar: [g => nasrid(g, 128, 104, 52), '×1,30', 'mult'],
};

export function tileArt(key) {
  if (tiles.has(key)) return tiles.get(key);
  const [draw, reward, kind] = tilePictures[key] ?? [() => {}, '', 'rule'];
  const frame = rarityFrames[powers[key]?.rarity ?? 0] ?? rarityFrames[0];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const g = canvas.getContext('2d');
  g.scale(192 / 256, 192 / 256);
  seed = 11;
  g.fillStyle = '#F4EFE6'; g.fillRect(0, 0, 256, 256); speckle(g, 40, .025);
  g.strokeStyle = frame; g.lineWidth = 12; g.strokeRect(6, 6, 244, 244);
  g.lineWidth = 2; g.strokeRect(18, 18, 220, 220);
  draw(g);
  const label = /^[+×]/.test(reward) ? reward : t(reward);
  const small = label.length > 6 || kind === 'rule';
  g.font = `700 ${small ? 34 : 46}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = tileInk[kind];
  if (kind === 'gold') { coin(g, 98, 208, 18); g.fillText(label, 150, 210); } else g.fillText(label, 128, 210, 216);
  const result = { map: texture(canvas), url: canvas.toDataURL(), accent: frame };
  tiles.set(key, result);
  return result;
}

const cellTiles = new Map();

export function cellTileArt(mod) {
  if (!mod) return null;
  const key = mod.type === 'glaze' ? `glaze-${mod.color}` : mod.type;
  if (cellTiles.has(key)) return cellTiles.get(key);
  const glazeColor = dieGlazes[mod.color]?.[0] ?? dieGlazes[0][0];
  // Special cells are cream tiles with a coloured frame that names their effect, readable even under a die.
  const styles = {
    fragile: { bg: '#F2ECDF', border: '#A9472A', accent: '#B8956A', ink: '#5A3410' },
    double: { bg: '#F4EFE6', border: GOLD, accent: GOLD, ink: INK },
    gold: { bg: '#F4EFE6', border: GOLD, accent: GOLD, ink: '#5A3410' },
    portal: { bg: '#2B2140', border: '#6E3B5C', accent: '#D99A22', ink: CREAM },
    petrify: { bg: stoneColors[0], border: stoneColors[1], accent: '#7A4B2E', ink: '#4A2F1E' },
    locked: { bg: '#E6DED0', border: INK, accent: '#A9472A', ink: INK },
    glaze: { bg: '#F4EFE6', border: glazeColor, accent: glazeColor, ink: INK },
  };
  const s = styles[mod.type] || styles.double;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.scale(.5, .5);
  seed = 5;
  ctx.fillStyle = s.bg; ctx.fillRect(0, 0, 256, 256); speckle(ctx, 50, .04);
  ctx.strokeStyle = s.border; ctx.lineWidth = 20; ctx.strokeRect(10, 10, 236, 236);
  ctx.strokeStyle = s.accent; ctx.lineWidth = 4; ctx.strokeRect(30, 30, 196, 196);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (mod.type === 'fragile') {
    ctx.strokeStyle = s.ink; ctx.lineWidth = 7; ctx.setLineDash([14, 10]); ctx.strokeRect(68, 68, 120, 120); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(56, 60); ctx.lineTo(112, 116); ctx.lineTo(96, 144); ctx.lineTo(196, 200);
    ctx.moveTo(192, 64); ctx.lineTo(132, 124); ctx.lineTo(148, 164); ctx.lineTo(68, 196); ctx.stroke();
  } else if (mod.type === 'double') {
    ctx.fillStyle = GOLD; dot(ctx, 128, 128, 68);
    ctx.fillStyle = INK; ctx.font = '700 68px Georgia, serif'; ctx.fillText('×2', 128, 132);
  } else if (mod.type === 'gold') {
    coin(ctx, 128, 128, 68);
    ctx.fillStyle = s.ink; ctx.font = '700 60px Georgia, serif'; ctx.fillText('+2', 128, 132);
  } else if (mod.type === 'glaze') {
    ctx.fillStyle = glazeColor;
    ctx.beginPath(); ctx.moveTo(128, 52); ctx.bezierCurveTo(186, 124, 184, 200, 128, 200); ctx.bezierCurveTo(72, 200, 70, 124, 128, 52); ctx.fill();
  } else if (mod.type === 'portal') {
    for (const [r, color, w] of [[84, '#6E3B5C', 10], [60, s.accent, 8], [36, CREAM, 6]]) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = s.accent; dot(ctx, 128, 128, 16);
  } else if (mod.type === 'petrify') {
    ctx.fillStyle = '#9C7350'; dot(ctx, 128, 128, 68);
    ctx.strokeStyle = s.ink; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(84, 84); ctx.lineTo(128, 128); ctx.lineTo(172, 92); ctx.moveTo(128, 128); ctx.lineTo(104, 176); ctx.stroke();
  } else if (mod.type === 'locked') {
    ctx.strokeStyle = s.accent; ctx.lineWidth = 10; ctx.strokeRect(48, 48, 160, 160);
  }
  const result = { map: texture(canvas), url: canvas.toDataURL(), accent: s.accent };
  cellTiles.set(key, result);
  return result;
}

const plates = new Map();

// Mastery plates: a cobalt-rimmed Manises plate with the pattern of its combo and one gold dot per level.
export function plateArt(key, level = 1) {
  const cacheKey = `${key}-${level}`;
  if (plates.has(cacheKey)) return plates.get(cacheKey);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  const rim = '#24418F', ink = rim, glazeColors = ['#24418F', '#D99A22', '#3F7A5C', '#A9472A'];
  g.fillStyle = '#F4EFE6'; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = rim; g.lineWidth = 20; g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#F4EFE6';
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; dot(g, 128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108, 4); }
  const shown = Math.min(level, 8);
  g.fillStyle = GOLD;
  for (let i = 0; i < shown; i++) dot(g, 128 + (i - (shown - 1) / 2) * 20, 206, 7);
  const square = (x, y, s, color) => { g.fillStyle = color; g.fillRect(x - s / 2, y - s / 2, s, s); };
  g.fillStyle = ink;
  if (key === 'pair') { dot(g, 100, 124, 14); dot(g, 156, 124, 14); }
  if (key === 'trio') { dot(g, 90, 124, 13); dot(g, 128, 124, 13); dot(g, 166, 124, 13); }
  if (key === 'quartet') { dot(g, 104, 100, 13); dot(g, 152, 100, 13); dot(g, 104, 148, 13); dot(g, 152, 148, 13); }
  if (key === 'straight' || key === 'longStraight') {
    const n = key === 'straight' ? 3 : 4;
    for (let i = 0; i < n; i++) g.fillRect(128 - n * 15 + i * 30, 164 - (i + 1) * 22, 22, (i + 1) * 22);
  }
  if (key === 'line') for (let i = 0; i < 4; i++) square(83 + i * 30, 124, 22, ink);
  if (key === 'mono') for (let i = 0; i < 4; i++) square(83 + i * 30, 124, 22, glazeColors[0]);
  if (key === 'chromatic') for (let i = 0; i < 4; i++) square(83 + i * 30, 124, 22, glazeColors[i]);
  if (key === 'panel') for (let i = 0; i < 9; i++) square(98 + (i % 3) * 30, 94 + Math.floor(i / 3) * 30, 22, ink);
  const result = { map: texture(canvas), url: canvas.toDataURL(), canvas };
  plates.set(cacheKey, result);
  return result;
}

export function platePortrait(spec) {
  const comboKey = spec.combo ?? spec.key;
  const level = spec.nextLevel ?? spec.level ?? 1;
  return plateArt(comboKey, level).url;
}

export function createPlateMesh(comboKey, level = 1, size = 1) {
  const art = plateArt(comboKey, level);
  const group = new THREE.Group();

  const radius = 0.44 * size;
  const height = 0.07 * size;
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.9, height, 32);

  const sideMat = new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
  const topMat = new THREE.MeshStandardMaterial({
    map: art.map,
    roughness: 0.22,
    metalness: 0.15,
  });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x825433, roughness: 0.65 });

  const plateMesh = new THREE.Mesh(geometry, [sideMat, topMat, backMat]);
  plateMesh.rotation.x = Math.PI / 2 - 0.32;
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  group.add(plateMesh);

  // Atril de latón
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xa87332, roughness: 0.35, metalness: 0.7 });
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.36 * size, 0.03 * size, 0.22 * size), brassMat);
  foot.position.set(0, -0.38 * size, 0.02 * size);
  group.add(foot);
  for (const sign of [-1, 1]) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.04 * size, 0.08 * size, 0.04 * size), brassMat);
    tab.position.set(sign * 0.15 * size, -0.34 * size, 0.11 * size);
    group.add(tab);
  }
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * size, 0.018 * size, 0.42 * size, 8), brassMat);
  strut.position.set(0, -0.22 * size, -0.10 * size);
  strut.rotation.x = -0.35;
  group.add(strut);

  group.userData = { combo: comboKey, level, isPlate: true };
  return group;
}

