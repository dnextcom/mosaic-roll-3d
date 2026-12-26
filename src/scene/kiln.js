import * as THREE from 'three';
import { sortedBag } from '../core/run.js';
import { hasModel, model } from './assets.js';
import { Die } from './dice.js';
import { still } from './painter.js';
import { box, haloOf } from './props.js';
import { ease, moveTo, tween, wait } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AT = V(3.2, 0, -10.6);
const WIDE = 5.3;
const ROW_Z = -6.45;
// Size of the die on the tray
const INSIDE = 0.8;
// Dice in each row, by how many there are in the bag
const COLUMNS = [[12, 6], [21, 7], [32, 8], [45, 9], [Infinity, 11]];

export class Kiln {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.body.position.copy(AT);
    this.root.add(this.body);
    if (hasModel('kiln')) this.body.add(still(model('kiln'), ['kiln_door', 'kiln_embers']));
    else this.body.add(this.placeholder());
    // What the fire lights up: the mouth, and the hearth in front of it
    this.glare = [[3.4, 2.3, V(0, 1.45, 1.75), 0], [3, 1.9, V(0, 0.93, 2.35), -Math.PI / 2]].map(([width, height, at, tilt]) => {
      const halo = haloOf(width, height);
      halo.material.color.set('#ff7a2a');
      halo.position.copy(AT).add(at);
      halo.rotation.x = tilt;
      this.root.add(halo);
      return halo;
    });
    stage.scene.add(this.root);
    this.body.updateWorldMatrix(true, true);

    this.door = this.body.getObjectByName('kiln_door');
    this.embers = [];
    this.body.getObjectByName('kiln_embers')?.traverse((o) => {
      if (o.isMesh) { o.material = o.material.clone(); this.embers.push(o.material); }
    });
    this.heat = 1;
    this.bag = new THREE.Group();
    this.root.add(this.bag);
    this.dice = new Map();
    this.inside = null;
    this.actions = {};
    this.sound = {};
    stage.onFrame.push((dt, time) => this.flicker(time));
  }

  placeholder() {
    const group = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a4643f', roughness: 0.95 }));
    dome.castShadow = true;
    const mouth = box(1.8, 1, 0.3, new THREE.MeshStandardMaterial({ color: '#1a0f0a', emissive: '#ff5a14', emissiveIntensity: 0.7 }));
    mouth.name = 'kiln_embers';
    mouth.position.set(0, 0.8, 2.1);
    return group.add(dome, mouth);
  }

  slot(name) {
    const node = this.body.getObjectByName(name);
    if (node) return node.getWorldPosition(V(0, 0, 0));
    return V(0, 0.5, 2.7).add(AT);
  }

  slotPoint() { return this.slot('slot_out').add(V(0, INSIDE / 2 + 0.02, 0)); }

  // The whole bag, spread on the table. More dice take more columns, so they are a little smaller
  spread(run) {
    this.bagged = sortedBag(run);
    const count = this.bagged.length;
    [, this.columns] = COLUMNS.find(([most]) => count <= most);
    this.step = Math.min(0.86, WIDE / this.columns);
    this.size = this.step * 0.82;
    this.rows = Math.ceil(count / this.columns);
  }

  dicePoint(index) {
    const row = Math.floor(index / this.columns);
    const inRow = Math.min(this.columns, this.bagged.length - row * this.columns);
    return V(AT.x + (index % this.columns - (inRow - 1) / 2) * this.step, this.size / 2, ROW_Z + row * this.step * 1.04);
  }

  enter(run) {
    this.bag.visible = true;
    this.inside = null;
    this.spread(run);
    // With many dice the chimney goes out of sight, and the mouth stays
    const end = ROW_Z + (this.rows - 1) * this.step * 1.04 + this.step * 0.75;
    const high = Math.max(2.2, 4 - (this.rows - 1) * 0.5 - (this.stage.height < 700 ? 1 : 0));
    this.view = {
      corners: [V(AT.x - 2.65, 0, end), V(AT.x + 2.65, 0, end), V(AT.x - 2, high, AT.z), V(AT.x + 2, high, AT.z)],
      pitch: 0.6 + (this.rows - 1) * 0.045, top: 62, bottom: 322, side: 8,
    };
    for (const die of this.dice.values()) die.remove();
    this.dice.clear();
    this.settle(run, 0);
  }

  settle(run, seconds = 0.3) {
    // The order stays as it was at the start of the visit, even if a die is improved
    return Promise.all(this.bagged.map((source, i) => {
      let die = this.dice.get(source.uid);
      if (!die) {
        die = new Die(source);
        this.dice.set(source.uid, die);
        this.bag.add(die);
      } else die.wear(source);
      const inside = this.inside === source.uid;
      const position = inside ? this.slotPoint() : this.dicePoint(i);
      return moveTo(die, { position, quaternion: die.poseFor(), scale: inside ? INSIDE : this.size }, seconds, { arc: position.distanceTo(die.position) > 1 ? 0.7 : 0 });
    }));
  }

  toggle(uid) {
    this.inside = this.inside === uid ? null : uid;
    this.sound.clack?.(4);
    this.settle(this.actions.run());
    this.actions.changed();
  }

  targets() {
    const run = this.actions.run();
    return this.bagged.map(({ uid }, i) => {
      const die = this.dice.get(uid);
      const inside = this.inside === uid;
      return {
        point: inside ? this.slotPoint() : this.dicePoint(i), reach: this.step * 0.5,
        tap: () => this.toggle(uid),
        info: () => this.actions.showDie(run.bag.find((d) => d.uid === uid), inside ? this.slotPoint() : this.dicePoint(i)),
        drag: {
          start: () => { die.userData.move = null; this.sound.lift?.(); },
          move: (x, y) => {
            const at = this.stage.toPlane(x, y - 34, 1);
            if (at) die.position.lerp(at, 0.6);
          },
          end: (x, y, cancelled) => {
            const near = die.position.z < -7.2;
            if (!cancelled && near !== inside) this.toggle(uid);
            else this.settle(run);
          },
        },
      };
    });
  }

  flicker(time) {
    const wave = 0.85 + 0.1 * Math.sin(time * 9) + 0.08 * Math.sin(time * 23.7);
    for (const { material } of this.glare) material.opacity = Math.min(1, 0.4 * wave * this.heat);
    for (const m of this.embers) m.emissiveIntensity = 1.1 * wave * this.heat;
  }

  swing(open) {
    if (!this.door) return wait(0.2);
    const from = this.door.rotation.y;
    this.closed ??= from;
    const to = open ? this.closed : this.closed + (this.door.userData.close ?? 1.9);
    return tween(0.45, (k) => { this.door.rotation.y = from + (to - from) * k; }, ease.inOut);
  }

  // apply() changes the run while the die is out of sight inside the kiln
  async bake(run, apply) {
    const die = this.dice.get(this.inside);
    const deep = this.slot('slot_out').add(V(0, INSIDE / 2, -1.6));
    await moveTo(die, { position: deep }, 0.5);
    await this.swing(false);
    this.sound.fire?.();
    await tween(1.1, (k) => {
      this.heat = 1 + 2.6 * Math.sin(k * Math.PI * 0.85);
      die.setGlow(k * 1.6, '#ff5a1a');
    }, ease.linear);

    const result = apply();
    die.wear(result);
    await this.swing(true);
    await moveTo(die, { position: this.slotPoint(), quaternion: die.poseFor() }, 0.5);
    this.sound.chime?.();
    await tween(1, (k) => {
      this.heat = 1.6 - 0.6 * k;
      die.setGlow(1.6 * (1 - k), '#ff5a1a');
    }, ease.linear);
  }
}
