// The potter's courtyard around the game table: lime-washed walls over a tiled skirting, and the ceramics of the workshop.
// The pieces are modelled in Blender (scripts/ceramica-blender.py → modelos/ceramica.glb) and glazed here.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { colorDie } from './catalogo.js?v=cuerda-1';
import { INK, clays, glaze, outlined, canvasMap, brushed, cell, petalPath, discPath, flowerTile, latticeTile } from './esmalte.js?v=cuerda-1';

const FLOOR = -.89;

// A Manises plate seen from above: cobalt petals around a honey heart.
function platePattern(g, size) {
  const c = size / 2, line = size * .012;
  g.fillStyle = clays.lime;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) cell(g, petalPath(c + Math.cos(i * Math.PI / 8) * size * .47, c + Math.sin(i * Math.PI / 8) * size * .47, size * .13, size * .07, i * Math.PI / 8 + Math.PI), i % 2 ? clays.cobalt : clays.green, line);
  for (let i = 0; i < 8; i++) cell(g, petalPath(c, c, size * .27, size * .09, i * Math.PI / 4), i % 2 ? clays.terracotta : clays.cobalt, line);
  cell(g, discPath(c, c, size * .07), clays.honey, line);
}

const recipes = {
  Barro: () => glaze({ color: clays.clay }), 'Barro oscuro': () => glaze({ color: clays.clayDark }, { shiny: false }),
  Cobalto: () => glaze({ color: clays.cobalt }), Crema: () => glaze({ color: clays.lime }), Miel: () => glaze({ color: clays.honey }),
  Verde: () => glaze({ color: clays.green }), Naranja: () => glaze({ color: 0xf2811d }), Rojo: () => glaze({ color: 0xd8342f }),
  Laton: () => glaze({ color: clays.brass }), Madera: () => glaze({ color: 0x9a5a2e }, { shiny: false }), Tinta: () => new THREE.MeshBasicMaterial({ color: INK }),
  Hollin: () => new THREE.MeshBasicMaterial({ color: 0x2a0f16 }), Fuego: () => new THREE.MeshBasicMaterial({ color: 0xff8a2b }), Luz: () => new THREE.MeshBasicMaterial({ color: 0xffd873 }),
  Plato: () => glaze({ map: flipped(canvasMap(512, 512, platePattern)) }), Azulejo: () => glaze({ map: flipped(canvasMap(256, 256, flowerTile)) }),
};
// glTF images start at the top left corner.
function flipped(map) { map.flipY = false; return map; }
const glazes = new Map();

// Gives a Blender piece its glazes, by material name, and its ink outline.
export function dress(piece) {
  const meshes = [];
  piece.traverse(object => { if (object.isMesh) meshes.push(object); });
  for (const mesh of meshes) {
    const { name } = mesh.material;
    if (!glazes.has(name)) glazes.set(name, (recipes[name] ?? recipes.Barro)());
    mesh.material = glazes.get(name);
    if (name !== 'Fuego' && name !== 'Hollin') outlined(mesh, .035);
  }
  return piece;
}

const radial = (inner, outer) => canvasMap(64, 64, (g, w) => {
  const gradient = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gradient.addColorStop(0, inner); gradient.addColorStop(1, outer);
  g.fillStyle = gradient; g.fillRect(0, 0, w, w);
});

function plane(width, height, material, x, y, z, turn = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  return mesh;
}

// Walls are one-sided, so when the camera swings past one it simply sees through it, like a dollhouse.
const YARD = { back: -10, side: 15, front: 22, top: 18 };
function yard() {
  const group = new THREE.Group();
  const { back, side, front, top } = YARD;
  const height = top - FLOOR, depth = front - back, skirting = 2.6;
  const lime = glaze({ map: canvasMap(256, 256, (g, w) => { g.fillStyle = clays.lime; g.fillRect(0, 0, w, w); brushed(g, w, w, 11, .08); }, [5, 3]) }, { shiny: false });
  const tiles = width => glaze({ map: canvasMap(256, 256, latticeTile, [Math.round(width / 1.3), 2]), polygonOffset: true, polygonOffsetFactor: -1 });
  const border = glaze({ color: clays.cobalt, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [width, x, z, turn] of [[side * 2, 0, back, 0], [depth, -side, (back + front) / 2, Math.PI / 2], [depth, side, (back + front) / 2, -Math.PI / 2]]) {
    group.add(plane(width, height, lime, x, FLOOR + height / 2, z, turn),
      plane(width, skirting, tiles(width), x, FLOOR + skirting / 2, z, turn),
      plane(width, .2, border, x, FLOOR + skirting + .1, z, turn));
  }
  return group;
}

// Piece, position on the floor, size and turn.
const layout = [
  ['Horno', 11.6, -5.4, 1.25, -.62], ['Farol', 6.9, -4.1, 1.15, .3], ['Naranjas', 7.1, 1.1, 1, .4], ['Pinceles', 6.7, -1.5, 1, 0],
  ['Geranio', 7.6, 4.2, 1.05, 0], ['Azulejos', 9.7, 1.9, 1, .35], ['Tinaja', -8.7, -5.6, 1.15, 0], ['Botijo', -7.2, 1.7, 1, .5],
  ['Platos', -7.3, -1.6, 1.05, 0], ['Geranio', -8.0, 4.8, 1, 1.4], ['Tinaja', 3.6, -8.2, .8, 1], ['Farol', -5.2, -7.6, 1.1, 0],
];

export async function furnish(table) {
  const scene = table.decor;
  scene.add(yard());
  table.camera.far = 120;
  table.camera.updateProjectionMatrix();

  const gltf = await new GLTFLoader().loadAsync('modelos/ceramica.glb?v=cuerda-1');
  const pieces = new Map(gltf.scene.children.map(piece => [piece.name, dress(piece)]));
  const shade = new THREE.MeshBasicMaterial({ map: radial('rgba(27,20,38,.6)', 'rgba(27,20,38,0)'), transparent: true, depthWrite: false });
  const glow = radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const pool = (map, color, opacity, x, z, reach) => {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(reach, reach), new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    light.rotation.x = -Math.PI / 2;
    light.position.set(x, FLOOR + .012, z);
    scene.add(light);
  };
  for (const [name, x, z, scale, turn] of layout) {
    const piece = pieces.get(name)?.clone(true);
    if (!piece) continue;
    piece.position.set(x, FLOOR, z);
    piece.rotation.y = turn;
    piece.scale.setScalar(scale);
    scene.add(piece);
    // Painted contact shadow, cheap on phones.
    box.setFromObject(piece).getSize(size);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.3 + .3, size.z * 1.3 + .3), shade);
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(x + .12, FLOOR + .008, z + .1);
    scene.add(contact);
    if (name === 'Farol') pool(glow, 0xffb347, .5, x, z, 7);
    if (name === 'Horno') pool(glow, 0xff7a2a, .55, x - 2.4, z + 3.2, 8);
  }
  for (const [color, x, z, turn] of [[1, 8.6, 6.4, .5], [3, -6.6, 6.6, -.3], [0, -7.7, 7.2, .7]]) {
    const die = table.art.create(colorDie(color));
    die.position.set(x, FLOOR + .43, z);
    die.rotation.set(0, turn, 0);
    scene.add(die);
  }
  table.applyMaterialQuality();
  table.dirty = true;
}
