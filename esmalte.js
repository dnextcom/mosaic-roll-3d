// «Cuerda seca»: flat glazes kept apart by a line of manganese ink, as on Andalusian and Manises tiles.
// Shared by the 3D modules: the glaze material, the ink outline, the painted tiles and the camera framing.
import * as THREE from './vendor/three.module.min.js';

export const INK = '#1b1426';
export const clays = {
  cream: '#f7ebcf', lime: '#fbf4e2', cobalt: '#1d4fb8', night: '#152c6b', honey: '#efa823', green: '#1c8f5e',
  terracotta: '#cf4f2c', clay: '#b9562f', clayDark: '#7f3220', turquoise: '#2ba8a0', brass: '#e2b04a',
};

/* ---------- Glaze ---------- */
let steps = null;
// Three hard steps of light: shadow, body and lit glaze.
function lightSteps() {
  if (steps) return steps;
  steps = new THREE.DataTexture(new Uint8Array([120, 190, 255, 255]), 4, 1, THREE.RedFormat);
  steps.minFilter = steps.magFilter = THREE.NearestFilter;
  steps.needsUpdate = true;
  return steps;
}

// Adds a crisp kiln highlight where the surface faces the lamp.
function kilnShine(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    #if NUM_DIR_LIGHTS > 0
      vec3 halfway = normalize(directionalLights[0].direction + normalize(vViewPosition));
      outgoingLight += vec3(1., .96, .86) * smoothstep(.955, .97, dot(normal, halfway)) * .26;
    #endif
    #include <opaque_fragment>`);
}

export function glaze(options = {}, { shiny = true } = {}) {
  const material = new THREE.MeshToonMaterial({ gradientMap: lightSteps(), ...options });
  if (shiny) {
    material.onBeforeCompile = kilnShine;
    material.customProgramCacheKey = () => 'kiln-shine';
  }
  return material;
}

/* ---------- Ink outline ---------- */
const shells = new WeakMap();
// Copy of a geometry whose coincident vertices share one normal, so the outline never splits at hard edges.
export function inkShell(geometry) {
  if (shells.has(geometry)) return shells.get(geometry);
  const { position, normal } = geometry.attributes;
  const sums = new Map();
  const keyOf = index => `${Math.round(position.getX(index) * 1e4)},${Math.round(position.getY(index) * 1e4)},${Math.round(position.getZ(index) * 1e4)}`;
  for (let index = 0; index < position.count; index++) {
    const key = keyOf(index);
    const direction = new THREE.Vector3().fromBufferAttribute(normal, index);
    const known = sums.get(key) ?? [];
    // Repeated faces on the same plane count once; otherwise a triangulated side would tilt the corner.
    if (!known.some(other => other.distanceToSquared(direction) < 1e-4)) known.push(direction);
    sums.set(key, known);
  }
  const smooth = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index++) {
    sums.get(keyOf(index)).reduce((total, direction) => total.add(direction), new THREE.Vector3()).normalize().toArray(smooth, index * 3);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', position);
  shell.setAttribute('normal', new THREE.BufferAttribute(smooth, 3));
  if (geometry.index) shell.setIndex(geometry.index);
  shells.set(geometry, shell);
  return shell;
}

const inks = new Map();
export function ink(width = .03, color = INK) {
  const key = `${width}/${color}`;
  if (inks.has(key)) return inks.get(key);
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`);
  };
  material.customProgramCacheKey = () => `ink-${key}`;
  inks.set(key, material);
  return material;
}

const untouchable = () => {};
export function outlined(mesh, width = .03, color = INK) {
  const line = new THREE.Mesh(inkShell(mesh.geometry), ink(width, color));
  line.raycast = untouchable;
  line.userData.ink = true;
  mesh.add(line);
  return mesh;
}
// Follows a mesh whose geometry was swapped, such as a die that turns into another one.
export function reline(mesh) {
  for (const child of mesh.children) if (child.userData.ink) child.geometry = inkShell(mesh.geometry);
}

/* ---------- Camera ---------- */
// The interface covers part of the canvas; the table is framed in what stays visible.
export function framing(width, height, { left = 0, right = 0, top = 0, bottom = 0 } = {}) {
  const freeWidth = Math.max(width * .4, width - left - right);
  const freeHeight = Math.max(height * .4, height - top - bottom);
  return {
    aspect: freeWidth / freeHeight,
    offsetX: (right - left) / 2 || 0,
    offsetY: (bottom - top) / 2 || 0,
    zoomOut: height / freeHeight,
  };
}

// How much of the canvas the panels cover: a narrow one stands at the left, a wide one hangs from the top.
export function coverage(canvas, { heads = [], foot = null } = {}) {
  const insets = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const head of heads) {
    if (!head?.width || !head.height) continue;
    if (head.width < canvas.width / 2) insets.left = Math.max(insets.left, head.right - canvas.left);
    else insets.top = Math.max(insets.top, head.bottom - canvas.top);
  }
  if (foot?.width && foot.height) insets.bottom = canvas.bottom - foot.top;
  return insets;
}

// Closest camera that keeps every point inside the frame, looking down at `pitch` (radians) and turned by `yaw`.
export function fitCamera(points, { yaw, pitch, fov, aspect }) {
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new THREE.Vector3().crossVectors(back, right);
  const tall = Math.tan(THREE.MathUtils.degToRad(fov / 2)), wide = tall * aspect;
  // Each side of the frame is a plane; the point that pushes it furthest decides where it goes.
  const push = (axis, slope) => {
    const high = Math.max(...points.map(point => point.dot(axis) + slope * point.dot(back)));
    const low = Math.max(...points.map(point => -point.dot(axis) + slope * point.dot(back)));
    return { depth: (high + low) / (2 * slope), centre: (high - low) / 2 };
  };
  const across = push(right, wide), along = push(up, tall);
  const depth = Math.max(across.depth, along.depth);
  const position = right.multiplyScalar(across.centre).addScaledVector(up, along.centre).addScaledVector(back, depth);
  // The camera orbits around the spot of the table it is looking at.
  const distance = position.y / back.y;
  return { position, target: position.clone().addScaledVector(back, -distance), distance };
}

/* ---------- Painted tiles ---------- */
export function canvasMap(width, height, draw, repeat = null) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); }
  return map;
}

// Fills a shape with glaze and draws the ink line around it.
export function cell(g, path, fill, line = 5) {
  g.fillStyle = fill;
  g.fill(path);
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.stroke(path);
}

export function starPath(x, y, radius, points = 8, inner = .72, turn = 0) {
  const path = new Path2D();
  for (let i = 0; i < points * 2; i++) {
    const angle = turn + i * Math.PI / points - Math.PI / 2;
    const reach = i % 2 ? radius * inner : radius;
    path[i ? 'lineTo' : 'moveTo'](x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  path.closePath();
  return path;
}

export function discPath(x, y, radius) {
  const path = new Path2D();
  path.arc(x, y, radius, 0, Math.PI * 2);
  return path;
}

// A petal that leaves (x, y) at an angle.
export function petalPath(x, y, length, width, angle) {
  const path = new Path2D();
  const at = (along, across) => [x + Math.cos(angle) * along - Math.sin(angle) * across, y + Math.sin(angle) * along + Math.cos(angle) * across];
  path.moveTo(x, y);
  path.quadraticCurveTo(...at(length * .45, width), ...at(length, 0));
  path.quadraticCurveTo(...at(length * .45, -width), x, y);
  return path;
}

// Uneven glaze: a few broad translucent brush strokes, always the same for the same seed.
export function brushed(g, width, height, seed = 7, strength = .06) {
  let grain = seed;
  const noise = () => (grain = grain * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    g.fillStyle = noise() < .5 ? `rgba(255,255,255,${strength * noise()})` : `rgba(27,20,38,${strength * .8 * noise()})`;
    g.beginPath();
    g.ellipse(noise() * width, noise() * height, width * (.1 + noise() * .25), height * (.03 + noise() * .1), noise() * .6 - .3, 0, Math.PI * 2);
    g.fill();
  }
}

// The board tile: a cobalt flower whose corners complete a star with the neighbouring tiles.
export function flowerTile(g, size) {
  g.fillStyle = clays.cream;
  g.fillRect(0, 0, size, size);
  brushed(g, size, size, 5, .1);
  const half = size / 2, line = size * .018;
  for (const [x, y] of [[0, 0], [size, 0], [0, size], [size, size]]) {
    cell(g, starPath(x, y, size * .24, 8, .74), clays.cobalt, line);
    cell(g, discPath(x, y, size * .1), clays.honey, line);
  }
  for (let i = 0; i < 4; i++) cell(g, petalPath(half, half, size * .34, size * .13, i * Math.PI / 2), clays.cobalt, line);
  for (let i = 0; i < 4; i++) cell(g, petalPath(half, half, size * .24, size * .09, i * Math.PI / 2 + Math.PI / 4), clays.green, line);
  cell(g, discPath(half, half, size * .075), clays.honey, line);
}

// Interlaced star tile for skirtings, borders and the workshop walls.
export function latticeTile(g, size) {
  g.fillStyle = clays.lime;
  g.fillRect(0, 0, size, size);
  const half = size / 2, line = size * .022;
  for (const [x, y, fill] of [[0, 0, clays.green], [size, 0, clays.terracotta], [0, size, clays.terracotta], [size, size, clays.green]]) cell(g, starPath(x, y, size * .3, 4, .55), fill, line);
  cell(g, starPath(half, half, size * .44, 8, .76), clays.cobalt, line);
  cell(g, starPath(half, half, size * .25, 8, .76), clays.lime, line);
  cell(g, discPath(half, half, size * .1), clays.honey, line);
}

// Fired clay floor with small glazed insets where four tiles meet.
export function clayFloor(g, size) {
  const half = size / 2, line = size * .012;
  let grain = 13;
  const noise = () => (grain = grain * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#8d3d24';
  g.fillRect(0, 0, size, size);
  for (let row = 0; row < 2; row++) for (let column = 0; column < 2; column++) {
    const tone = 8 + noise() * 14;
    const tile = new Path2D();
    tile.rect(column * half + line, row * half + line, half - line * 2, half - line * 2);
    g.fillStyle = `hsl(${14 + noise() * 4} 55% ${38 + tone * .4}%)`;
    g.fill(tile);
  }
  brushed(g, size, size, 31, .1);
  g.strokeStyle = 'rgba(27,20,38,.55)';
  g.lineWidth = line * 1.4;
  for (const at of [0, half, size]) { g.beginPath(); g.moveTo(at, 0); g.lineTo(at, size); g.moveTo(0, at); g.lineTo(size, at); g.stroke(); }
  const inset = new Path2D();
  const reach = size * .1;
  inset.moveTo(half, half - reach); inset.lineTo(half + reach, half); inset.lineTo(half, half + reach); inset.lineTo(half - reach, half); inset.closePath();
  cell(g, inset, clays.cream, line * 1.6);
  cell(g, starPath(half, half, reach * .55, 4, .5), clays.cobalt, line);
}
