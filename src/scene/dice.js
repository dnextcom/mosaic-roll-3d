import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SPECIALS } from '../core/catalog.js';
import { hasModel, model } from './assets.js';
import { Skin, figure } from './glaze.js';
import { tween } from './tween.js';

const UP = new THREE.Vector3(0, 1, 0);
// Atlas order: +X, -X, +Y, -Y, +Z, -Z
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => new THREE.Vector3(...n));
// Lowest and highest faces sit on opposite sides, as on a real die
const SIDE_OF_FACE = [0, 2, 4, 5, 3, 1];
// Turns a figure lying face up, read from +Z, onto each side of the die
const FIGURE_TURN = NORMALS.map((normal) => {
  // Chosen so that the figure on the front is upright too, except next to the two X sides
  const up = normal.y ? new THREE.Vector3(0, 0, -normal.y) : new THREE.Vector3(0, normal.z < 0 ? -1 : 1, 0);
  const back = up.clone().negate();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(normal.clone().cross(back), normal, back));
});
const FIRED = new THREE.Color('#8d8880');

let dieGeometry;
function bodyGeometry() {
  if (!dieGeometry) model('die').traverse((o) => { if (o.isMesh) dieGeometry = o.geometry; });
  return dieGeometry;
}

// source: a die as the rules know it, from the bag, the hand, the board or the tray of unique dice
export class Die extends THREE.Group {
  constructor(source) {
    super();
    this.uid = source.uid;
    this.special = source.special ?? null;
    this.face = source.face ?? 5;
    this.materials = [];
    if (this.special) this.buildSpecial();
    else {
      this.skin = new Skin();
      const material = new THREE.MeshStandardMaterial({ map: this.skin.map, normalMap: this.skin.normalMap, emissiveIntensity: 0 });
      material.userData.rest = material.color.clone();
      const mesh = new THREE.Mesh(bodyGeometry(), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.materials.push(material);
      this.add(mesh);
    }
    this.wear(source);
  }

  buildSpecial() {
    const name = `special_${this.special}`;
    const body = hasModel(name) ? model(name) : new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 4, 0.12), new THREE.MeshStandardMaterial({ color: '#7a6a4c', metalness: 0.5, roughness: 0.35 }));
    this.light = true;
    body.traverse((o) => {
      if (o.userData.figure) this.light = o.userData.figure === 'light';
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.material = o.material.clone();
      o.material.userData.glow = { color: o.material.emissive.clone(), intensity: o.material.emissiveIntensity };
      o.material.userData.rest = o.material.color.clone();
      this.materials.push(o.material);
    });
    this.add(body);
    this.plates = SIDE_OF_FACE.map((side) => {
      const material = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54).rotateX(-Math.PI / 2), material);
      plate.position.copy(NORMALS[side]).multiplyScalar(0.512);
      plate.quaternion.copy(FIGURE_TURN[side]);
      this.add(plate);
      return plate;
    });
  }

  // view: how the die counts right now on the board, when a unique die or its cell has changed it.
  // keeps: fired dice still count with their colour
  wear(source, { view = null, grey = false, keeps = false } = {}) {
    if (source.face !== undefined) this.face = source.face;
    const faces = [...(source.faces ?? SPECIALS[this.special].faces)];
    if (source.value !== undefined || view) faces[this.face] = view?.value ?? source.value;
    const colors = view?.colors ?? source.colors;
    const extra = view?.extra ?? source.extra;
    const wild = (source.wild ?? []).filter((f) => !(f === this.face && (view?.changed ?? source.changed)));
    const key = [faces, colors, extra, wild, Object.keys(source.baked ?? {}), grey, keeps].join('|');
    if (key === this.worn) return;
    this.worn = key;
    this.grey = grey;
    if (this.special) {
      this.plates.forEach((plate, face) => {
        plate.material.map = figure(this.special, faces[face], face === this.face ? extra : undefined, this.light);
        plate.material.needsUpdate = true;
      });
      this.fade(grey);
      return;
    }
    const sides = [];
    SIDE_OF_FACE.forEach((side, face) => { sides[side] = { value: faces[face], wild: wild.includes(face) }; });
    this.skin.paint(sides, { colors, baked: source.baked, grey, keeps });
    this.materials[0].roughness = grey ? 0.95 : 0.2;
    this.materials[0].envMapIntensity = grey ? 0.6 : 1;
  }

  fade(grey) {
    for (const m of this.materials) {
      m.userData.fresh ??= { map: m.map, color: m.color.clone(), metalness: m.metalness, roughness: m.roughness };
      const { map, color, metalness, roughness } = m.userData.fresh;
      // Without its colours only the relief is left, like any other fired die
      m.map = grey ? null : map;
      m.needsUpdate = true;
      m.metalness = grey ? 0 : metalness;
      m.roughness = grey ? 0.95 : roughness;
      m.color.copy(grey ? FIRED : color);
      m.userData.rest.copy(m.color);
      m.emissive.copy(m.userData.glow.color);
      m.emissiveIntensity = grey ? 0 : m.userData.glow.intensity;
    }
  }

  // Brighter in its own colours or, with heat, glowing in the one it is given
  setGlow(amount, heat = null) {
    for (const m of this.materials) {
      const { glow, rest } = m.userData;
      m.color.copy(rest).multiplyScalar(heat ? 1 : 1 + 3 * amount);
      if (heat) m.emissive.set(heat);
      else if (glow) m.emissive.copy(glow.color);
      m.emissiveIntensity = heat ? amount : glow && !this.grey ? glow.intensity : 0;
    }
  }

  // See-through, for the copies that a Brote is about to leave
  setGhost() {
    this.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.material.transparent = true;
      o.material.opacity = 0.5;
    });
  }

  // Orientation that shows the given face on top, turned as little as possible from the current one
  poseFor(face = this.face) {
    // Figures have to be read upright, pips do not
    if (this.special) return FIGURE_TURN[SIDE_OF_FACE[face]].clone().invert();
    const base = new THREE.Quaternion().setFromUnitVectors(NORMALS[SIDE_OF_FACE[face]], UP);
    const options = [0, 1, 2, 3].map((i) => new THREE.Quaternion().setFromAxisAngle(UP, (i * Math.PI) / 2).multiply(base));
    return options.reduce((a, b) => (Math.abs(b.dot(this.quaternion)) > Math.abs(a.dot(this.quaternion)) ? b : a));
  }

  remove() {
    this.removeFromParent();
    this.skin?.dispose();
    this.materials.forEach((m) => m.dispose());
  }
}

// Throws the dice with real physics. The result is already decided by the rules,
// so each body is relabelled to land on its own face
export function throwDice(dice, area, size, onHit) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -34, 0) });
  world.defaultContactMaterial.friction = 0.25;
  world.defaultContactMaterial.restitution = 0.32;
  const wall = (x, z, angle) => {
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), position: new CANNON.Vec3(x, 0, z) });
    body.quaternion.setFromEuler(0, angle, 0);
    world.addBody(body);
  };
  const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  wall(area.x0, 0, Math.PI / 2);
  wall(area.x1, 0, -Math.PI / 2);
  wall(0, area.z0, 0);
  wall(0, area.z1 + 2.5, Math.PI);

  const half = size / 2;
  const hits = [];
  let step = 0;
  const bodies = dice.map((_, i) => {
    const body = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(half, half, half)) });
    const spread = dice.length > 1 ? i / (dice.length - 1) : 0.5;
    body.position.set(area.x0 + 0.7 + spread * (area.x1 - area.x0 - 1.4), 1.6 + Math.random() * 1.2, area.z1 + 1.4);
    body.velocity.set((Math.random() - 0.5) * 3, 0, -7 - Math.random() * 3);
    body.angularVelocity.set(-12 - Math.random() * 8, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 12);
    body.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    body.angularDamping = body.linearDamping = 0.12;
    body.addEventListener('collide', (e) => {
      const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (speed > 1.5) hits.push({ time: step / 60, speed });
    });
    world.addBody(body);
    return body;
  });

  const frames = [];
  const still = () => bodies.every((b) => b.velocity.lengthSquared() < 0.02 && b.angularVelocity.lengthSquared() < 0.05);
  for (step = 0; step < 130; step++) {
    world.step(1 / 60);
    frames.push(bodies.map((b) => ({ p: new THREE.Vector3().copy(b.position), q: new THREE.Quaternion().copy(b.quaternion) })));
    if (step > 20 && still()) break;
  }

  const relabel = dice.map((die, i) => {
    const { q } = frames[frames.length - 1][i];
    const lying = NORMALS.reduce((a, b) => (b.clone().applyQuaternion(q).y > a.clone().applyQuaternion(q).y ? b : a));
    const wanted = NORMALS[SIDE_OF_FACE[die.face]];
    return new THREE.Quaternion().setFromUnitVectors(wanted, lying);
  });

  let heard = 0;
  return tween(frames.length / 60, (k) => {
    const at = Math.min(frames.length - 1, Math.floor(k * frames.length));
    while (heard < hits.length && hits[heard].time <= at / 60) onHit?.(hits[heard++].speed);
    dice.forEach((die, i) => {
      die.position.copy(frames[at][i].p);
      die.quaternion.copy(frames[at][i].q).multiply(relabel[i]);
      die.scale.setScalar(size);
    });
  }, (t) => t);
}
