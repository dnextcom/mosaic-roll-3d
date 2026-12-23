import { t, language, scoreText } from './idioma.js?v=esmaltes-77';
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { DiceArt, tileArt, plateArt, cellTileArt } from './arte.js?v=esmaltes-77';
import { projectBoard } from './unicos.js?v=esmaltes-77';
import { getDieSpec, comboCatalog, powers as powerCatalog } from './catalogo.js?v=esmaltes-77';
import { stainedTarget } from './reglas.js?v=esmaltes-77';

export const HAND = 32;
export const POWER = 48;
export const UNIQUE = 64;
export const PLATE = 80;
export const ROLL_TIME = 850;
export const comboKeys = ['pair', 'trio', 'quartet', 'straight', 'longStraight', 'line', 'mono', 'chromatic', 'panel'];
const spacing = 1.365;
const xAxis = new THREE.Vector3(1, 0, 0);
const yAxis = new THREE.Vector3(0, 1, 0);
const zAxis = new THREE.Vector3(0, 0, 1);
const rollAxis = new THREE.Vector3(1, .57, .66).normalize();
const angle = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const twinSize = .55;
const twinGap = .52;
const orientations = [null, new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(xAxis, -Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(zAxis, Math.PI / 2), new THREE.Quaternion().setFromAxisAngle(zAxis, -Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(xAxis, Math.PI / 2), new THREE.Quaternion().setFromAxisAngle(xAxis, Math.PI)];

// Procedural textures for the workshop: wood grain, felt and Manises tiles. A fixed seed keeps them identical on every load.
let grain = 3;
const noise = () => (grain = grain * 16807 % 2147483647) / 2147483647;
function paintedTexture(draw, { repeat = 0, size = 256 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(repeat, repeat); }
  return map;
}
const speckle = (g, size, count, alpha) => {
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(0,0,0,${alpha * (.4 + noise())})`;
    g.beginPath(); g.arc(noise() * size, noise() * size, .4 + noise() * 1.4, 0, Math.PI * 2); g.fill();
  }
};
function woodMaterial(base, line, repeat, roughness) {
  const map = paintedTexture((g, size) => {
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    g.strokeStyle = line;
    for (let i = 0; i < 70; i++) {
      g.globalAlpha = .08 + noise() * .2; g.lineWidth = .6 + noise() * 1.6;
      const y = noise() * size;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(size * .3, y + (noise() - .5) * 14, size * .7, y + (noise() - .5) * 14, size, y); g.stroke();
    }
    g.globalAlpha = 1;
    speckle(g, size, 900, .05);
  }, { repeat });
  return new THREE.MeshPhysicalMaterial({ map, roughness, clearcoat: .2, clearcoatRoughness: .5 });
}
function feltMaterial(color) {
  const map = paintedTexture((g, size) => {
    g.fillStyle = color; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${noise() * .035})`; g.fillRect(noise() * size, noise() * size, 1, 1); }
  }, { repeat: 3 });
  return new THREE.MeshStandardMaterial({ map, roughness: 1 });
}
// Cream Manises tile with a cobalt flower and a saffron centre.
function manisesMaterial() {
  const map = paintedTexture((g, size) => {
    g.fillStyle = '#F2ECDF'; g.fillRect(0, 0, size, size);
    speckle(g, size, 60, .06);
    g.fillStyle = '#24418F';
    for (const [cx, cy] of [[0, 0], [size, 0], [0, size], [size, size]]) { g.beginPath(); g.arc(cx, cy, size * .2, 0, Math.PI * 2); g.fill(); }
    for (const [cx, cy, rx, ry] of [[.5, .3, .06, .14], [.5, .7, .06, .14], [.3, .5, .14, .06], [.7, .5, .14, .06]]) {
      g.beginPath(); g.ellipse(cx * size, cy * size, rx * size, ry * size, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#D99A22'; g.beginPath(); g.arc(size / 2, size / 2, size * .06, 0, Math.PI * 2); g.fill();
  });
  return new THREE.MeshPhysicalMaterial({ map, roughness: .2, clearcoat: 1, clearcoatRoughness: .1 });
}

function mesh(geometry, material, x, y, z, shadow = true) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.castShadow = shadow;
  result.receiveShadow = true;
  return result;
}

function appearance(spec, die) {
  if (!die.numberChanged && die.tint == null && !die.tintRainbow && !die.echo && !die.stained) return spec;
  const faces = [...spec.faces];
  faces[die.face] = die.value;
  const rainbow = spec.rainbow || Boolean(die.stained || die.tintRainbow);
  return { ...spec, faces, numberChanged: die.numberChanged, tint: (die.stained || die.tintRainbow) ? null : die.tint, echo: die.echo, rainbow };
}

const uprightYaw = [0, 0, -Math.PI / 2, Math.PI / 2, Math.PI, 0];
const appearanceKey = die => [die.value, die.stone, die.numberChanged, (die.stained || die.tintRainbow) ? null : die.tint, die.echo, Boolean(die.stained || die.tintRainbow)].join('/');
const rotationFor = die => {
  const yaw = die.isUnique
    ? (uprightYaw[die.face] ?? 0) + angle(((die.slot ?? 1) - 1) * 4)
    : angle((die.slot - 1.5) * 5);
  return new THREE.Quaternion().setFromAxisAngle(yAxis, yaw).multiply(orientations[die.face + 1]);
};
function rollParams(die) {
  const s = (die.slot ?? 0) + (die.isUnique ? 4 : 0);
  const sign = (s + die.face) % 2 ? 1 : -1;
  const spinAxis = new THREE.Vector3(
    sign * (0.7 + ((s * 3 + die.face) % 5) * 0.12),
    0.45 + ((s + die.face * 2) % 4) * 0.14,
    (s % 2 ? 1 : -1) * (0.55 + ((s + die.face) % 4) * 0.15)
  ).normalize();
  const spinAmount = 10.5 + (s % 4) * 1.4 + (die.face % 3) * 1.5;
  return { spinAxis, spinAmount };
}

export class Table {
  constructor(canvas, labels, art = new DiceArt(), { lowPower = false } = {}) {
    this.canvas = canvas;
    this.labels = labels;
    this.art = art;
    this.lowPower = Boolean(lowPower);
    this.touchDevice = typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;
    this.lastRender = 0;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.lowPower, powerPreference: 'high-performance' });
    } catch {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.lowPower ? 1 : (this.touchDevice ? 1.25 : 1.5)));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .92;
    this.renderer.shadowMap.enabled = !this.lowPower;
    this.renderer.shadowMap.type = this.touchDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    // A soft room reflection lets the glaze, the gold marks and the brass catch the light.
    this.envTexture = null;
    this.scene.environment = this.lowPower ? null : this.getEnvTexture();
    this.scene.environmentIntensity = .24;
    // Skins may tint the room behind the table through the --scene custom property.
    this.scene.background = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--scene').trim() || 0xe9e1d4);
    this.camera = new THREE.PerspectiveCamera(35, 1, .1, 50);
    this.ray = new THREE.Raycaster();
    this.rayPoint = new THREE.Vector2();
    this.dragPlane = new THREE.Plane(yAxis, -1.16);
    this.board = new THREE.Group();
    this.effects = new THREE.Group();
    this.shatterGroup = new THREE.Group();
    this.shatters = [];
    this.shardGeom = new THREE.DodecahedronGeometry(0.125, 0);
    this.shardRingGeom = new THREE.RingGeometry(0.28, 0.42, 24);
    this.powerShelf = new THREE.Group();
    this.powerMeshes = [];
    this.powerEntries = [];
    this.litPowers = new Set();
    this.selectedPower = -1;
    this.lastMarks = null;
    this.stainedCell = -1;
    this.plateShelf = new THREE.Group();
    this.plateMeshes = [];
    this.plateEntries = [];
    this.litPlates = new Set();
    this.scoringPlate = -1;
    this.highlight = new THREE.Group();
    this.lit = new Set();
    this.models = new Map();
    this.extras = new Map();
    this.uniqueTray = [];
    this.uniqueRackGroup = new THREE.Group();
    this.tray = [];
    this.cells = [];
    this.tags = [];
    this.rows = 2;
    this.cols = 3;
    this.boardSets = new Map();
    this.cellModMaterials = new Map();
    this.selected = -1;
    this.focused = -1;
    this.armed = -1;
    this.expandAnim = null;
    this.onLayout = null;
    this.dirty = true;
    this.decor = new THREE.Group();
    this.scene.add(this.board, this.effects, this.shatterGroup, this.powerShelf, this.plateShelf, this.highlight, this.uniqueRackGroup, this.decor);
    this.reset();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(canvas);
    } else {
      addEventListener('resize', () => this.resize());
    }
  }

  async load() {
    this.wood = woodMaterial('#4A2F1E', '#2C1B10', 2, .45);
    this.cobalt = this.wood;
    this.slates = feltMaterial('#22304F');
    this.grout = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: .95 });
    this.brass = new THREE.MeshStandardMaterial({ color: 0xb8954a, roughness: .32, metalness: 1 });
    this.clay = new THREE.MeshPhysicalMaterial({ color: 0xf2ecdf, roughness: .25, clearcoat: 1, clearcoatRoughness: .12 });
    this.gold = new THREE.MeshBasicMaterial({ color: 0xffcb69, toneMapped: false });
    this.aqua = new THREE.MeshBasicMaterial({ color: 0x6aebdc, toneMapped: false });
    this.porcelain = manisesMaterial();
    this.tileMaterials = [this.clay, this.clay, this.porcelain, this.clay, this.clay, this.clay];

    const hemisphere = new THREE.HemisphereLight(0xfff4e6, 0x6a5a48, .5);
    const lamp = new THREE.DirectionalLight(0xfff0d8, 2.2);
    lamp.position.set(-5, 9, 4);
    lamp.castShadow = !this.lowPower;
    const shadowSize = this.touchDevice ? 1024 : 2048;
    lamp.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(lamp.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .5, far: 30 });
    lamp.shadow.bias = -.0004;
    lamp.shadow.normalBias = .02;
    this.lamp = lamp;
    this.scene.add(hemisphere, lamp);
    const floor = mesh(new THREE.PlaneGeometry(40, 40), woodMaterial('#A47E5A', '#7A5A3E', 6, .7), 0, -.89, 0, false);
    this.floor = floor;
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    this.applyMaterialQuality();
    // One walnut board holds the whole game: plates, power tiles, mosaic, hand and unique pockets.
    this.scene.add(mesh(new RoundedBoxGeometry(10.8, .43, 11.2, 3, .07), this.wood, 0, -.67, -.40));

    // The hand: a felt strip set into the board with a fine brass edge.
    this.scene.add(mesh(new RoundedBoxGeometry(4.84, .24, 1.27, 2, .07), this.wood, 0, -.22, 2.83));
    this.scene.add(mesh(new RoundedBoxGeometry(4.68, .073, 1.13, 1, .02), this.brass, 0, -.083, 2.83));
    this.scene.add(mesh(new RoundedBoxGeometry(4.6, .086, 1.06, 1, .02), this.slates, 0, -.044, 2.83, false));
    const socketGeometry = new RoundedBoxGeometry(.99, .102, .91, 2, .045);
    for (let slot = 0; slot < 4; slot++) {
      const location = this.slot(slot);
      const socket = mesh(socketGeometry, this.slates, location.x, -.002, location.z, false);
      socket.userData.id = HAND + slot;
      this.tray.push(socket);
      this.scene.add(socket);
    }

    this.focusRing = this.createCellFrame(this.aqua, .075, 1.24, .585, .032);
    this.highlightRing = this.createCellFrame(this.gold, .036, 1.17, .575, .017);
    this.focusRing.visible = false;
    this.scene.add(this.focusRing);
    this.configure(2, 3);
  }

  applyMaterialQuality() {
    const cc = this.lowPower ? 0 : 1;
    if (this.clay) this.clay.clearcoat = cc;
    if (this.porcelain) this.porcelain.clearcoat = cc;
    if (this.wood) this.wood.clearcoat = this.lowPower ? 0 : .2;
    if (this.floor?.material) this.floor.material.clearcoat = this.lowPower ? 0 : .2;
    if (this.decor) {
      this.decor.traverse(obj => {
        if (obj.userData?.decorLight) obj.visible = !this.lowPower;
        for (const mat of [obj.material].flat().filter(Boolean)) {
          if (mat.userData?.baseClearcoat != null) mat.clearcoat = this.lowPower ? 0 : mat.userData.baseClearcoat;
        }
      });
    }
  }

  getEnvTexture() {
    if (!this.envTexture) {
      const environment = new THREE.PMREMGenerator(this.renderer);
      this.envTexture = environment.fromScene(new RoomEnvironment(), .04).texture;
      environment.dispose();
    }
    return this.envTexture;
  }

  setLowPower(enabled) {
    this.lowPower = Boolean(enabled);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.lowPower ? 1 : (this.touchDevice ? 1.25 : 1.5)));
    if (this.width && this.height) this.renderer.setSize(this.width, this.height, false);
    this.renderer.shadowMap.enabled = !this.lowPower;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.lamp) this.lamp.castShadow = !this.lowPower;
    this.scene.environment = this.lowPower ? null : this.getEnvTexture();
    this.applyMaterialQuality();
    this.dirty = true;
  }

  createCellFrame(material, thickness = .036, span = 1.17, offset = .575, height = .017) {
    const group = new THREE.Group();
    for (const side of [-1, 1]) {
      group.add(mesh(new THREE.BoxGeometry(span, height, thickness), material, 0, 0, side * offset, false));
      group.add(mesh(new THREE.BoxGeometry(thickness, height, span), material, side * offset, 0, 0, false));
    }
    return group;
  }

  cell(index) {
    return new THREE.Vector3((index % this.cols - (this.cols - 1) / 2) * spacing, .349,
      1.055 + (Math.floor(index / this.cols) + 1 - this.rows) * spacing);
  }

  isPortrait() {
    const width = this.canvas?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1);
    const height = this.canvas?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 1);
    return (width / height) < 0.88;
  }

  slot(index) { return new THREE.Vector3((index - 1.5) * 1.105, .052, 2.83); }

  uniqueSlot(index) {
    if (this.isPortrait()) {
      return new THREE.Vector3((index - 1) * 1.105, .052, 4.08);
    }
    const leftX = -(this.cols * spacing / 2 + 1.28);
    const z = -0.31 + index * spacing;
    return new THREE.Vector3(leftX, .052, z);
  }

  destination(id) {
    if (id >= UNIQUE) {
      const at = this.uniqueSlot(id - UNIQUE);
      at.y += .43;
      return at;
    }
    const at = id >= HAND ? this.slot(id - HAND) : this.cell(id);
    at.y += .43;
    return at;
  }

  rebuildUniqueRack() {
    if (!this.uniqueRackGroup) return;
    this.uniqueRackGroup.clear();
    this.uniqueTray = [];
    const portrait = this.isPortrait();
    this.rackIsPortrait = portrait;

    if (portrait) {
      const uWidth = 3.65;
      const zRack = 4.08;
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(uWidth, .22, 1.15, 2, .09), this.cobalt, 0, -.23, zRack));
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(uWidth - .14, .07, 1.02, 1, .03), this.brass, 0, -.088, zRack));
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(uWidth - .24, .08, .92, 1, .03), this.slates, 0, -.048, zRack));
      const socketGeometry = new RoundedBoxGeometry(.95, .102, .88, 2, .045);
      for (let slot = 0; slot < 3; slot++) {
        const loc = this.uniqueSlot(slot);
        const socket = mesh(socketGeometry, this.slates, loc.x, -.002, loc.z, false);
        socket.userData.id = UNIQUE + slot;
        this.uniqueTray.push(socket);
        this.uniqueRackGroup.add(socket);
      }
    } else {
      const leftX = -(this.cols * spacing / 2 + 1.28);
      const rackCenterZ = 1.055;
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(1.28, .24, 3 * spacing + .22, 2, .1), this.cobalt, leftX, -.22, rackCenterZ));
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(1.15, .073, 3 * spacing + .1, 1, .035), this.brass, leftX, -.083, rackCenterZ));
      this.uniqueRackGroup.add(mesh(new RoundedBoxGeometry(1.05, .086, 3 * spacing, 1, .036), this.slates, leftX, -.044, rackCenterZ));
      const socketGeometry = new RoundedBoxGeometry(.95, .102, .95, 2, .045);
      for (let slot = 0; slot < 3; slot++) {
        const loc = this.uniqueSlot(slot);
        const socket = mesh(socketGeometry, this.slates, loc.x, -.002, loc.z, false);
        socket.userData.id = UNIQUE + slot;
        this.uniqueTray.push(socket);
        this.uniqueRackGroup.add(socket);
      }
    }
    this.dirty = true;
  }

  configure(rows, cols) {
    this.rows = rows;
    this.cols = cols;
    this.expandAnim = null;
    this.board.clear();
    const size = `${rows}x${cols}`;
    let set = this.boardSets.get(size);
    if (!set) {
      const center = 1.055 - (rows - 1) * spacing / 2;
      const width = (cols - 3) * spacing;
      const depth = (rows - 3) * spacing;
      const group = new THREE.Group();
      group.add(mesh(new RoundedBoxGeometry(4.64 + width, .15, 4.64 + depth, 2, .065), this.wood, 0, -.31, center));
      group.add(mesh(new RoundedBoxGeometry(4.70 + width, .36, 4.70 + depth, 2, .15), this.cobalt, 0, -.105, center));
      group.add(mesh(new RoundedBoxGeometry(4.58 + width, .077, 4.58 + depth, 1, .031), this.brass, 0, .058, center));
      group.add(mesh(new RoundedBoxGeometry(4.44 + width, .12, 4.44 + depth, 2, .05), this.slates, 0, .118, center));
      const geometry = new RoundedBoxGeometry(1.28, .175, 1.28, 2, .055);
      const cells = Array.from({ length: rows * cols }, (_, index) => {
        const at = this.cell(index);
        const tile = mesh(geometry, this.tileMaterials, at.x, .261, at.z);
        tile.userData.id = index;
        group.add(tile);
        return tile;
      });
      set = { group, cells };
      this.boardSets.set(size, set);
    }
    this.board.add(set.group);
    set.group.scale.set(1, 1, 1);
    for (const tile of set.cells) { tile.position.y = .261; tile.scale.setScalar(1); }
    this.cells = set.cells;

    this.rebuildUniqueRack();

    this.reset();
  }

  animateExpand(prevRows, prevCols, now = performance.now()) {
    const set = this.boardSets.get(`${this.rows}x${this.cols}`);
    if (!set) return;
    const newCells = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (r >= prevRows || c >= prevCols) {
          const tile = this.cells[r * this.cols + c];
          if (tile) newCells.push({ tile, order: newCells.length });
        }
      }
    }
    this.expandAnim = {
      group: set.group,
      fromX: clamp(prevCols / this.cols, 0.5, 1),
      fromZ: clamp(prevRows / this.rows, 0.5, 1),
      newCells,
      start: now + 350,
      duration: 1650,
    };
    this.dirty = true;
  }

  mount(powers, comboLevels = {}, asleep = []) {
    const levelStr = comboKeys.map(k => comboLevels[k] || 1).join('-');
    const key = `${this.rows}/${powers.join('/')}/${levelStr}/${asleep.join(',')}`;
    if (key === this.mountKey) return;
    this.mountKey = key;

    for (const piece of this.powerShelf.children) {
      piece.geometry?.dispose?.();
      if (Array.isArray(piece.material)) piece.material.forEach(mat => { if (mat !== this.brass && mat !== this.cobalt) mat?.dispose?.(); });
      else if (piece.material && piece.material !== this.cobalt && piece.material !== this.brass) piece.material.dispose?.();
    }
    this.powerShelf.clear();
    this.powerMeshes = [];
    this.powerEntries = [];

    const zPower = this.cell(0).z - 1.25;
    if (powers.length) {
      const gap = 1.02;
      this.powerShelf.add(mesh(new RoundedBoxGeometry(powers.length * gap + .15, .55, 1.11, 2, .075), this.cobalt, 0, -.052, zPower));
      const powerHaloGeom = new THREE.TorusGeometry(0.58, 0.025, 8, 32);
      powers.forEach((id, index) => {
        const art = tileArt(id);
        const isAsleep = asleep.includes(id);
        const accentColor = new THREE.Color(art.accent || '#ffcb69');
        const surface = new THREE.MeshStandardMaterial({
          map: art.map,
          color: isAsleep ? 0x5c6478 : 0xffffff,
          roughness: isAsleep ? .86 : .38,
          emissive: isAsleep ? 0x1e293b : accentColor,
          emissiveIntensity: isAsleep ? 0.25 : 0,
        });
        const x = (index - (powers.length - 1) / 2) * gap;
        const baseY = isAsleep ? .265 : .303;
        const piece = mesh(new RoundedBoxGeometry(.93, .16, .93, 2, .055),
          [this.brass, this.brass, surface, this.brass, this.brass, this.brass], x, baseY, zPower);
        if (isAsleep) piece.rotation.x = 0.08;
        piece.userData.id = POWER + index;
        const haloMat = new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0, depthWrite: false });
        const halo = mesh(powerHaloGeom, haloMat, x, baseY - 0.03, zPower, false);
        halo.rotation.x = Math.PI / 2;
        halo.visible = false;
        this.powerMeshes.push(piece);
        this.powerEntries.push({ key: id, name: powerCatalog[id]?.name || '', mesh: piece, halo, topMat: surface, haloMat, baseY, accent: accentColor });
        this.powerShelf.add(halo, piece);
      });
    }

    // Plate shelf: two-tier Spanish alacena in cobalt and brass
    // Lower tier: 5 value combos (pair, trio, quartet, straight, longStraight)
    // Upper tier: 4 pattern/color combos (line, mono, chromatic, panel) with open center for HUD
    for (const piece of this.plateShelf.children) {
      piece.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach(mat => { if (mat !== this.brass && mat !== this.clay) mat?.dispose?.(); });
        else if (child.material && child.material !== this.cobalt && child.material !== this.brass && child.material !== this.clay) child.material.dispose?.();
      });
    }
    this.plateShelf.clear();
    this.plateMeshes = [];
    this.plateEntries = [];

    const zLower = zPower - 0.74;
    const zUpper = zLower - 0.52;
    const shelfWidth = 5.24;
    const upperWidth = 4.60;

    // Lower tier shelf: wide sturdy base holding 5 plates (cobalt with brass inlay and retaining lip)
    this.plateShelf.add(mesh(new RoundedBoxGeometry(shelfWidth, .22, .56, 2, .05), this.cobalt, 0, .05, zLower));
    this.plateShelf.add(mesh(new RoundedBoxGeometry(shelfWidth - .04, .025, .50, 1, .015), this.brass, 0, .165, zLower));
    this.plateShelf.add(mesh(new THREE.BoxGeometry(shelfWidth - .06, .026, .02), this.brass, 0, .185, zLower + .23));

    // Upper tier shelf: stepped back holding 4 plates (cobalt with brass inlay and retaining lip)
    this.plateShelf.add(mesh(new RoundedBoxGeometry(upperWidth, .15, .50, 2, .04), this.cobalt, 0, .36, zUpper));
    this.plateShelf.add(mesh(new RoundedBoxGeometry(upperWidth - .04, .025, .44, 1, .015), this.brass, 0, .44, zUpper));
    this.plateShelf.add(mesh(new THREE.BoxGeometry(upperWidth - .06, .026, .02), this.brass, 0, .46, zUpper + .21));

    // Side pillars connecting the tiers
    const midZ = (zLower + zUpper) / 2;
    for (const side of [-1, 1]) {
      const posX = side * (shelfWidth * 0.44 - 0.08);
      this.plateShelf.add(mesh(new RoundedBoxGeometry(.16, .48, .44, 2, .035), this.cobalt, posX, .26, midZ));
      this.plateShelf.add(mesh(new RoundedBoxGeometry(.18, .03, .46, 1, .015), this.brass, posX, .505, midZ));
    }

    // Backboard and gilded crown molding behind the upper tier
    const backZ = zUpper - 0.24;
    this.plateShelf.add(mesh(new RoundedBoxGeometry(upperWidth + .10, .54, .05, 2, .02), this.cobalt, 0, .56, backZ));
    this.plateShelf.add(mesh(new THREE.BoxGeometry(upperWidth + .12, .04, .07), this.brass, 0, .835, backZ));

    // Mount 9 mastery plates:
    // Lower tier (indices 0..4, 5 plates): pair, trio, quartet, straight, longStraight
    // Upper tier (indices 5..8, 4 plates): line, mono, chromatic, panel
    const radius = 0.38;
    const height = 0.048;
    const plateGeom = new THREE.CylinderGeometry(radius, radius * 0.90, height, 32);
    const sideMat = this.brass;
    const backMat = this.clay;

    // X positions for upper 4 plates: left pair (-1.62, -0.66) and right pair (+0.66, +1.62)
    // Leaves a clear central corridor for the HUD badge
    const upperX = [-1.62, -0.66, 0.66, 1.62];

    const haloGeom = new THREE.TorusGeometry(radius + 0.045, 0.026, 10, 36);
    comboKeys.forEach((comboKey, index) => {
      const level = comboLevels[comboKey] || 1;
      const isLower = index < 5;
      const x = isLower ? (index - 2) * 0.96 : upperX[index - 5];
      const y = isLower ? 0.48 : 0.74;
      const z = (isLower ? zLower : zUpper) + 0.04;

      const plateArtObj = plateArt(comboKey, level);
      const topMat = new THREE.MeshStandardMaterial({
        map: plateArtObj.map,
        emissive: new THREE.Color(0xffd779),
        emissiveMap: plateArtObj.map,
        emissiveIntensity: 0,
        roughness: 0.25,
        metalness: 0.15
      });
      const piece = mesh(plateGeom, [sideMat, topMat, backMat], x, y, z);
      piece.rotation.x = Math.PI / 2 - 0.32;
      piece.userData.id = PLATE + index;
      piece.userData.combo = comboKey;
      piece.userData.level = level;

      const haloMat = new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0, depthWrite: false });
      const halo = mesh(haloGeom, haloMat, x, y, z - 0.015, false);
      halo.rotation.x = -0.32;

      // Small brass easel support behind plate
      const easel = mesh(new THREE.BoxGeometry(0.035, 0.24, 0.14), this.brass, x, y - 0.05, z - 0.07);
      easel.rotation.x = -0.32;
      this.plateShelf.add(easel);

      this.plateMeshes.push(piece);
      this.plateEntries.push({ mesh: piece, halo, topMat, haloMat, baseY: y });
      this.plateShelf.add(halo, piece);
    });

    this.dirty = true;
  }

  powerAnchor(index) {
    const piece = this.powerMeshes[index];
    return piece ? this.anchor(piece.position) : null;
  }

  plateAnchor(index) {
    const piece = this.plateMeshes[index];
    return piece ? this.anchor(piece.position) : null;
  }

  dieAnchor(id) { return this.anchor(this.destination(id)); }

  anchor(position) {
    if (!this.width) return null;
    const screen = position.clone().project(this.camera);
    return { x: (screen.x + 1) / 2 * this.width, y: (1 - screen.y) / 2 * this.height };
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const aspect = width / height;
    const isPort = aspect < 0.88;
    if (this.rackIsPortrait !== undefined && this.rackIsPortrait !== isPort) {
      this.rebuildUniqueRack();
      for (const [die, piece] of this.models) {
        if (piece.id >= UNIQUE) {
          const to = this.destination(piece.id);
          piece.to.copy(to);
          if (!piece.dragged) piece.mesh.position.copy(to);
        }
      }
    }
    if (width !== this.width || height !== this.height) this.renderer.setSize(width, height, false);
    this.width = width;
    this.height = height;
    this.camera.aspect = aspect;
    this.camera.fov = Math.max(33, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(angle(22)) / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.updateCamera();
  }

  reset() {
    const portrait = this.isPortrait();
    this.azimuth = portrait ? 5 : 16;
    this.elevation = portrait ? 65 : 59;
    this.zoom = 1;
    this.updateCamera();
  }

  top() { this.azimuth = 0; this.elevation = 87; this.zoom = 1; this.updateCamera(); }

  orbit(dx, dy) {
    this.azimuth = clamp(this.azimuth - dx * .29, -61, 61);
    this.elevation = clamp(this.elevation + dy * .23, 38, 87);
    this.updateCamera();
  }

  zoomBy(factor) { this.zoom = clamp(this.zoom * factor, .83, 1.42); this.updateCamera(); }

  updateCamera() {
    const portrait = this.isPortrait();
    const pitch = angle(this.elevation);
    const yaw = angle(this.azimuth);
    const distance = (10.55 + (this.rows - 2) * 1.47 + (this.cols - 3) * .71) * this.zoom;
    const target = new THREE.Vector3(0, -.03, (portrait ? -.06 : .06) - (this.rows - 2) * .60);
    this.camera.position.set(Math.sin(yaw) * Math.cos(pitch) * distance, Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance).add(target);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    this.dirty = true;
  }

  cast(clientX, clientY) {
    const bounds = this.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    this.rayPoint.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2);
    this.ray.setFromCamera(this.rayPoint, this.camera);
    return Math.abs(this.rayPoint.x) <= 1 && Math.abs(this.rayPoint.y) <= 1;
  }

  pick(x, y, boardOnly = false) {
    if (!this.cast(x, y)) return -1;
    this.scene.updateMatrixWorld();
    const now = performance.now();
    const targets = [...this.models.values()].filter(piece => !piece.dragged && !piece.removing &&
      now >= piece.start + piece.duration && (!boardOnly || piece.id < HAND)).map(piece => piece.mesh);
    for (const [id, extra] of this.extras) {
      if (boardOnly && id >= HAND) continue;
      if (!extra.source || targets.includes(extra.source.mesh)) targets.push(extra.mesh);
    }
    targets.push(...this.cells);
    if (!boardOnly) targets.push(...this.tray, ...this.uniqueTray, ...this.powerMeshes, ...this.plateMeshes);
    const hit = this.ray.intersectObjects(targets, false)[0];
    return hit?.object.userData.id ?? -1;
  }

  drag(die, x, y) {
    const piece = this.models.get(die);
    if (!piece) return;
    this.cast(x, y);
    const at = this.ray.ray.intersectPlane(this.dragPlane, new THREE.Vector3());
    if (!at) return;
    piece.dragged = true;
    piece.mesh.position.copy(at);
    this.dirty = true;
  }

  focus(id, cell, armed = -1) {
    if (this.selected === id && this.focused === cell && this.armed === armed) return;
    this.selected = id;
    this.focused = cell;
    this.armed = armed;
    const isBoard = cell >= 0 && cell < this.cells.length;
    const isHand = cell >= HAND && cell < HAND + 4;
    const isUnique = cell >= UNIQUE && cell < UNIQUE + 3;
    this.focusRing.visible = isBoard || isHand || isUnique;
    const ringMat = armed >= 0 && armed === cell ? this.gold : this.aqua;
    for (const edge of this.focusRing.children) edge.material = ringMat;
    if (isBoard) {
      this.focusRing.position.copy(this.cell(cell));
      this.focusRing.position.y = .366;
    } else if (isHand) {
      this.focusRing.position.copy(this.slot(cell - HAND));
      this.focusRing.position.y = .065;
    } else if (isUnique) {
      this.focusRing.position.copy(this.uniqueSlot(cell - UNIQUE));
      this.focusRing.position.y = .065;
    }
    this.dirty = true;
  }

  lightCells(cells) {
    this.lit = new Set(cells);
    this.highlight.clear();
    for (const cell of cells) {
      const ring = this.highlightRing.clone();
      ring.visible = true;
      ring.position.copy(this.cell(cell));
      ring.position.y = .385;
      this.highlight.add(ring);
    }
    this.dirty = true;
  }

  syncCellMods(cellMods, bossData = null, board = null) {
    if (!this.tileMaterials) return;
    this.cells.forEach((tile, index) => {
      const isRift = Boolean(bossData?.rifts?.includes(index) || bossData?.rift === index);
      tile.visible = !isRift;
      if (isRift) return;
      const mod = board?.[index]?.locked ? { type: 'locked' }
        : bossData?.nextRift === index ? { type: 'nextRift' }
        : bossData?.portals?.includes(index) ? { type: 'portal' }
        : bossData?.petrify?.includes(index) ? { type: 'petrify' }
        : (cellMods?.[index] ?? null);
      if (!mod) {
        if (tile.material !== this.tileMaterials) tile.material = this.tileMaterials;
        return;
      }
      const key = mod.type === 'glaze' ? `glaze-${mod.color}` : mod.type;
      let mats = this.cellModMaterials.get(key);
      if (!mats) {
        const surface = new THREE.MeshStandardMaterial({ map: cellTileArt(mod).map, roughness: .52 });
        mats = [this.clay, this.clay, surface, this.clay, this.clay, this.clay];
        this.cellModMaterials.set(key, mats);
      }
      if (tile.material !== mats) tile.material = mats;
    });
  }

  swapCells(c1, c2, now = performance.now()) {
    let swapped = false;
    for (const piece of this.models.values()) {
      if (piece.removing || (piece.id !== c1 && piece.id !== c2)) continue;
      const nextId = piece.id === c1 ? c2 : c1;
      const to = this.destination(nextId);
      if (piece.size < 1) { to.x -= twinGap / 2; to.y -= .43 * (1 - piece.size); }
      piece.from.copy(piece.mesh.position);
      piece.to.copy(to);
      piece.id = piece.mesh.userData.id = nextId;
      piece.start = now;
      piece.duration = 260;
      piece.rolling = piece.dragged = false;
      swapped = true;
    }
    if (swapped) this.dirty = true;
    return swapped;
  }

  sync(state, now, { roll = false, dissolve = false } = {}) {
    const { rows, cols } = state;
    if (rows !== this.rows || cols !== this.cols) this.configure(rows, cols);
    this.syncCellMods(state.cellMods, state.bossData, state.board);
    this.mount(state.powers, state.comboLevels, state.bossData?.asleep || []);
    const { board } = projectBoard(state);
    this.stainedCell = stainedTarget(state, board);
    const live = new Map();
    const extraDice = new Map();
    state.board.forEach((die, id) => { if (die) live.set(die, id); });
    state.hand.forEach((die, slot) => { if (die) live.set(die, HAND + slot); });
    state.uniqueRack?.forEach((die, slot) => { if (die) live.set(die, UNIQUE + slot); });
    board.forEach((die, id) => { if (die?.echo) extraDice.set(id, { die, spec: getDieSpec(state, die) }); });
    for (const [die, piece] of this.models) {
      if (live.has(die) || piece.removing) continue;
      if (dissolve && piece.id < HAND) {
        piece.from.copy(piece.mesh.position);
        piece.start = now;
        piece.duration = 90;
        piece.removing = true;
        piece.dragged = false;
        this.spawnShatter(piece, now);
      } else this.remove(die, piece);
    }
    for (const [die, id] of live) {
      let seen = id < HAND ? board[id] : die;
      if (id === this.stainedCell && seen) seen = { ...seen, stained: true };
      const spec = getDieSpec(state, die);
      const extraValue = id >= HAND && spec.unique === 'twin' ? (die.value % 6) + 1 : seen.extra;
      const paired = extraValue != null;
      const size = paired ? twinSize : 1;
      const variant = appearanceKey(seen);
      const to = this.destination(id);
      if (paired) { to.x -= twinGap / 2; to.y -= .43 * (1 - size); }
      const existing = this.models.get(die);
      if (existing) {
        if (existing.variant !== variant || existing.spec !== spec) {
          const next = this.art.create(appearance(spec, seen), seen.stone);
          this.art.release(existing.mesh);
          existing.mesh.material = next.material;
          existing.mesh.geometry = next.geometry;
          existing.mesh.userData.art = next.userData.art;
          existing.spec = spec;
          existing.variant = variant;
        }
        const rotation = rotationFor(die);
        const shouldRoll = id >= HAND && (roll === true || (roll instanceof Set && (roll.has(die.id) || (die.isUnique && roll.has(`u_${die.uniqueIndex}`)))));
        if (shouldRoll) {
          existing.from.copy(existing.mesh.position);
          existing.to.copy(to);
          existing.rotation = rotation;
          existing.start = now + (die.slot ?? 0) * 54;
          existing.duration = 740;
          existing.rolling = true;
          existing.dragged = false;
          Object.assign(existing, rollParams(die));
        } else if (existing.id !== id || existing.dragged || existing.size !== size) {
          existing.from.copy(existing.mesh.position);
          existing.to.copy(to);
          existing.size = size;
          existing.mesh.scale.setScalar(size);
          existing.id = existing.mesh.userData.id = id;
          existing.start = now;
          existing.duration = 260;
          existing.rolling = existing.dragged = false;
          existing.rotation = rotation;
        } else {
          existing.rotation = rotation;
          if (!existing.rolling) existing.mesh.quaternion.copy(rotation);
        }
      } else {
        const model = this.art.create(appearance(spec, seen), seen.stone);
        model.position.copy(to);
        model.scale.setScalar(size);
        model.userData.id = id;
        const rotation = rotationFor(die);
        model.quaternion.copy(rotation);
        const rolling = id >= HAND && (roll === true || (roll instanceof Set && (roll.has(die.id) || (die.isUnique && roll.has(`u_${die.uniqueIndex}`)))));
        const piece = { mesh: model, id, spec, variant, size, to, from: to.clone(), rotation,
          rolling, start: now + die.slot * 54, duration: rolling ? 740 : 0, ...(rolling ? rollParams(die) : {}) };
        this.models.set(die, piece);
        this.scene.add(model);
      }
      if (paired) extraDice.set(id, { die: { ...seen, value: extraValue, numberChanged: true }, spec, source: this.models.get(die) });
    }
    for (const [id, extra] of this.extras) if (!extraDice.has(id)) this.removeExtra(id, extra);
    for (const [id, { die, spec, source }] of extraDice) {
      const existing = this.extras.get(id);
      const variant = appearanceKey(die);
      if (existing && existing.variant === variant && existing.spec === spec && existing.source === source) continue;
      if (existing) this.removeExtra(id, existing);
      const model = this.art.create(appearance(spec, die), die.stone);
      model.userData.id = id;
      model.position.copy(this.destination(id));
      model.scale.setScalar(source ? twinSize : .77);
      model.quaternion.copy(rotationFor(die));
      this.extras.set(id, { mesh: model, variant, spec, source });
      this.scene.add(model);
    }
    this.dirty = true;
  }

  remove(die, piece) { this.scene.remove(piece.mesh); this.art.release(piece.mesh); this.models.delete(die); }

  removeExtra(id, piece) { this.scene.remove(piece.mesh); this.art.release(piece.mesh); this.extras.delete(id); }

  clear() {
    for (const [die, piece] of this.models) this.remove(die, piece);
    for (const [id, piece] of this.extras) this.removeExtra(id, piece);
    this.marks([]);
    this.lightCells([]);
    this.pulsePlate(null);
    this.dirty = true;
  }

  pulsePlate(comboKey = null) {
    this.scoringPlate = comboKey ? comboKeys.indexOf(comboKey) : -1;
    this.dirty = true;
  }

  selectPower(index = -1) {
    if (this.selectedPower === index) return;
    this.selectedPower = index;
    if (this.lastMarks) this.marks(...this.lastMarks);
    this.dirty = true;
  }

  marks(matches, powers = [], activeSteps = [], stainedCell = this.stainedCell) {
    this.lastMarks = [matches, powers, activeSteps, stainedCell];
    for (const object of this.effects.children) {
      object.geometry?.dispose?.();
      if (object.material && object.material !== this.gold && object.material !== this.aqua) object.material.dispose?.();
    }
    this.effects.clear();
    this.labels.textContent = '';
    this.tags = [];
    this.stainedCell = stainedCell;

    this.litPowers = new Set();
    const powerTargets = new Map();
    const addPowerTarget = (idx, cells) => {
      this.litPowers.add(idx);
      if (!cells?.length) return;
      let set = powerTargets.get(idx);
      if (!set) powerTargets.set(idx, set = new Set());
      for (const cell of cells) if (cell >= 0 && cell < this.cells.length) set.add(cell);
    };
    for (const step of activeSteps) {
      if (!step?.name || step.combo) continue;
      for (let i = 0; i < this.powerEntries.length; i++) {
        if (this.powerEntries[i].name === step.name) addPowerTarget(i, step.cells);
      }
    }
    if (stainedCell >= 0 && stainedCell < this.cells.length) {
      const idx = this.powerEntries.findIndex(entry => entry.key === 'stainedGlass');
      if (idx >= 0) addPowerTarget(idx, [stainedCell]);
    }

    if (this.selectedPower >= 0 && powerTargets.has(this.selectedPower)) {
      const entry = this.powerEntries[this.selectedPower];
      const cells = powerTargets.get(this.selectedPower);
      if (entry && cells.size) {
        const start = new THREE.Vector3(entry.mesh.position.x, entry.baseY + 0.28, entry.mesh.position.z);
        const beamMat = new THREE.MeshBasicMaterial({ color: entry.accent, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false });
        const ringMat = new THREE.MeshBasicMaterial({ color: entry.accent, transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
        for (const cell of cells) {
          const dest = this.cell(cell);
          const end = new THREE.Vector3(dest.x, 0.56, dest.z);
          const mid = start.clone().lerp(end, 0.5);
          mid.y = Math.max(start.y, end.y) + 0.58;
          const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
          this.effects.add(mesh(new THREE.TubeGeometry(curve, 18, 0.024, 6, false), beamMat, 0, 0, 0, false));
          const ring = mesh(new THREE.TorusGeometry(0.55, 0.026, 8, 32), ringMat, dest.x, 0.372, dest.z, false);
          ring.rotation.x = Math.PI / 2;
          this.effects.add(ring);
        }
      }
    }
    for (const match of matches) {
      const first = this.cell(match.cells[0]);
      const last = this.cell(match.cells[match.cells.length - 1]);
      const length = first.distanceTo(last) + 1.29;
      const center = first.clone().lerp(last, .5);
      for (const side of [-1, 1]) {
        this.effects.add(mesh(new THREE.BoxGeometry(match.column ? .055 : length, .013, match.column ? length : .055),
          match.column ? this.aqua : this.gold, center.x + (match.column ? side * .629 : 0),
          match.column ? .365 : .374, center.z + (match.column ? 0 : side * .629), false));
      }
    }
    const plateTotals = new Map();
    for (const step of activeSteps) {
      if (!step?.combo) continue;
      const cur = plateTotals.get(step.combo) || { points: 0, add: 0 };
      cur.points += step.points || 0;
      cur.add += step.add || 0;
      plateTotals.set(step.combo, cur);
    }
    this.litPlates = new Set();
    const locale = language === 'en' ? 'en-US' : 'es-ES';
    for (const [comboKey, total] of plateTotals) {
      const idx = comboKeys.indexOf(comboKey);
      if (idx < 0) continue;
      this.litPlates.add(idx);
      const piece = this.plateMeshes[idx];
      if (!piece) continue;
      const parts = [];
      if (total.points) parts.push(`+${total.points}`);
      if (total.add) parts.push(`+${(total.add / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`);
      if (!parts.length) continue;
      const tag = document.createElement('span');
      tag.className = `match plate-badge${total.add && !total.points ? ' mult' : ''}`;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'plate-badge-name';
      nameSpan.textContent = t(comboCatalog[comboKey].name);
      const valSpan = document.createElement('span');
      valSpan.className = 'plate-badge-val';
      valSpan.textContent = parts.join(' · ');
      tag.append(nameSpan, valSpan);
      this.labels.append(tag);
      const anchor = piece.position.clone().add(new THREE.Vector3(0, -0.26, 0.14));
      this.tags.push({ tag, anchor, plate: true });
    }
    this.dirty = true;
  }

  positionTags() {
    const reserved = [];
    const hudObstacles = [];
    const canvasRect = this.canvas.getBoundingClientRect();
    for (const sel of ['.medallion-cluster', '#order:not([hidden])', '#boss:not([hidden])', '.cartouche']) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      hudObstacles.push({
        x: r.left - canvasRect.left - 4,
        y: r.top - canvasRect.top - 4,
        width: r.width + 8,
        height: r.height + 8,
      });
    }
    const shelfLimit = this.plateMeshes[0]
      ? (1 - this.plateMeshes[0].position.clone().add(new THREE.Vector3(0, -0.34, 0.25)).project(this.camera).y) / 2 * this.height
      : this.height;
    for (const { tag, anchor, column, plate } of this.tags) {
      const screen = anchor.clone().project(this.camera);
      const width = tag.offsetWidth;
      const height = tag.offsetHeight;
      const rawX = (screen.x + 1) / 2 * this.width - (plate || column ? width * .5 : width);
      const rawY = (1 - screen.y) / 2 * this.height - (plate ? height * .5 : column ? height + 3 : height / 2);
      const x = clamp(rawX, 4, this.width - width - 4);
      const maxY = plate ? Math.min(this.height - height - 4, Math.max(4, shelfLimit + 12)) : this.height - height - 4;
      const obstacles = plate ? [...reserved, ...hudObstacles] : reserved;
      let y = clamp(rawY, 4, maxY);
      const overlaps = (cy) => obstacles.some(other => x < other.x + other.width && x + width > other.x && cy < other.y + other.height && cy + height > other.y);
      if (overlaps(y)) {
        if (plate) {
          let down = y + 4;
          while (down <= maxY && overlaps(down)) down += height + 3;
          if (down <= maxY && !overlaps(down)) y = down;
          else {
            let up = y - height - 3;
            while (up >= 4 && overlaps(up)) up -= height + 3;
            if (up >= 4 && !overlaps(up)) y = up;
          }
        } else {
          let up = y - height - 3;
          while (up >= 4 && overlaps(up)) up -= height + 3;
          if (up >= 4 && !overlaps(up)) y = up;
          else while (overlaps(y) && y + height + 4 <= maxY) y += height + 4;
        }
      }
      reserved.push({ x, y, width, height });
      tag.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    }
    this.onLayout?.();
  }

  projectBoardCell(cell, offsetY = .85) {
    if (cell < 0 || cell >= this.cells.length || !this.width || !this.height) return null;
    const anchor = this.cell(cell);
    anchor.y += offsetY;
    const screen = anchor.project(this.camera);
    if (screen.z < -1 || screen.z > 1) return null;
    return {
      x: (screen.x + 1) / 2 * this.width,
      y: (1 - screen.y) / 2 * this.height,
    };
  }

  spawnShatter(piece, now) {
    const origin = piece.from.clone();
    const group = new THREE.Group();
    const palette = piece.stone
      ? [0xa39f94, 0x868278, 0xc2beb2, 0xf2ca63]
      : [0xe9e1cf, 0xd4a94f, 0x9aa3b2, 0xf6ebd2];
    const mats = palette.map(hex => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: hex === 0xf2ca63 ? 0.35 : 0.08 }));
    const shards = [];
    for (let i = 0; i < 12; i++) {
      const mat = mats[i % mats.length];
      const shard = new THREE.Mesh(this.shardGeom, mat);
      const sx = 0.65 + Math.random() * 0.85, sy = 0.55 + Math.random() * 0.75, sz = 0.65 + Math.random() * 0.85;
      shard.scale.set(sx, sy, sz);
      const ang = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 1.3 + Math.random() * 1.9;
      shard.position.set(
        origin.x + Math.cos(ang) * 0.14,
        origin.y + (Math.random() - 0.3) * 0.16,
        origin.z + Math.sin(ang) * 0.14
      );
      shard.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      shard.castShadow = true;
      group.add(shard);
      shards.push({
        mesh: shard,
        sx, sy, sz,
        vx: Math.cos(ang) * spd,
        vy: 2.4 + Math.random() * 2.2,
        vz: Math.sin(ang) * spd,
        wx: (Math.random() - 0.5) * 16,
        wy: (Math.random() - 0.5) * 16,
        wz: (Math.random() - 0.5) * 16,
      });
    }
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf7d070, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.shardRingGeom, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin.x, 0.37, origin.z);
    group.add(ring);
    this.shatterGroup.add(group);
    this.shatters.push({ group, shards, mats, ring, ringMat, start: now, last: now, duration: 580 });
    this.dirty = true;
  }

  frame(now) {
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return;
    if (this.lowPower && !this.dirty && now - this.lastRender < 32) return;
    let moving = false;
    for (const [die, piece] of this.models) {
      if (piece.dragged) continue;
      const t = piece.duration ? clamp((now - piece.start) / piece.duration, 0, 1) : 1;
      if (piece.removing && t >= 1) { this.remove(die, piece); this.dirty = true; continue; }
      const old = piece.mesh.position;
      const at = piece.to.clone();
      if (piece.removing) {
        at.copy(piece.from);
        const jolt = (Math.random() - 0.5) * 0.05;
        at.x += jolt;
        at.z -= jolt;
        piece.mesh.scale.set(piece.size * (1 + t * 0.12), piece.size * (1 - t * 0.38), piece.size * (1 + t * 0.12));
        piece.mesh.quaternion.copy(piece.rotation);
      } else if (piece.rolling && t < 1) {
        const bounce = t < .58 ? Math.sin(t / .58 * Math.PI) * .95
          : t < .82 ? Math.sin((t - .58) / .24 * Math.PI) * .32
          : Math.sin((t - .82) / .18 * Math.PI) * .09;
        at.x += (1 - t) * ((die.slot ?? 1.5) - 1.5) * .24;
        at.y += bounce + Math.pow(1 - t, 2) * .45;
        at.z += (1 - t) * .58;
        const spin = Math.pow(1 - t, 1.6) * (piece.spinAmount ?? 12.5);
        piece.mesh.quaternion.setFromAxisAngle(piece.spinAxis ?? rollAxis, spin).multiply(piece.rotation);
      } else if (t < 1) {
        at.lerpVectors(piece.from, piece.to, 1 - Math.pow(1 - t, 3));
        at.y += Math.sin(t * Math.PI) * .28;
      } else {
        piece.mesh.quaternion.copy(piece.rotation);
        let armedStone = false;
        if (this.armed >= 0 && piece.id === this.armed && piece.stone) {
          armedStone = true;
          at.y += .22 + Math.sin(now * 0.011) * 0.025;
          at.x += Math.sin(now * 0.043) * 0.014;
          at.z += Math.cos(now * 0.037) * 0.014;
          piece.mesh.rotateZ(Math.sin(now * 0.029) * 0.045);
          piece.mesh.rotateX(Math.cos(now * 0.025) * 0.035);
          moving = true;
        } else if (piece.id === this.selected && this.focused >= 0 && this.focused < this.cells.length) {
          const hoverAt = this.destination(this.focused);
          hoverAt.y += .30 + Math.sin(now * 0.007) * 0.035;
          at.copy(old).lerp(hoverAt, 0.38);
          moving = true;
        } else if (piece.id === this.selected) {
          at.y += .16;
        }
        piece.mesh.scale.setScalar(piece.size * (armedStone || this.lit.has(piece.id) ? 1.095 : 1));
      }
      if (t < 1 || !at.equals(old)) moving = true;
      old.copy(at);
    }
    if (this.focusRing.visible) {
      if (this.lowPower) {
        this.focusRing.scale.setScalar(1);
      } else {
        const armedRing = this.armed >= 0 && this.armed === this.focused;
        this.focusRing.scale.setScalar(1 + Math.sin(now * (armedRing ? 0.012 : 0.008)) * (armedRing ? 0.055 : 0.03));
        moving = true;
      }
    }
    for (const [id, piece] of this.extras) {
      if (piece.source) {
        const base = piece.source.mesh;
        piece.mesh.position.copy(base.position);
        piece.mesh.position.x += twinGap;
        piece.mesh.quaternion.copy(base.quaternion);
        piece.mesh.scale.copy(base.scale);
      } else piece.mesh.scale.setScalar(this.lit.has(id) ? .84 : .77);
    }
    const animateEntry = (entry, active, scoring, targetScale, targetY, targetEmissive, targetHalo, haloOffset = 0) => {
      const { mesh: piece, halo, topMat, haloMat } = entry;
      if (Math.abs(piece.scale.x - targetScale) > 0.004 || Math.abs(piece.position.y - targetY) > 0.002) {
        piece.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.22);
        piece.position.y += (targetY - piece.position.y) * 0.22;
        halo.position.y = piece.position.y + haloOffset;
        halo.scale.copy(piece.scale);
        moving = true;
      }
      if (Math.abs(topMat.emissiveIntensity - targetEmissive) > 0.01 || Math.abs(haloMat.opacity - targetHalo) > 0.01) {
        topMat.emissiveIntensity += (targetEmissive - topMat.emissiveIntensity) * 0.24;
        haloMat.opacity += (targetHalo - haloMat.opacity) * 0.24;
        halo.visible = haloMat.opacity > 0.01;
        moving = true;
      }
      if (!this.lowPower && (active || scoring)) moving = true;
    };
    for (let i = 0; i < this.plateEntries.length; i++) {
      const active = this.litPlates.has(i);
      const scoring = this.scoringPlate === i;
      const shimmer = !this.lowPower && (active || scoring) ? 0.5 + 0.5 * Math.sin(now * 0.008 + i * 0.7) : 0;
      animateEntry(
        this.plateEntries[i], active, scoring,
        scoring ? 1.30 : active ? 1.18 : 1.0,
        this.plateEntries[i].baseY + (scoring ? 0.14 : active ? 0.07 : 0),
        scoring ? 1.15 : active ? (0.45 + shimmer * 0.25) : 0,
        scoring ? 0.92 : active ? (0.48 + shimmer * 0.24) : 0
      );
    }
    for (let i = 0; i < this.powerEntries.length; i++) {
      const entry = this.powerEntries[i];
      const active = this.litPowers.has(i);
      const selected = this.selectedPower === i;
      const shimmer = !this.lowPower && active ? 0.5 + 0.5 * Math.sin(now * 0.007 + i * 0.9) : 0;
      const waveY = active ? (this.lowPower ? 0.22 : 0.24 + Math.sin(now * 0.0045 + i * 0.85) * 0.055) : 0;
      const targetRotZ = !this.lowPower && active ? Math.sin(now * 0.0038 + i * 1.1) * 0.065 : 0;
      const targetRotX = !this.lowPower && active ? Math.cos(now * 0.0032 + i * 0.9) * 0.045 : 0;
      entry.mesh.rotation.z += (targetRotZ - entry.mesh.rotation.z) * 0.2;
      entry.mesh.rotation.x += (targetRotX - entry.mesh.rotation.x) * 0.2;
      if (Math.abs(entry.mesh.rotation.z) > 0.001 || Math.abs(entry.mesh.rotation.x) > 0.001) moving = true;
      animateEntry(
        entry, active, selected,
        selected ? 1.20 : active ? 1.15 : 1.0,
        entry.baseY + waveY + (selected ? 0.06 : 0),
        selected ? 0.72 : active ? (0.45 + shimmer * 0.25) : 0,
        selected ? 0.88 : active ? (0.58 + shimmer * 0.26) : 0,
        -0.03
      );
    }
    if (this.shatters.length) {
      for (let idx = this.shatters.length - 1; idx >= 0; idx--) {
        const burst = this.shatters[idx];
        const u = clamp((now - burst.start) / burst.duration, 0, 1);
        const dt = Math.min(0.05, Math.max(0.001, (now - burst.last) / 1000));
        burst.last = now;
        if (u >= 1) {
          this.shatterGroup.remove(burst.group);
          burst.mats.forEach(m => m.dispose());
          burst.ringMat.dispose();
          this.shatters.splice(idx, 1);
          this.dirty = true;
          continue;
        }
        const ringT = Math.min(1, u / 0.45);
        burst.ring.scale.setScalar(0.85 + ringT * 1.45);
        burst.ringMat.opacity = 0.9 * (1 - ringT);
        burst.ring.visible = ringT < 1;
        const fade = u > 0.65 ? Math.max(0, (1 - u) / 0.35) : 1;
        for (const s of burst.shards) {
          s.vy -= 16 * dt;
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.mesh.position.z += s.vz * dt;
          if (s.mesh.position.y < 0.40 && s.vy < 0) {
            s.mesh.position.y = 0.40;
            s.vy = Math.abs(s.vy) * 0.42;
            s.vx *= 0.72;
            s.vz *= 0.72;
          }
          s.mesh.rotation.x += s.wx * dt;
          s.mesh.rotation.y += s.wy * dt;
          s.mesh.rotation.z += s.wz * dt;
          s.mesh.scale.set(s.sx * fade, s.sy * fade, s.sz * fade);
        }
        moving = true;
      }
    }
    if (this.expandAnim) {
      const a = this.expandAnim;
      const u = clamp((now - a.start) / a.duration, 0, 1);
      if (u >= 1) {
        a.group.scale.set(1, 1, 1);
        for (const { tile } of a.newCells) {
          tile.position.y = .261;
          tile.scale.setScalar(1);
        }
        this.expandAnim = null;
        this.dirty = true;
      } else {
        const frameT = clamp(u / 0.65, 0, 1);
        const ease = frameT === 0 ? 0 : 1 - Math.pow(1 - frameT, 3) + Math.sin(frameT * Math.PI) * 0.04;
        a.group.scale.set(a.fromX + (1 - a.fromX) * ease, 1, a.fromZ + (1 - a.fromZ) * ease);
        for (const { tile, order } of a.newCells) {
          const delay = 0.12 + Math.min(0.42, order * 0.075);
          const local = clamp((u - delay) / Math.max(0.25, 0.78 - delay * 0.35), 0, 1);
          const pop = local === 0 ? 0.001 : 1 - Math.pow(1 - local, 3) + Math.sin(local * Math.PI) * 0.16;
          tile.scale.setScalar(pop);
          tile.position.y = .04 + (.261 - .04) * Math.min(1, pop);
        }
        moving = true;
      }
    }
    if (moving || this.dirty) {
      this.renderer.render(this.scene, this.camera);
      this.positionTags();
      this.lastRender = now;
      this.dirty = false;
    }
  }
}
