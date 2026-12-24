// Checks the geometry and framing helpers behind the «cuerda seca» look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import { inkShell, framing, outlined, coverage, fitCamera } from '../esmalte.js';

test('el contorno no se abre en las aristas: los vértices que comparten posición comparten normal', () => {
  const shell = inkShell(new THREE.BoxGeometry(1, 1, 1));
  const { position, normal } = shell.attributes;
  const seen = new Map();
  for (let i = 0; i < position.count; i++) {
    const at = [position.getX(i), position.getY(i), position.getZ(i)].join();
    const dir = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(value => value.toFixed(4)).join();
    assert.equal(seen.get(at) ?? dir, dir);
    seen.set(at, dir);
  }
  assert.equal(seen.size, 8);
});

test('el contorno reutiliza la geometría ya calculada', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  assert.equal(inkShell(geometry), inkShell(geometry));
});

test('una pieza contorneada sigue siendo una sola pieza para el ratón', () => {
  const piece = outlined(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  piece.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1));
  assert.deepEqual([...new Set(ray.intersectObject(piece, true).map(hit => hit.object))], [piece]);
});

test('el encuadre centra la mesa en el hueco que deja libre la interfaz', () => {
  const free = framing(1200, 800, { left: 300, top: 0, right: 0, bottom: 100 });
  assert.equal(free.aspect, 900 / 700);
  assert.equal(free.offsetX, -150);
  assert.equal(free.offsetY, 50);
  assert.equal(free.zoomOut, 800 / 700);
});

test('sin interfaz encima, el encuadre ocupa todo el lienzo', () => {
  assert.deepEqual(framing(1000, 500), { aspect: 2, offsetX: 0, offsetY: 0, zoomOut: 1 });
});

test('el encuadre conserva un hueco mínimo aunque la interfaz lo tape casi todo', () => {
  const free = framing(400, 300, { top: 200, bottom: 200 });
  assert.ok(free.zoomOut <= 2.5 && free.aspect > 0);
});

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const canvas = rect(0, 0, 1200, 800);

test('un panel lateral reserva sitio a la izquierda, no arriba', () => {
  assert.deepEqual(coverage(canvas, { heads: [rect(14, 14, 240, 700)], foot: rect(400, 700, 400, 86) }), { left: 254, right: 0, top: 0, bottom: 100 });
});

test('en el móvil los marcadores reservan sitio arriba', () => {
  const phone = rect(0, 0, 390, 844);
  assert.deepEqual(coverage(phone, { heads: [rect(8, 8, 374, 40), rect(8, 54, 374, 120)], foot: rect(8, 740, 374, 94) }), { left: 0, right: 0, top: 174, bottom: 104 });
});

test('los elementos ocultos no reservan sitio', () => {
  assert.deepEqual(coverage(canvas, { heads: [rect(0, 0, 0, 0)], foot: rect(0, 0, 0, 0) }), { left: 0, right: 0, top: 0, bottom: 0 });
});

const corners = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => new THREE.Vector3(a, 0, b));
const project = (points, view) => {
  const camera = new THREE.PerspectiveCamera(view.fov, view.aspect, .1, 200);
  camera.position.copy(view.position);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  return points.map(point => point.clone().project(camera));
};

for (const [name, aspect] of [['móvil vertical', .8], ['tableta', 1], ['escritorio', 1.7]]) {
  test(`el tablero cabe entero y toca los bordes del hueco libre (${name})`, () => {
    const points = corners(3, 4.5), fov = 36;
    const seen = project(points, { fov, aspect, ...fitCamera(points, { yaw: 0, pitch: 1.1, fov, aspect }) });
    const reach = Math.max(...seen.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
    assert.ok(reach <= 1.0001, `se sale: ${reach}`);
    assert.ok(reach > .999, `deja hueco: ${reach}`);
  });
}
