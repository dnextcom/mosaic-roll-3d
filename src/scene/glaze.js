import * as THREE from 'three';

export const GLAZE = {
  cobalt: { body: '#1c3768', pip: '#f1e7d0' },
  clay: { body: '#8a3a26', pip: '#f1e7d0' },
  olive: { body: '#565f35', pip: '#f1e7d0' },
  saffron: { body: '#b98a35', pip: '#3a2417' },
};
const BISCUIT = '#8d8880';

const FACE = 128;
const PIPS = {
  1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8], 7: [0, 2, 3, 4, 5, 6, 8], 8: [0, 1, 2, 3, 5, 6, 7, 8], 9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
};
export const pipSpots = (value) => PIPS[value].map((i) => [0.24 + (i % 3) * 0.26, 0.24 + Math.floor(i / 3) * 0.26]);
const pipRadius = (value) => (value === 1 ? 0.125 : value > 6 ? 0.085 : 0.1);

const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Stable noise, so the same die never changes its stains
function speckle(ctx, x, y, size, seed, strength) {
  let s = seed * 9301 + 49297;
  const next = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 70; i++) {
    const r = 2 + next() * 16;
    const px = x + next() * size;
    const py = y + next() * size;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    const tone = next() > 0.5 ? '255,240,215' : '20,10,5';
    g.addColorStop(0, `rgba(${tone},${strength * next()})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
  }
}

export function paintFace(ctx, x, y, size, value, colors, { used = false, seed = 1 } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  const [first, second = first] = colors;
  ctx.fillStyle = used ? BISCUIT : GLAZE[first].body;
  ctx.fillRect(x, y, size, size);
  if (second !== first && !used) {
    ctx.fillStyle = GLAZE[second].body;
    ctx.beginPath();
    ctx.moveTo(x + size, y);
    ctx.lineTo(x + size, y + size);
    ctx.lineTo(x, y + size);
    ctx.fill();
  }
  speckle(ctx, x, y, size, seed + value, used ? 0.1 : 0.13);
  const r = pipRadius(value) * size;
  for (const [i, [px, py]] of pipSpots(value).entries()) {
    // Fired dice keep their colour in the pips: it still counts for new combos
    const color = i % 2 ? second : first;
    ctx.fillStyle = used ? GLAZE[color].body : px + py > 1 ? GLAZE[second].pip : GLAZE[first].pip;
    ctx.beginPath();
    ctx.arc(x + px * size, y + py * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function colorMap(sides, colors, used) {
  return cached(`c${sides}|${colors}|${used}`, () => {
    const canvas = canvasOf(FACE * 3, FACE * 2);
    const ctx = canvas.getContext('2d');
    sides.forEach((value, i) => paintFace(ctx, (i % 3) * FACE, Math.floor(i / 3) * FACE, FACE, value, colors, { used, seed: i + 1 }));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    return texture;
  });
}

// Concave pips: the normal leans towards the centre along the rim of each hole
function normalMap(sides) {
  return cached(`n${sides}`, () => {
    const canvas = canvasOf(FACE * 3, FACE * 2);
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(canvas.width, canvas.height);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = 128; d[i + 2] = d[i + 3] = 255; }
    sides.forEach((value, side) => {
      const ox = (side % 3) * FACE;
      const oy = Math.floor(side / 3) * FACE;
      const r = pipRadius(value) * FACE;
      for (const [px, py] of pipSpots(value)) {
        const cx = px * FACE;
        const cy = py * FACE;
        for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) {
          for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
            const dx = (x - cx) / r;
            const dy = (y - cy) / r;
            const dist = Math.hypot(dx, dy);
            if (dist > 1.08) continue;
            const slope = 0.75 * dist ** 2;
            const i = ((oy + y) * canvas.width + ox + x) * 4;
            d[i] = 128 - dx * slope * 127;
            d[i + 1] = 128 + dy * slope * 127;
            d[i + 2] = 255 * Math.sqrt(Math.max(0.2, 1 - slope ** 2));
          }
        }
      }
    });
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
  });
}

export function dressDie(material, sides, colors, used) {
  material.map = colorMap(sides, colors, used);
  material.normalMap = normalMap(sides);
  material.roughness = used ? 0.95 : 0.2;
  material.envMapIntensity = used ? 0.6 : 1;
  material.needsUpdate = true;
}

// Loose pips for the special dice, whose bodies come fully dressed from Blender
export function pipDecal(value, light) {
  return cached(`d${value}${light}`, () => {
    const canvas = canvasOf(FACE, FACE);
    const ctx = canvas.getContext('2d');
    for (const [px, py] of pipSpots(value)) {
      ctx.beginPath();
      ctx.arc(px * FACE, py * FACE, pipRadius(value) * FACE * 1.15, 0, Math.PI * 2);
      ctx.fillStyle = light ? '#f6ecd6' : '#221610';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = light ? 'rgba(20,12,8,.75)' : 'rgba(250,240,220,.7)';
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}
