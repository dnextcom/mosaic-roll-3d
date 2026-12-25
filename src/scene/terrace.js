import * as THREE from 'three';
import { model } from './assets.js';
import { canvasOf } from './glaze.js';
import { fuse, scrap } from './props.js';
import { moveTo } from './tween.js';

export const SLOT = 0.95;
const BAND = 2.4;
// So low that nobody would miss their shadow
const FLAT = ['band', 'rack_slot', 'rack_end', 'mat_1', 'mat_2', 'cloth'];
const degrees = (n) => (n * Math.PI) / 180;

export function place(parent, name, x, z, { yaw = 0, y = 0 } = {}) {
  const thing = model(name);
  thing.position.set(x, y, z);
  thing.rotation.y = degrees(yaw);
  if (FLAT.includes(name)) thing.traverse((o) => { o.castShadow = false; });
  parent.add(thing);
  return thing;
}

// The shelf for the azulejos, with a place for each one you can own
export function buildRack(count) {
  const rack = new THREE.Group();
  const half = (count * SLOT) / 2;
  for (let i = 0; i < count; i++) place(rack, 'rack_slot', (i + 0.5) * SLOT - half, 0);
  place(rack, 'rack_end', half, 0);
  place(rack, 'rack_end', -half, 0, { yaw: 180 });
  return rack;
}

const SHADE = { w: 6.6, h: 13.2, px: 60 };
// Shoots of a vine, from where they hang to their tip, measured from the middle of the table
const SHOOTS = [
  [[-3.1, -6.3], [-2.1, -4.9], [-1.5, -3.3]], [[-3.2, -4.4], [-2.7, -2.7], [-2.5, -1.1]], [[3.1, -6.2], [2.3, -5.2], [1.9, -4.1]],
  [[3.2, 6.1], [2.3, 5.2], [1.1, 4.7]], [[3.2, 4.4], [2.8, 3.1], [2.6, 1.7]],
];

// The shade a vine leaves on the table, as light as the one of anything else on it
function shadeTexture() {
  const { w, h, px } = SHADE;
  const canvas = canvasOf(w * px, h * px);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Where two leaves cross, the shade is still the same
  ctx.globalCompositeOperation = 'darken';
  // Only the blurred shadow of each shape falls inside the canvas
  const far = canvas.width * 2;
  ctx.shadowOffsetX = far;
  ctx.shadowColor = 'rgb(186, 197, 214)';
  ctx.shadowBlur = 7;
  ctx.lineCap = 'round';
  let seed = 41;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = ([x, y]) => [(x + w / 2) * px - far, (y + h / 2) * px];
  const LOBES = [[0, 1], [0.95, 0.9], [-0.95, 0.9], [1.95, 0.72], [-1.95, 0.72]];
  const leaf = (x, y, r, turn) => {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2 - Math.PI;
      const lobe = Math.max(...LOBES.map(([b, long]) => long * Math.exp(-(((a - b) / 0.42) ** 2))));
      const k = r * px * (0.5 + 0.5 * lobe + 0.04 * (i % 3 ? 1 : -1)) * (Math.abs(a) > 2.9 ? 0.3 : 1);
      ctx.lineTo(x + Math.cos(a + turn) * k, y + Math.sin(a + turn) * k);
    }
    ctx.fill();
  };
  for (const [from, middle, to] of SHOOTS) {
    const point = (t) => at([0, 1].map((k) => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * middle[k] + t ** 2 * to[k]));
    const heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) ctx.lineTo(...point(t));
    ctx.stroke();
    const count = 9;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const [x, y] = point(t);
      const turn = heading + (i % 2 ? 1 : -1) * (0.6 + next() * 0.7) * (i === count ? 0 : 1);
      const size = (0.62 - 0.28 * t) * (0.85 + next() * 0.3);
      const stem = px * 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(turn) * stem, y + Math.sin(turn) * stem);
      ctx.stroke();
      leaf(x + Math.cos(turn) * (stem + size * px * 0.25), y + Math.sin(turn) * (stem + size * px * 0.25), size, turn);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// What is on the table besides the board: a place for each thing of the game, and the terrace around them
export class Terrace {
  constructor(stage) {
    this.root = new THREE.Group();
    this.things = new THREE.Group();
    this.root.add(this.things);
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(SHADE.w, SHADE.h).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shadeTexture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.shade.position.y = 0.045;
    this.shade.renderOrder = 1;
    this.root.add(this.shade);
    // The breeze only blows while something else is already moving, so it costs nothing
    this.breeze = 0;
    stage.onFrame.push((dt) => {
      if (!this.root.parent?.visible) return;
      this.breeze += dt;
      this.shade.position.x = 0.07 * Math.sin(this.breeze * 0.9);
      this.shade.rotation.y = 0.012 * Math.sin(this.breeze * 0.63 + 1);
    });
  }

  lay({ plaqueZ, handZ, handStep, handRows, toolZ }, { tiles, specials }) {
    const loose = new THREE.Group();
    const put = (...args) => place(loose, ...args);
    for (const x of [-BAND, 0, BAND]) {
      put('band', x, plaqueZ - 0.9);
      put('band', x, toolZ + 0.93);
    }
    const rack = buildRack(tiles);
    rack.position.z = plaqueZ;
    loose.add(rack);
    put(`mat_${handRows}`, 0, handZ + ((handRows - 1) * handStep) / 2);
    for (let i = 0; i < specials; i++) put('saucer', -1.95 + i * 0.95, toolZ);
    put('cloth', 1.52, toolZ + 0.02, { yaw: -4 });
    put('olives', -2.35, toolZ + 1.75, { yaw: 30 });
    put('branch', 1.55, toolZ + 1.75, { yaw: 16 });
    put('shells', 2.62, handZ - 1.05);
    this.things.children.forEach(scrap);
    this.things.clear();
    this.things.add(fuse(loose));
    this.far = [place(this.things, 'lemons', -2.15, plaqueZ - 1.95, { yaw: 20 }), place(this.things, 'jug', 2.35, plaqueZ - 2, { yaw: 200 })];
    this.shade.position.z = (plaqueZ + toolZ) / 2;
  }

  // The far end of the table is where the things you own wait while you are at the shop
  makeRoom() { return Promise.all(this.far.map((thing) => moveTo(thing, { scale: 0.001 }, 0.2))); }
}
