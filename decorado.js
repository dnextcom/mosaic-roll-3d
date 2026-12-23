// The potter's workshop around the game table: lime-washed walls with a Manises tile skirting, a window,
// shelves of finished pieces, the wood-fired kiln and the potter's things on the bench.
// The props are modelled in Blender (scripts/taller-blender.py → modelos/taller.glb); walls and textures are painted here.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { colorDie } from './catalogo.js?v=esmaltes-77';

const BENCH = -.89;
let grain = 11;
const noise = () => (grain = grain * 16807 % 2147483647) / 2147483647;

function painted(width, height, draw, repeat = null) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); }
  return map;
}

// Warm lime plaster with soft trowel marks.
const plaster = repeat => painted(256, 256, (g, w, h) => {
  g.fillStyle = '#EDE5D6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${noise() < .5 ? '120,100,80' : '255,255,255'},${noise() * .05})`;
    g.beginPath(); g.ellipse(noise() * w, noise() * h, 10 + noise() * 40, 6 + noise() * 20, noise() * 3, 0, Math.PI * 2); g.fill();
  }
}, repeat);

// One Manises tile: cobalt corners and flower, a saffron centre. Repeated along the skirting.
const tiles = repeat => painted(128, 128, (g, w) => {
  g.fillStyle = '#F2ECDF'; g.fillRect(0, 0, w, w);
  g.fillStyle = '#24418F';
  for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w]]) { g.beginPath(); g.arc(x, y, w * .22, 0, Math.PI * 2); g.fill(); }
  for (const [x, y, rx, ry] of [[.5, .28, .07, .15], [.5, .72, .07, .15], [.28, .5, .15, .07], [.72, .5, .15, .07]]) {
    g.beginPath(); g.ellipse(x * w, y * w, rx * w, ry * w, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#D99A22'; g.beginPath(); g.arc(w / 2, w / 2, w * .07, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(60,50,40,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, w);
}, repeat);

const bricks = repeat => painted(256, 128, (g, w, h) => {
  g.fillStyle = '#6E3A26'; g.fillRect(0, 0, w, h);
  const rows = 4, cols = 4;
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
    const x = c * w / cols + (r % 2) * w / cols / 2, y = r * h / rows;
    const tone = 150 + noise() * 40;
    g.fillStyle = `rgb(${tone},${tone * .5},${tone * .33})`;
    g.fillRect(x + 3, y + 3, w / cols - 6, h / rows - 6);
  }
}, repeat);

const grainWood = (base, line, repeat) => painted(256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = line;
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = .1 + noise() * .25; g.lineWidth = .6 + noise() * 1.6;
    const y = noise() * h;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (noise() - .5) * 12, w * .7, y + (noise() - .5) * 12, w, y); g.stroke();
  }
  g.globalAlpha = 1;
}, repeat);

// A Manises plate seen from above (plates get top-down UVs in Blender): cobalt rim, petals and a saffron heart.
const plate = () => painted(512, 512, (g, w) => {
  const c = w / 2;
  g.fillStyle = '#F2ECDF'; g.fillRect(0, 0, w, w);
  const ring = (r, width, color) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); };
  ring(w * .47, w * .05, '#24418F');
  ring(w * .4, w * .012, '#24418F');
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    g.fillStyle = i % 2 ? '#24418F' : '#3F7A5C';
    g.beginPath(); g.ellipse(c + Math.cos(a) * w * .335, c + Math.sin(a) * w * .335, w * .045, w * .02, a, 0, Math.PI * 2); g.fill();
  }
  ring(w * .27, w * .01, '#24418F');
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.fillStyle = '#24418F';
    g.beginPath(); g.ellipse(c + Math.cos(a) * w * .14, c + Math.sin(a) * w * .14, w * .09, w * .035, a, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#D99A22'; g.beginPath(); g.arc(c, c, w * .055, 0, Math.PI * 2); g.fill();
});

// Squared score paper with a few tallies pencilled in.
const paper = () => painted(256, 256, (g, w) => {
  g.fillStyle = '#F4EFE4'; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(36,65,143,.25)'; g.lineWidth = 1;
  for (let i = 12; i < w; i += 12) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke(); }
  g.strokeStyle = 'rgba(169,71,42,.6)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(40, w); g.stroke();
  g.strokeStyle = '#3A3A44'; g.lineWidth = 2;
  for (let row = 0; row < 6; row++) for (let mark = 0; mark < 2 + row % 4; mark++) {
    const x = 60 + mark * 10, y = 30 + row * 30;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 16); g.stroke();
  }
});

// Soft round shadow under a prop, so it sits on the bench without casting real shadows (cheap on phones).
const radial = (inner, outer) => painted(64, 64, (g, w) => {
  const gradient = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gradient.addColorStop(0, inner); gradient.addColorStop(1, outer);
  g.fillStyle = gradient; g.fillRect(0, 0, w, w);
});
const blob = radial('rgba(30,20,10,.55)', 'rgba(30,20,10,0)');
const glow = radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)');

function plane(width, height, material, x, y, z, turn = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  return mesh;
}

// The bench sits in a nook: back wall behind the board and a wall on each side. Walls are one-sided, so when the
// camera swings past a side wall it simply sees through it, like a dollhouse.
const NOOK = { back: -10, side: 15, front: 22, top: 18 };

function room() {
  const group = new THREE.Group();
  group.name = 'Habitacion';
  const { back, side, front, top } = NOOK;
  const height = top - BENCH, depth = front - back;
  const wall = repeat => new THREE.MeshStandardMaterial({ map: plaster(repeat), roughness: .95 });
  const skirt = repeat => new THREE.MeshStandardMaterial({ map: tiles([repeat, 2]), roughness: .35, polygonOffset: true, polygonOffsetFactor: -1 });
  const cobalt = new THREE.MeshStandardMaterial({ color: 0x24418f, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 });
  const skirtHeight = 2.4;
  group.add(plane(side * 2, height, wall([5, 3]), 0, BENCH + height / 2, back));
  group.add(plane(side * 2, skirtHeight, skirt(side * 2 / skirtHeight * 2), 0, BENCH + skirtHeight / 2, back));
  group.add(plane(side * 2, .14, cobalt, 0, BENCH + skirtHeight + .07, back));
  for (const sign of [-1, 1]) {
    const x = sign * side, turn = -sign * Math.PI / 2, z = (back + front) / 2;
    group.add(plane(depth, height, wall([5, 3]), x, BENCH + height / 2, z, turn));
    group.add(plane(depth, skirtHeight, skirt(depth / skirtHeight * 2), x, BENCH + skirtHeight / 2, z, turn));
    group.add(plane(depth, .14, cobalt, x, BENCH + skirtHeight + .07, z, turn));
  }
  // A window of warm daylight in the left wall, painted on one plane so it hides with the wall when the camera passes it.
  const wx = -side, wz = 2, wy = BENCH + 7.6;
  const windowMap = painted(256, 256, (g, w) => {
    const bar = w * .05;
    g.fillStyle = '#FFF3DA'; g.fillRect(0, 0, w, w);
    const sky = g.createLinearGradient(0, 0, 0, w);
    sky.addColorStop(0, 'rgba(190,215,235,.55)'); sky.addColorStop(1, 'rgba(255,243,218,0)');
    g.fillStyle = sky; g.fillRect(0, 0, w, w);
    g.fillStyle = '#5A3A24';
    g.fillRect(0, 0, w, bar); g.fillRect(0, w - bar * 1.4, w, bar * 1.4); g.fillRect(0, 0, bar, w); g.fillRect(w - bar, 0, bar, w);
    g.fillRect((w - bar * .6) / 2, 0, bar * .6, w); g.fillRect(0, (w - bar * .6) / 2, w, bar * .6);
  });
  const pane = new THREE.MeshStandardMaterial({ map: windowMap, emissive: 0xffffff, emissiveMap: windowMap, emissiveIntensity: .75, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 });
  group.add(plane(6.6, 6.2, pane, wx, wy, wz, Math.PI / 2));
  // Daylight from the window spills on the bench beside it.
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(9, 8), new THREE.MeshBasicMaterial({ map: glow, color: 0xfff1d0, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(wx + 4.5, BENCH + .004, wz);
  group.add(spill);
  return group;
}

// Glazes become glossy, and brick, wood and plates get painted textures; names come from the Blender script.
function upgrade(material) {
  const name = material.name || '';
  if (name.startsWith('Esmalte')) return Object.assign(new THREE.MeshPhysicalMaterial({ name, color: material.color, roughness: .2, clearcoat: 1, clearcoatRoughness: .08 }), { userData: { baseClearcoat: 1 } });
  if (name === 'Ladrillo') return new THREE.MeshStandardMaterial({ name, map: bricks([8, 3]), roughness: .9 });
  if (name === 'Madera') return new THREE.MeshStandardMaterial({ name, map: grainWood('#8A6440', '#5A3A24', [2, 2]), roughness: .6 });
  if (name === 'Madera oscura') return new THREE.MeshStandardMaterial({ name, map: grainWood('#5A3A24', '#2C1B10', [3, 1]), roughness: .55 });
  if (name === 'Plato') return Object.assign(new THREE.MeshPhysicalMaterial({ name, map: plate(), roughness: .2, clearcoat: 1, clearcoatRoughness: .08 }), { userData: { baseClearcoat: 1 } });
  if (name === 'Azulejo') return Object.assign(new THREE.MeshPhysicalMaterial({ name, map: tiles([1, 1]), roughness: .25, clearcoat: .8 }), { userData: { baseClearcoat: .8 } });
  if (name === 'Papel') return new THREE.MeshStandardMaterial({ name, map: paper(), roughness: .9 });
  if (name === 'Oro') return new THREE.MeshStandardMaterial({ name, color: 0xd4ad3a, metalness: 1, roughness: .28 });
  if (name === 'Fuego') return new THREE.MeshBasicMaterial({ name, color: 0xff8a3d, toneMapped: false });
  return material;
}

export async function furnish(table) {
  const scene = table.decor || table.scene;
  scene.add(room());
  table.camera.far = 120;
  table.camera.updateProjectionMatrix();

  const gltf = await new GLTFLoader().loadAsync('modelos/taller.glb?v=esmaltes-77');
  const upgraded = new Map();
  gltf.scene.traverse(object => {
    if (!object.isMesh) return;
    const swap = material => {
      if (!upgraded.has(material)) upgraded.set(material, upgrade(material));
      return upgraded.get(material);
    };
    object.material = Array.isArray(object.material) ? object.material.map(swap) : swap(object.material);
    object.castShadow = false;
    object.receiveShadow = false;
  });
  scene.add(gltf.scene);

  // Contact shadows under the props that stand on the bench.
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });
  const box = new THREE.Box3(), size = new THREE.Vector3(), centre = new THREE.Vector3();
  for (const prop of gltf.scene.children) {
    if (prop.name.startsWith('Estant')) continue;
    box.setFromObject(prop).getSize(size);
    box.getCenter(centre);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.35 + .3, size.z * 1.35 + .3), shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(centre.x, BENCH + .006, centre.z);
    scene.add(shadow);
  }

  // A warm light from the kiln mouth, and two dice spilled from the bag.
  const kiln = gltf.scene.getObjectByName('Horno');
  if (kiln) {
    // The kiln's mouth faces its local +z; its embers light the bench in front of it.
    const fire = new THREE.PointLight(0xff8a3d, 30, 12, 1.6);
    fire.position.copy(kiln.localToWorld(new THREE.Vector3(0, 1.4, 3.6)));
    fire.userData.decorLight = true;
    fire.visible = !table.lowPower;
    scene.add(fire);
    const embers = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glow, color: 0xff7a2a, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
    embers.rotation.x = -Math.PI / 2;
    embers.position.copy(kiln.localToWorld(new THREE.Vector3(0, 0, 4.2)));
    embers.position.y = BENCH + .008;
    scene.add(embers);
  }
  for (const [glaze, x, z, turn] of [[1, -7.6, 5.4, .5], [3, -8.4, 6.9, -.3]]) {
    const die = table.art.create(colorDie(glaze));
    die.position.set(x, BENCH + .43, z);
    die.rotation.set(0, turn, 0);
    die.castShadow = false;
    scene.add(die);
  }
  table.applyMaterialQuality?.();
  table.dirty = true;
}
