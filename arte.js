import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { glazes, hasFace, powers, rarities } from './catalogo.js?v=cuerda-1';
import { INK, clays, glaze as glazed, outlined, brushed, cell, starPath, discPath, petalPath } from './esmalte.js?v=cuerda-1';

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

const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const stoneGlaze = { color: '#9c978c', light: '#c9c3b4', darkPips: true };
const rainbow = ['#e2603f', '#f0b02c', '#38a86c', '#3b83dc', '#8d4fc9', '#e0699f'];
// Faces are drawn on a 128-unit grid at twice the resolution, so the ink lines stay sharp up close.
const FACE = 128, SHARP = 2;
// The devices correspond to the powers and stay legible on every face.
const relics = {
  bud:     { light: '#edf5d6', color: '#9ad187', ink: '#184e35', trim: '#34784d', cut: .16, device: 'M64 35V26 M64 33Q46 33 39 17Q57 16 64 30Q71 16 89 17Q82 33 64 33 M29 94Q16 83 17 66 M99 94Q112 83 111 66' },
  matrix:  { light: '#f4cbdc', color: '#dd8eaa', ink: '#5b193d', trim: '#993c69', cut: .105, device: 'M40 17H88 M35 25H93 M42 33H86 M13 52H27 M13 61H27 M101 52H115 M101 61H115 M24 102H104' },
  glass:   { light: '#e0f6f8', color: '#8fcbe1', ink: '#193f65', trim: '#347c9c', cut: .23, device: 'M64 12 103 51 110 44 79 13 M49 13 18 44 25 51 64 12 M13 65 42 94 28 108 M115 65 86 94 100 108 M42 94 64 113 86 94' },
  twin:    { light: '#f7eadd', color: '#d9a9aa', ink: '#4e2948', trim: '#8c4d73', cut: .15, device: 'M64 24 49 13 34 24 49 35Z M64 24 79 13 94 24 79 35Z M25 47V87 M31 47V87 M97 47V87 M103 47V87' },
  steps:   { light: '#e5e3fe', color: '#b0a9e0', ink: '#352568', trim: '#6356a1', cut: .075, device: 'M36 31H49V25H61V19H73V13H91 M18 75H28V60H38V45 M90 86H100V71H110V56 M34 105H49V99H63V93' },
  kiln:    { light: '#ffddd0', color: '#ed9b70', ink: '#6c2a20', trim: '#aa422e', cut: .12, device: 'M64 12Q55 21 57 29Q46 25 48 36H80Q86 25 71 17Q75 26 67 29Q69 19 64 12 M21 87Q20 69 30 56 M107 87Q108 69 98 56 M34 107Q64 97 94 107' },
  compass: { light: '#dbf2e7', color: '#83c8b3', ink: '#14524e', trim: '#258477', cut: .215, device: 'M64 11 69 22 80 27 69 32 64 43 59 32 48 27 59 22Z M18 61V76 M14 68H24 M110 61V76 M104 68H114 M64 98V113 M54 105H74' },
  invert:  { light: '#f4ecc9', color: '#d4c284', ink: '#48461f', trim: '#6d7737', cut: .09, device: 'M81 18H47L54 12 M47 18 54 24 M47 33H81L74 27 M81 33 74 39 M16 50 27 43 M16 77 27 70 M101 63 112 56 M101 90 112 83' },
  bridge:  { light: '#f6dfcf', color: '#d4a08b', ink: '#582e32', trim: '#974b47', cut: .175, device: 'M34 36V32Q64 0 94 32V36 M48 36V33Q64 16 80 33V36 M35 100Q43 94 51 100T67 100T83 100T99 100 M35 108Q43 102 51 108T67 108T83 108T99 108' },
  imprint: { light: '#efe9dd', color: '#c4b89f', ink: '#3b3326', trim: '#7a6c52', cut: .13, device: 'M30 22H98 M30 106H98 M22 30V98 M106 30V98' },
  colossus:{ light: '#fde6c4', color: '#d89b48', ink: '#4a260a', trim: '#8c5319', cut: .20, device: 'M64 12L73 28H55Z M22 64L34 55V73Z M106 64L94 55V73Z M64 116L55 100H73Z' },
  mult:    { light: '#e8e0ff', color: '#9c7ce8', ink: '#2e1659', trim: '#5b37a6', cut: .165, device: 'M24 24L40 40 M104 24L88 40 M24 104L40 88 M104 104L88 88' },
  pick:    { light: '#e2ecf2', color: '#8ba4b5', ink: '#1e2f3d', trim: '#4b6578', cut: .14, device: 'M42 20L64 12L86 20 M64 12V36 M24 106L104 106' },
  merchant:{ light: '#fff2cc', color: '#e6b84c', ink: '#573706', trim: '#996615', cut: .185, device: 'M34 22A8 8 0 1 1 34 21.9 M94 22A8 8 0 1 1 94 21.9 M34 106A8 8 0 1 1 34 105.9 M94 106A8 8 0 1 1 94 105.9' },
  brush:   { light: '#fce7f3', color: '#e08bb8', ink: '#5e1740', trim: '#9c3a71', cut: .11, device: 'M24 22H104 M24 106H104 M20 48Q32 42 44 48 M84 80Q96 86 108 80' },
};

function relicFace(ctx, spec, face, stone) {
  const art = relics[spec.unique];
  const glaze = stone ? stoneGlaze : spec.tint == null ? art : glazes[spec.tint];
  const pale = stone ? '#d7d5c8' : spec.tint == null ? art.light : '#edf1f4';
  const trim = stone ? '#45545c' : spec.echo ? '#157769' : spec.tint == null ? art.trim : '#1c467b';
  const ink = stone ? '#26323a' : art.ink;
  ctx.fillStyle = glaze.color;
  ctx.fillRect(0, 0, 128, 128);
  brushed(ctx, 128, 128, 9, .1);
  ctx.beginPath();
  ctx.roundRect(9, 9, 110, 110, 14);
  ctx.lineWidth = 3;
  ctx.strokeStyle = glaze.light;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.fillStyle = pale;
  ctx.beginPath();
  ctx.roundRect(33, 39, 62, 59, 17);
  ctx.fill();
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7.4;
  ctx.stroke(new Path2D(art.device));
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = stone ? stoneGlaze.light : spec.echo ? '#8ae6d6' : pale;
  ctx.stroke(new Path2D(art.device));
  ctx.strokeStyle = trim;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  const val = spec.faces[face];
  if (spec.unique === 'imprint') {
    const kind = String(val);
    if (kind.startsWith('glaze:')) {
      const g = glazes[Number(kind.split(':')[1]) || 0];
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.arc(64, 68, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.light;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(64, 68, 11, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'fragile') {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(47, 51, 34, 34);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(45, 50); ctx.lineTo(62, 66); ctx.lineTo(56, 75); ctx.lineTo(83, 86);
      ctx.moveTo(81, 50); ctx.lineTo(66, 68); ctx.lineTo(50, 86);
      ctx.stroke();
    } else if (kind === 'double') {
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 34px Georgia';
      ctx.fillText('×2', 64, 70);
    } else if (kind === 'gold') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(64, 68, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 24px Georgia';
      ctx.fillText('+2', 64, 69);
    }
  } else if (spec.unique === 'mult') {
    ctx.font = 'bold 24px Georgia';
    ctx.fillText(`+0,${String(val).padStart(2, '0')}×`, 64, 70);
  } else if (spec.unique === 'pick') {
    const glyphs = { left: '←', right: '→', up: '↑', down: '↓', cross: '┼', row: '═' };
    ctx.font = 'bold 46px Georgia';
    ctx.fillText(glyphs[val] || '⛏', 64, 70);
  } else if (spec.unique === 'merchant') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(64, 68, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 26px Georgia';
    ctx.fillText(`+${val}`, 64, 69);
  } else if (spec.unique === 'brush') {
    const [axis, shade] = String(val).split(':');
    let brushFill;
    if (shade === 'rainbow') {
      brushFill = ctx.createLinearGradient(42, 46, 86, 90);
      rainbow.forEach((c, i) => brushFill.addColorStop(i / (rainbow.length - 1), c));
    } else {
      brushFill = glazes[Number(shade) || 0].color;
    }
    ctx.fillStyle = brushFill;
    ctx.beginPath();
    if (axis === 'row') ctx.roundRect(40, 58, 48, 20, 7);
    else ctx.roundRect(54, 44, 20, 48, 7);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.font = String(val).length >= 2 ? 'bold 40px Georgia' : 'bold 54px Georgia';
    ctx.fillText(val, 64, 70);
  }
}

function comboFace(ctx, spec, face, stone) {
  const glaze = glazes[spec.glaze ?? 4];
  paintGlaze(ctx, spec, glaze);

  ctx.beginPath();
  ctx.roundRect(8, 8, 112, 112, 14);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#d4af37';
  ctx.stroke();

  ctx.fillStyle = '#111e38';
  ctx.beginPath();
  ctx.roundRect(18, 22, 92, 84, 12);
  ctx.fill();
  ctx.strokeStyle = '#f1c563';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd779';
  ctx.fillText(spec.name || 'COMBO', 64, 42);

  ctx.font = 'bold 24px Georgia';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Niv. ${spec.level || 1}`, 64, 72);

  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#60a5fa';
  ctx.fillText(`→ Niv. ${spec.nextLevel || 2}`, 64, 94);

  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('★', 64, 15);
}

function texture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Flat glaze; two-colour and rainbow dice keep each colour apart with ink, as in a real cuerda seca tile.
function paintGlaze(ctx, spec, glaze, plain = false) {
  const bands = plain ? [glaze.color] : spec.rainbow ? rainbow : spec.second != null ? [glaze.color, glazes[spec.second].color] : [glaze.color];
  ctx.fillStyle = bands[0];
  ctx.fillRect(0, 0, FACE, FACE);
  // Diagonal bands from the top left corner to the bottom right one.
  bands.forEach((color, index) => {
    if (!index) return;
    const reach = FACE * 2 * index / bands.length;
    const band = new Path2D();
    band.moveTo(reach, 0); band.lineTo(FACE * 2, 0); band.lineTo(FACE * 2, FACE * 2); band.lineTo(0, FACE * 2); band.lineTo(0, reach); band.closePath();
    cell(ctx, band, color, 3);
  });
  brushed(ctx, FACE, FACE, 9, .1);
}

function dieFace(spec, face, stone) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE * SHARP;
  const ctx = canvas.getContext('2d');
  ctx.scale(SHARP, SHARP);
  if (spec.combo) {
    comboFace(ctx, spec, face, stone);
    return canvas;
  }
  if (spec.unique) {
    relicFace(ctx, spec, face, stone);
    return canvas;
  }
  const tinted = !stone && spec.tint != null;
  const gilded = !stone && hasFace(spec.gild, face);
  const glaze = stone ? stoneGlaze : tinted ? glazes[spec.tint] : glazes[spec.glaze];
  paintGlaze(ctx, spec, glaze, stone || tinted);
  if (stone) {
    // Scored dice lose their glaze: bare, chipped stone.
    ctx.strokeStyle = 'rgba(27,20,38,.45)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D('M8 30 22 38 18 52 30 60 M120 84 104 90 108 102 96 118 M88 6 84 16 92 22'));
  }
  if (!stone && spec.numberEcho) {
    ctx.strokeStyle = '#2a1d42';
    ctx.lineWidth = 16;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.strokeStyle = '#b79cff';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(13.5, 13.5, 101, 101);
  }
  if (!stone && spec.colorEcho) {
    const inset = spec.numberEcho ? 17 : 6;
    const side = FACE - inset * 2;
    ctx.lineWidth = 7;
    rainbow.slice(0, 5).forEach((band, index) => {
      ctx.strokeStyle = band;
      ctx.setLineDash([side * .8, side * 3.2]);
      ctx.lineDashOffset = -index * side * .8;
      ctx.strokeRect(inset, inset, side, side);
    });
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  // Corner leaves in the light tone of the glaze.
  const trim = spec.numberChanged ? '#efc9ff' : (!stone && spec.numberEcho) ? '#d8c8ff' : gilded ? '#ffe392' : (spec.eternal && !stone) ? INK : glaze.light;
  if (!spec.colorEcho && !spec.numberEcho || stone) {
    for (const [x, y, angle] of [[11, 11, .25], [117, 11, .75], [117, 117, 1.25], [11, 117, 1.75]]) {
      ctx.fillStyle = trim;
      for (const turn of [-.62, 0, .62]) ctx.fill(petalPath(x, y, turn ? 17 : 21, 5, angle * Math.PI + turn));
    }
  }
  if (spec.numberChanged || spec.eternal && !stone) {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, 116, 116, 14);
    ctx.stroke();
  }
  if (gilded) {
    cell(ctx, discPath(64, 64, 45), '#ffd65c', 3.4);
    ctx.strokeStyle = '#fff3bf';
    ctx.lineWidth = 2.4;
    ctx.stroke(discPath(64, 64, 40));
  }
  const dark = gilded || stone || glaze.darkPips;
  const pip = dark ? INK : clays.lime;
  if (!stone && hasFace(spec.boost, face)) {
    ctx.save();
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dark ? 'rgba(27, 20, 38, .24)' : 'rgba(255, 246, 220, .38)';
    ctx.fillText(`×${spec.boostMult || 2}`, 64, 67);
    ctx.restore();
  }
  if (!stone && hasFace(spec.wild, face) && !spec.numberChanged) {
    cell(ctx, starPath(64, 60, 33, 5, .46), pip, 4);
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pip;
    ctx.fillText(spec.faces[face], 64, 106);
  } else for (const at of pips[spec.faces[face]]) {
    const x = 35 + at % 3 * 29, y = 35 + Math.floor(at / 3) * 29;
    if (dark) { ctx.fillStyle = pip; ctx.fill(discPath(x, y, 9.4)); } else cell(ctx, discPath(x, y, 9.2), pip, 3.2);
  }
  if (!stone && spec.eternal) {
    const badge = new Path2D();
    badge.roundRect(42, 4, 44, 22, 7);
    cell(ctx, badge, clays.lime, 3);
    ctx.fillStyle = INK;
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('∞', 64, 15);
  }
  return canvas;
}

const portraits = new WeakMap();

// Flat picture of one face for menus, previews and guides: rounded corners, ink outline and one kiln highlight.
export function diePicture(spec, face = 0, stone = false) {
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const body = new Path2D();
  body.roundRect(6, 6, size - 12, size - 12, size * .19);
  g.save();
  g.clip(body);
  g.drawImage(dieFace(spec, face, stone), 0, 0, size, size);
  g.fillStyle = 'rgba(27, 20, 38, .2)';
  g.fillRect(0, size * .885, size, size);
  if (!stone) {
    g.strokeStyle = 'rgba(255, 252, 240, .62)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(size * .24, size * .085); g.lineTo(size * .5, size * .085); g.moveTo(size * .58, size * .085); g.lineTo(size * .62, size * .085); g.stroke();
  }
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.stroke(body);
  return canvas.toDataURL();
}

export function diePortrait(spec) {
  if (!portraits.has(spec)) {
    const mark = spec.gild | spec.boost | spec.wild;
    const face = spec.faces.findIndex((_, index) => hasFace(mark, index));
    portraits.set(spec, diePicture(spec, Math.max(0, face), false));
  }
  return portraits.get(spec);
}

export class DiceArt {
  constructor() {
    this.geometry = new RoundedBoxGeometry(.86, .86, .86, 4, .13);
    this.relicGeometry = Object.fromEntries(Object.entries(relics).map(([key, art]) => [key, new RoundedBoxGeometry(.86, .86, .86, 4, art.cut)]));
    this.cache = new Map();
  }

  create(spec, stone = false) {
    const key = JSON.stringify([stone, spec.faces, spec.unique, spec.numberChanged, stone ? 0 : [spec.glaze, spec.second, spec.boost, spec.gild, spec.wild, spec.eternal, spec.rainbow, spec.numberEcho, spec.colorEcho, spec.tint, spec.echo]]);
    let item = this.cache.get(key);
    if (!item) {
      const materials = [2, 3, 0, 5, 1, 4].map(face => glazed({ map: texture(dieFace(spec, face, stone)) }, { shiny: !stone }));
      item = { count: 0, materials };
      this.cache.set(key, item);
    }
    item.count++;
    const mesh = outlined(new THREE.Mesh(spec.unique ? this.relicGeometry[spec.unique] : this.geometry, item.materials), .034);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.art = key;
    return mesh;
  }

  release(mesh) {
    const key = mesh.userData.art;
    const item = this.cache.get(key);
    if (!item || --item.count) return;
    item.materials.forEach(material => { material.map.dispose(); material.dispose(); });
    this.cache.delete(key);
  }

  createPlateMesh(comboKey, level = 1, size = 1) {
    return createPlateMesh(comboKey, level, size);
  }
}

const tiles = new Map();

const tileMotifs = {
  chisel: 'M38 83 78 43 87 51 47 91 32 96Z M74 38 80 32 97 48 92 55 M40 64H26 M48 52 41 42 M58 42V28',
  midas: 'M31 86 63 54 73 64 41 96 26 101Z M60 48 69 39 88 58 79 68 M90 28V48 M80 38H100 M94 71V88 M85 80H103',
  aces: 'M65 31 92 43V71Q88 90 65 100 40 90 37 71V43Z M55 57 65 48V79 M55 81H77',
  aceSquare: 'M34 34H60V60H34Z M68 34H94V60H68Z M34 68H60V94H34Z M68 68H94V94H68Z M47 43V51 M81 43V51 M47 77V85 M81 77V85',
  lowRelief: 'M30 88H98 M36 74H92 M44 60H84 M54 46H74 M64 32L74 44H54Z',
  colonnade: 'M27 51 64 31 101 51Z M29 94H99 M35 85H93 M43 55V82 M64 55V82 M85 55V82',
  acanthus: 'M63 98C60 77 52 57 34 43Q68 43 67 71Q71 42 93 32Q98 57 74 77 M68 97Q79 76 98 77Q91 93 68 97 M60 90Q39 89 29 72Q49 70 60 90',
  frieze: 'M26 88H102V98H26Z M32 80 27 47 49 64 64 35 79 64 101 47 96 80Z M64 57 70 69 64 78 58 69Z',
  prism: 'M61 30 91 86H36Z M24 56 49 66 67 66 102 46 M68 67 105 66 M68 68 101 89',
  patience: 'M40 30H88 M40 98H88 M45 32Q46 54 64 64Q46 75 45 96 M83 32Q82 54 64 64Q82 75 83 96 M52 88 64 78 76 88Z',
  mortar: 'M42 35 70 29 94 47 99 71 85 93 54 99 33 82 28 58Z M66 30 54 51 69 64 52 77 54 97 M69 64 95 50 M52 77 33 80',
  basalt: 'M37 84Q44 77 44 60A20 20 0 0 1 84 60Q84 77 91 84Z M55 91Q64 107 73 91 M64 33V26 M34 48 27 41 M94 48 101 41',
  alhambra: 'M33 97V62Q33 45 64 29Q95 45 95 62V97Z M48 97V67Q48 57 64 47Q80 57 80 67V97 M23 97H105 M64 68V97',
  filigree: 'M38 38H58V58H38Z M70 38H90V58H70Z M38 70H58V90H38Z M70 70H90V90H70Z M64 28L72 36L64 44L56 36Z M64 84L72 92L64 100L56 92Z',
  sixes: 'M64 28L94 45V83L64 100L34 83V45Z M74 44Q50 42 50 66Q50 84 65 84Q79 84 79 70Q79 58 64 58Q54 58 50 66',
  fourfold: 'M36 36H58V58H36Z M70 36H92V58H70Z M36 70H58V92H36Z M70 70H92V92H70Z',
  doublePair: 'M32 64A18 18 0 1 1 68 64A18 18 0 1 1 32 64 M60 64A18 18 0 1 1 96 64A18 18 0 1 1 60 64',
  corners: 'M34 50V34H50 M78 34H94V50 M34 78V94H50 M78 94H94V78 M64 56L72 64L64 72L56 64Z',
  glazedSteps: 'M32 88H54V68H74V48H96V36 M32 98H96',
  saffron: 'M64 28V40 M64 88V100 M28 64H40 M88 64H100 M39 39L47 47 M81 81L89 89 M89 39L81 47 M47 81L39 89 M50 64A14 14 0 1 1 78 64A14 14 0 1 1 50 64',
  emerald: 'M64 30Q76 50 74 72H54Q52 50 64 30Z M42 84H86 M48 94H80 M64 72V84',
  terracotta: 'M54 32H74 M57 32L55 44Q42 56 44 74Q46 92 64 96Q82 92 84 74Q86 56 73 44L71 32 M53 48Q40 48 40 60Q40 68 46 70 M75 48Q88 48 88 60Q88 68 82 70',
  lattice: 'M32 86V60Q32 46 43 44Q54 46 54 60V86 M53 86V56Q53 40 64 38Q75 40 75 56V86 M74 86V60Q74 46 85 44Q96 46 96 60V86 M28 86H100',
  livingGlaze: 'M34 78L44 48L58 40 M94 78L84 48L70 40 M36 86H92 M64 28L76 52L64 76L52 52Z',
  symmetry: 'M36 90V48Q36 34 52 34V90Z M92 90V48Q92 34 76 34V90Z M64 52L70 62L64 72L58 62Z',
  chiselDust: 'M36 86L68 54L76 62L44 94L32 96Z M42 36L46 46 M64 28V40 M84 36L78 46 M70 86H96',
  stainedGlass: 'M34 64H94 M64 34V94 M40 64A24 24 0 1 1 88 64A24 24 0 1 1 40 64 M54 64L64 54L74 64L64 74Z',
  nasridStar: 'M39 39H89V89H39Z M64 29L99 64L64 99L29 64Z M56 64L64 56L72 64L64 72Z',
};

const tilePalettes = {
  chisel: ['#27527e', '#9ab8c5', '#efe2bf'], midas: ['#86441c', '#d49b42', '#fff0c5'],
  aces: ['#8e3744', '#c5665e', '#f9dfca'], aceSquare: ['#7f1d1d', '#f59e0b', '#fef3c7'], lowRelief: ['#5c3b28', '#d48b5c', '#f5e6d3'], sixes: ['#3c2b14', '#e0a938', '#fff5d8'],
  fourfold: ['#364d24', '#9ab858', '#f2f5df'], colonnade: ['#34566a', '#7ca897', '#e7efe0'],
  acanthus: ['#205b3d', '#79a454', '#edf1ce'], doublePair: ['#1e3a6e', '#e59a3c', '#f8ebd2'],
  corners: ['#2c3645', '#d9b25f', '#e9edf2'], glazedSteps: ['#133a54', '#2bb5a8', '#e2f4f0'],
  saffron: ['#994400', '#f59e0b', '#fef3c7'],
  emerald: ['#064e3b', '#34d399', '#dcfce7'], terracotta: ['#7c2d12', '#ea580c', '#ffedd5'],
  frieze: ['#6a3d73', '#b87ca2', '#f0ddeb'], prism: ['#1f5b69', '#579ba3', '#dcefe5'],
  patience: ['#715436', '#bc9666', '#f1e5be'], lattice: ['#1e1b4b', '#38bdf8', '#e0f2fe'],
  mortar: ['#584556', '#c08653', '#f3e0cf'], basalt: ['#383f52', '#8b9ca2', '#e2e7e4'],
  livingGlaze: ['#262b36', '#22d3ee', '#e2e8f0'], symmetry: ['#4c1d95', '#c084fc', '#f3e8ff'],
  chiselDust: ['#291d2e', '#fbbf24', '#ede4f5'], alhambra: ['#6e3030', '#c99553', '#f6e0b2'], filigree: ['#1e3a5f', '#60a5fa', '#e0f2fe'],
  stainedGlass: ['#581c87', '#f472b6', '#fef08a'], nasridStar: ['#0f2454', '#facc15', '#e0f7fa'],
};

export function tileArt(key) {
  if (tiles.has(key)) return tiles.get(key);
  const { rarity } = powers[key];
  const { color } = rarities[rarity];
  const [ink, accent, clay] = tilePalettes[key];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE * SHARP;
  const ctx = canvas.getContext('2d');
  ctx.scale(SHARP, SHARP);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 128, 128);
  brushed(ctx, 128, 128, 17, .12);
  // Corner petals and a sixteen-point rosette around the device; the frame tells the rarity.
  for (const [x, y, angle] of [[0, 0, .25], [128, 0, .75], [128, 128, 1.25], [0, 128, 1.75]]) {
    for (const turn of [-.5, .5]) cell(ctx, petalPath(x, y, 40, 10, angle * Math.PI + turn), clay, 2.4);
    cell(ctx, petalPath(x, y, 44, 12, angle * Math.PI), accent, 2.4);
  }
  cell(ctx, starPath(64, 64, 58, 8, .8), accent, 3.4);
  cell(ctx, discPath(64, 64, 45), clay, 3.4);
  if (key === 'stainedGlass') [glazes[0], glazes[1], glazes[2], glazes[3]].forEach((shade, quarter) => {
    const pane = new Path2D();
    pane.moveTo(64, 64);
    pane.arc(64, 64, 43, quarter * Math.PI / 2, (quarter + 1) * Math.PI / 2);
    pane.closePath();
    ctx.globalAlpha = .55;
    ctx.fillStyle = shade.light;
    ctx.fill(pane);
    ctx.globalAlpha = 1;
  });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 11;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeStyle = rarity ? color : clay;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(6, 6, 116, 116);
  const motif = new Path2D(tileMotifs[key]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = INK;
  ctx.stroke(motif);
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke(motif);
  const result = { map: texture(canvas), url: canvas.toDataURL(), accent };
  tiles.set(key, result);
  return result;
}

const cellTiles = new Map();

export function cellTileArt(mod) {
  if (!mod) return null;
  const key = mod.type === 'glaze' ? `glaze-${mod.color}` : mod.type;
  if (cellTiles.has(key)) return cellTiles.get(key);
  const styles = {
    fragile: { bg0: '#f5e7cb', bg1: '#dfd0af', border: '#b45309', accent: '#d97706', ink: '#6b2f09' },
    double: { bg0: '#fff8e2', bg1: '#e6d7b8', border: '#1d4ed8', accent: '#f59e0b', ink: '#1e3a8a' },
    gold: { bg0: '#fff8d6', bg1: '#f2dc8c', border: '#b45309', accent: '#eab308', ink: '#713f12' },
    portal: { bg0: '#2e1065', bg1: '#1e1b4b', border: '#a855f7', accent: '#22d3ee', ink: '#e9d5ff' },
    petrify: { bg0: '#cbd5e1', bg1: '#94a3b8', border: '#475569', accent: '#334155', ink: '#0f172a' },
    nextRift: { bg0: '#450a0a', bg1: '#1c0b0b', border: '#ef4444', accent: '#fca5a5', ink: '#fecaca' },
    locked: { bg0: '#e2e8f0', bg1: '#cbd5e1', border: '#334155', accent: '#dc2626', ink: '#1e293b' },
    glaze: (() => {
      const g = glazes[mod.color] || glazes[0];
      return { bg0: g.light, bg1: '#ede9df', border: g.color, accent: g.color, ink: g.ink };
    })(),
  };
  const s = styles[mod.type] || styles.double;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE * SHARP;
  const ctx = canvas.getContext('2d');
  ctx.scale(SHARP, SHARP);
  ctx.fillStyle = s.bg0;
  ctx.fillRect(0, 0, 128, 128);
  brushed(ctx, 128, 128, 23, .12);
  // Strong perimeter frame + corner notches so it stays visible even under a die.
  ctx.strokeStyle = s.border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);
  ctx.strokeStyle = s.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 100, 100);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(10.5, 10.5, 107, 107);
  for (const [cx, cy] of [[14, 14], [114, 14], [14, 114], [114, 114]]) {
    ctx.fillStyle = s.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (mod.type === 'fragile' || mod.type === 'nextRift') {
    ctx.strokeStyle = s.ink;
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(34, 34, 60, 60);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(28, 30); ctx.lineTo(56, 58); ctx.lineTo(48, 72); ctx.lineTo(98, 100);
    ctx.moveTo(96, 32); ctx.lineTo(66, 62); ctx.lineTo(74, 82); ctx.lineTo(34, 98);
    ctx.stroke();
  } else if (mod.type === 'double') {
    ctx.fillStyle = s.accent;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff9e6';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('×2', 64, 66);
  } else if (mod.type === 'gold') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = s.ink;
    ctx.font = 'bold 32px Georgia, serif';
    ctx.fillText('+2', 64, 65);
  } else if (mod.type === 'glaze') {
    const g = glazes[mod.color] || glazes[0];
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(64, 64, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = g.light;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = g.light;
    ctx.beginPath();
    ctx.arc(64, 64, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (mod.type === 'portal') {
    for (const [r, col, w] of [[42, '#a855f7', 5], [30, '#22d3ee', 4], [18, '#e9d5ff', 3]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(64, 64, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (mod.type === 'petrify') {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(42, 42); ctx.lineTo(64, 64); ctx.lineTo(86, 46);
    ctx.moveTo(64, 64); ctx.lineTo(52, 88);
    ctx.stroke();
  } else if (mod.type === 'locked') {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 24, 80, 80);
  }
  const result = { map: texture(canvas), url: canvas.toDataURL(), accent: s.accent };
  cellTiles.set(key, result);
  return result;
}

const plates = new Map();

const comboPlatesConfig = {
  pair: { field: '#efa823', rim: '#1d4fb8' },
  trio: { field: '#8d4fc9', rim: '#efa823' },
  quartet: { field: '#cf4f2c', rim: '#1c8f5e' },
  straight: { field: '#1d4fb8', rim: '#efa823' },
  longStraight: { field: '#1c8f5e', rim: '#cf4f2c' },
  line: { field: '#7fa9d8', rim: '#1d4fb8' },
  mono: { field: '#2ba8a0', rim: '#cf4f2c' },
  chromatic: { rainbow: true, field: '#fbf4e2', rim: '#1b1426' },
  panel: { field: '#152c6b', rim: '#efa823' },
};

// A Manises plate per combination: scalloped rim, glazed field and the device on a cream medallion.
export function plateArt(key, level = 1) {
  const cacheKey = `${key}-${level}`;
  if (plates.has(cacheKey)) return plates.get(cacheKey);

  const spec = comboPlatesConfig[key] || comboPlatesConfig.pair;
  const canvas = document.createElement('canvas');
  const size = 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = 128, cy = 128;

  cell(ctx, discPath(cx, cy, 122), clays.lime, 8);
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    cell(ctx, petalPath(cx + Math.cos(angle) * 119, cy + Math.sin(angle) * 119, 30, 17, angle + Math.PI), spec.rainbow ? rainbow[i % rainbow.length] : spec.rim, 3.4);
  }
  if (spec.rainbow) rainbow.forEach((color, i) => {
    const slice = new Path2D();
    slice.moveTo(cx, cy);
    slice.arc(cx, cy, 88, i * Math.PI / 3, (i + 1) * Math.PI / 3);
    slice.closePath();
    cell(ctx, slice, color, 5);
  });
  else cell(ctx, discPath(cx, cy, 88), spec.field, 6);
  ctx.save();
  ctx.clip(discPath(cx, cy, 86));
  brushed(ctx, size, size, 41, .14);
  ctx.restore();
  cell(ctx, discPath(cx, cy, 62), clays.lime, 6);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.72, 1.72);
  ctx.strokeStyle = INK;
  ctx.fillStyle = spec.rim;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (key === 'pair') {
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sign * 14, 0, 10, 22, sign * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sign * 14, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'trio') {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
      const x = Math.cos(a) * 16, y = Math.sin(a) * 16;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'quartet') {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const x = Math.cos(a) * 17, y = Math.sin(a) * 17;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'straight') {
    ctx.beginPath();
    ctx.moveTo(-20, 18);
    ctx.lineTo(-12, 18); ctx.lineTo(-12, 9);
    ctx.lineTo(-4, 9); ctx.lineTo(-4, 0);
    ctx.lineTo(4, 0); ctx.lineTo(4, -9);
    ctx.lineTo(12, -9); ctx.lineTo(12, -18);
    ctx.lineTo(20, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, -22, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'longStraight') {
    ctx.beginPath();
    for (let p = 0; p < 16; p++) {
      const a = (p * Math.PI) / 8;
      const r = p % 2 === 0 ? 25 : 13;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'line') {
    ctx.beginPath();
    ctx.moveTo(-25, 0); ctx.lineTo(25, 0);
    ctx.stroke();
    for (const x of [-16, 0, 16]) {
      ctx.beginPath();
      ctx.moveTo(x, -9); ctx.lineTo(x + 7, 0); ctx.lineTo(x, 9); ctx.lineTo(x - 7, 0);
      ctx.closePath();
      ctx.fillStyle = spec.rim;
      ctx.fill();
      ctx.stroke();
    }
  } else if (key === 'mono') {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 25, Math.sin(a) * 25);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = spec.rim;
    ctx.fill();
    ctx.stroke();
  } else if (key === 'chromatic') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const x = Math.cos(a) * 14, y = Math.sin(a) * 14;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = clays.honey;
    ctx.fill();
  } else if (key === 'panel') {
    ctx.beginPath();
    for (let p = 0; p < 32; p++) {
      const a = (p * Math.PI) / 16;
      const r = p % 2 === 0 ? 26 : 16;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = spec.rim;
    ctx.fill();
  }
  ctx.restore();

  // The level hangs from the rim on a star; upgraded plates light it up.
  cell(ctx, starPath(cx, 214, 36, 8, .78), level > 1 ? clays.honey : clays.lime, 6);
  ctx.font = '900 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.fillText(level, cx, 217);

  ctx.strokeStyle = 'rgba(255, 252, 240, .75)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 75, -2.5, -1.9);
  ctx.moveTo(cx + Math.cos(-1.75) * 75, cy + Math.sin(-1.75) * 75);
  ctx.arc(cx, cy, 75, -1.75, -1.68);
  ctx.stroke();

  const tex = texture(canvas);
  const result = { map: tex, url: canvas.toDataURL(), canvas };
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
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.9, height, 32).rotateY(Math.PI / 2);

  const sideMat = glazed({ color: clays.lime });
  const topMat = glazed({ map: art.map }, { shiny: false });
  const backMat = glazed({ color: clays.clay }, { shiny: false });

  const plateMesh = outlined(new THREE.Mesh(geometry, [sideMat, topMat, backMat]), .028);
  plateMesh.rotation.x = Math.PI / 2 - 0.32;
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  group.add(plateMesh);

  // Atril de latón
  const brassMat = glazed({ color: clays.brass });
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

