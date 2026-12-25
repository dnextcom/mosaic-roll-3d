import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { artTexture, hasModel, model } from './assets.js';
import { canvasOf, pipSpots } from './glaze.js';
import { GLAZE } from './palette.js';
import { ease, moveTo, tween } from './tween.js';

const solid = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
export const box = (w, h, d, material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

// Things that never move apart are drawn at once, with one mesh for each material. Every draw costs battery
export function fuse(group) {
  group.updateWorldMatrix(true, true);
  const home = group.matrixWorld.clone().invert();
  const kinds = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const key = [o.material.uuid, o.castShadow, ...Object.keys(o.geometry.attributes).sort()].join();
    if (!kinds.has(key)) kinds.set(key, { material: o.material, casts: o.castShadow, pieces: [] });
    kinds.get(key).pieces.push(o.geometry.clone().applyMatrix4(home.clone().multiply(o.matrixWorld)));
  });
  const whole = new THREE.Group();
  for (const { material, casts, pieces } of kinds.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
    pieces.forEach((piece) => piece.dispose());
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    whole.add(mesh);
  }
  return whole;
}

export function scrap(whole) {
  whole?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  whole?.removeFromParent();
}

export function buildTable() {
  if (hasModel('table')) return model('table');
  const top = box(12, 0.4, 14, solid('#7a5535', 0.6));
  top.position.y = -0.2;
  return top;
}

// mod: the special cell it is, if any
export function buildCell({ broken = false, mod = null } = {}) {
  const name = broken ? 'cell_broken' : mod && hasModel(`cell_${mod.id}`) ? `cell_${mod.id}` : 'cell';
  const cell = model(name);
  if (mod?.id === 'glaze') {
    cell.traverse((o) => {
      if (!o.isMesh || (o.name !== 'floor' && o.parent.name !== 'floor')) return;
      o.material = o.material.clone();
      o.material.color.set(GLAZE[mod.color].body).lerp(new THREE.Color('#ffffff'), 0.18);
    });
  }
  return cell;
}

export function buildFrame(cols, rows) {
  const frame = new THREE.Group();
  const edge = () => {
    if (hasModel('frame_edge')) return model('frame_edge');
    const g = new THREE.Group();
    const m = box(1, 0.24, 0.35, solid('#8a4b2e', 0.7));
    m.position.set(0, -0.08, 0.175);
    return g.add(m);
  };
  const corner = () => {
    if (hasModel('frame_corner')) return model('frame_corner');
    const g = new THREE.Group();
    const m = box(0.35, 0.24, 0.35, solid('#8a4b2e', 0.7));
    m.position.set(0.175, -0.08, 0.175);
    return g.add(m);
  };
  const add = (piece, x, z, turn) => {
    piece.position.set(x, 0, z);
    piece.rotation.y = (turn * Math.PI) / 2;
    frame.add(piece);
  };
  const w = cols / 2;
  const h = rows / 2;
  for (let i = 0; i < cols; i++) {
    add(edge(), i - w + 0.5, h, 0);
    add(edge(), i - w + 0.5, -h, 2);
  }
  for (let i = 0; i < rows; i++) {
    add(edge(), w, i - h + 0.5, 1);
    add(edge(), -w, i - h + 0.5, 3);
  }
  add(corner(), w, h, 0);
  add(corner(), w, -h, 1);
  add(corner(), -w, -h, 2);
  add(corner(), -w, h, 3);
  return frame;
}

export function buildChisel() {
  if (hasModel('chisel')) return model('chisel');
  const chisel = new THREE.Group();
  const blade = box(0.12, 0.8, 0.05, solid('#9aa0a4', 0.3, { metalness: 0.9 }));
  blade.position.y = 0.4;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.75, 16), solid('#8a5c34', 0.5));
  handle.position.y = 1.18;
  handle.castShadow = true;
  return chisel.add(blade, handle);
}

export function buildHourglass() {
  const hourglass = model('hourglass');
  hourglass.traverse((o) => { if (o.isMesh && o.material.name === 'hourglass_glass') Object.assign(o.material, { transparent: true, opacity: 0.32, depthWrite: false }); });
  return hourglass;
}

const comboArt = new Map();
// Combo upgrades show the combo itself, dice side by side as they have to be played, and what they add
function comboTexture(id, gain) {
  if (comboArt.has(id)) return comboArt.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ece2cc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1f3f7a';
  ctx.lineWidth = 6;
  ctx.strokeRect(7, 7, 242, 242);
  const C = { b: GLAZE.cobalt.body, c: '#a8432a', e: GLAZE.emerald.body, n: '#5b4a3c' };
  const dice = {
    line: '0n 0n 0n', pair: '5b 5b', trio: '4b 4b 4b', quartet: '6b 6b 6b 6b', straight: '1b 2b 3b', longStraight: '1b 2b 3b 4b',
    mono: '0c 0c 0c', rainbow: '0b 0c 0e', panel: '0n 0n 0n 0n 0n 0n',
  }[id].split(' ');
  const perRow = id === 'panel' ? 3 : dice.length;
  const size = { 2: 86, 3: 66, 4: 52 }[perRow];
  const gap = size / 12;
  const rows = Math.ceil(dice.length / perRow);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1f3f7a';
  ctx.font = '600 84px "Source Serif 4", Georgia, serif';
  ctx.fillText(gain, 128, 222, 212);
  dice.forEach((d, i) => {
    const row = Math.floor(i / perRow);
    const x = 128 + ((i % perRow) - (perRow - 1) / 2) * (size + gap) - size / 2;
    const y = 88 + (row - (rows - 1) / 2) * (size + gap) - size / 2;
    ctx.fillStyle = C[d[1]];
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 7);
    ctx.fill();
    ctx.fillStyle = '#f1e7d0';
    if (d[0] !== '0') {
      for (const [px, py] of pipSpots(Number(d[0]))) {
        ctx.beginPath();
        ctx.arc(x + px * size, y + py * size, size * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  comboArt.set(id, texture);
  return texture;
}

export class Plaque extends THREE.Group {
  constructor({ uid, id, gain = null }) {
    super();
    this.uid = uid;
    const map = gain ? comboTexture(id, gain) : artTexture(id);
    this.face = new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#d9cdb4', roughness: 0.22, emissive: '#ffb765', emissiveMap: map, emissiveIntensity: 0 });
    if (hasModel('plaque')) {
      const body = model('plaque');
      body.traverse((o) => {
        if (o.isMesh && (o.name === 'face' || o.parent.name === 'face')) {
          const { normalMap } = o.material;
          o.material = this.face;
          if (normalMap) o.material.normalMap = normalMap;
        }
      });
      this.add(body);
    } else {
      const body = box(1, 0.08, 1, solid('#a4643f', 0.9));
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.97, 0.97).rotateX(-Math.PI / 2), this.face);
      const { uv } = top.geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      top.position.y = 0.042;
      top.receiveShadow = true;
      this.add(body, top);
    }
  }

  setGlow(amount) { this.face.emissiveIntensity = amount; }

  async pulse(seconds = 0.3) {
    const y = this.position.y;
    await tween(seconds, (k) => {
      const s = Math.sin(k * Math.PI);
      this.position.y = y + s * 0.4;
      this.setGlow(s * 0.55);
    }, ease.linear);
    this.position.y = y;
  }
}

let glow;
function haloTexture() {
  if (glow) return glow;
  const size = 128;
  const canvas = canvasOf(size);
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, 'rgba(255, 214, 140, 1)');
  light.addColorStop(0.45, 'rgba(255, 178, 90, 0.42)');
  light.addColorStop(1, 'rgba(255, 160, 70, 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  glow = new THREE.CanvasTexture(canvas);
  glow.colorSpace = THREE.SRGBColorSpace;
  return glow;
}

// Light that something gives off. A real light would have to be reckoned on everything else in the scene
export const haloOf = (width, height) => new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));

const shardShape = new THREE.TetrahedronGeometry(0.16);
export const shard = (color) => new THREE.Mesh(shardShape, solid(color, 0.9));
export function shatter(parent, at, colors = ['#8d8880']) {
  const pieces = Array.from({ length: 16 }, (_, i) => {
    const mesh = shard(colors[i % colors.length]);
    mesh.scale.set(0.4 + Math.random(), 0.3 + Math.random() * 0.6, 0.4 + Math.random());
    mesh.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, Math.random() * 0.3, (Math.random() - 0.5) * 0.4));
    mesh.castShadow = true;
    parent.add(mesh);
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.8 + Math.random() * 2;
    return { mesh, from: mesh.position.clone(), v: new THREE.Vector3(Math.cos(angle) * speed, 2 + Math.random() * 3, Math.sin(angle) * speed), spin: Math.random() * 14 };
  });
  return tween(0.75, (k) => {
    const t = k * 0.75;
    for (const { mesh, from, v, spin } of pieces) {
      mesh.position.set(from.x + v.x * t, Math.max(0.03, from.y + v.y * t - 9 * t * t), from.z + v.z * t);
      mesh.rotation.set(spin * t, spin * t * 0.7, 0);
      if (k > 0.75) mesh.scale.multiplyScalar(0.86);
    }
  }, ease.linear).then(() => pieces.forEach(({ mesh }) => { mesh.material.dispose(); mesh.removeFromParent(); }));
}

export function vanish(object) {
  return moveTo(object, { scale: 0.001 }, 0.2).then(() => object.remove());
}

// The terrace goes on around the table. It is only seen on wide screens
export function buildFloor() {
  let clay = null;
  buildPatio().traverse((o) => { if (o.isMesh && o.material.name === 'paving') clay = o.material; });
  const plane = new THREE.PlaneGeometry(64, 30).rotateX(-Math.PI / 2);
  const { uv } = plane.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (64 / 1.9), uv.getY(i) * (30 / 1.9));
  plane.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3).fill(0.82), 3));
  const floor = new THREE.Mesh(plane, clay ?? solid('#a88f6c', 0.95));
  floor.position.set(0, -0.34, 7.9);
  floor.receiveShadow = true;
  return floor;
}

export function buildPatio() {
  if (hasModel('patio')) return model('patio');
  const patio = new THREE.Group();
  const ground = box(40, 0.1, 30, solid('#a88f6c', 0.95));
  ground.position.set(0, -1.6, -6);
  const wall = box(40, 12, 0.4, solid('#e6d8bd', 0.95));
  wall.position.set(0, 4, -14);
  return patio.add(ground, wall);
}
