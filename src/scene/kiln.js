import * as THREE from 'three';
import { COLORS } from '../core/catalog.js';
import { hasModel, model } from './assets.js';
import { Die } from './dice.js';
import { box } from './props.js';
import { ease, moveTo, tween, wait } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AT = V(3.2, 0, -10.6);
const PER_ROW = 6;
const STEP = 0.88;
const ROW = 1.04;
const SIZE = 0.66;
const BAG_Z = -6.35;

export class Kiln {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.body.position.copy(AT);
    this.root.add(this.body);
    if (hasModel('kiln')) this.body.add(model('kiln'));
    else this.body.add(this.placeholder());
    this.fireLight = new THREE.PointLight('#ff7a2a', 5, 7, 1.8);
    this.fireLight.position.copy(AT).add(V(0, 1.3, 1.2));
    this.root.add(this.fireLight);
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
    this.inside = [];
    this.room = 1;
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
    return V({ slot_a: -0.45, slot_b: 0.45, slot_out: 0 }[name], 0.5, 2.7).add(AT);
  }

  slotPoint(index, total = this.inside.length) {
    const p = this.slot(total === 1 ? 'slot_out' : index ? 'slot_b' : 'slot_a');
    return p.add(V(0, SIZE / 2 + 0.02, 0));
  }

  sorted(run) {
    return [...run.bag].sort((a, b) => COLORS.indexOf(a.colors[0]) - COLORS.indexOf(b.colors[0]) || b.faces[5] - a.faces[5] || a.uid - b.uid);
  }

  bagPoint(index) {
    return V(AT.x + ((index % PER_ROW) - (PER_ROW - 1) / 2) * STEP, SIZE / 2, BAG_Z + Math.floor(index / PER_ROW) * ROW);
  }

  frameView(run) {
    const rows = Math.ceil(run.bag.length / PER_ROW);
    const z = BAG_Z + (rows - 1) * ROW + 0.5;
    this.view = {
      corners: [V(AT.x - 2.7, 0, z), V(AT.x + 2.7, 0, z), V(AT.x - 2, 4, AT.z), V(AT.x + 2, 4, AT.z)],
      pitch: 0.6, top: 70, bottom: 296, side: 8,
    };
  }

  enter(run) {
    this.bag.visible = true;
    this.inside = [];
    this.frameView(run);
    this.settle(run, 0);
  }

  settle(run, seconds = 0.3) {
    const alive = new Set(run.bag.map((d) => d.uid));
    for (const [uid, die] of this.dice) if (!alive.has(uid)) { die.removeFromParent(); this.dice.delete(uid); }
    this.inside = this.inside.filter((uid) => alive.has(uid));
    return Promise.all(this.sorted(run).map((source, i) => {
      let die = this.dice.get(source.uid);
      if (!die) {
        die = new Die(source);
        this.dice.set(source.uid, die);
        this.bag.add(die);
      } else if (`${die.faces}${die.colors}` !== `${source.faces}${source.colors}`) die.setLook([...source.faces], [...source.colors]);
      const slot = this.inside.indexOf(source.uid);
      const position = slot >= 0 ? this.slotPoint(slot) : this.bagPoint(i);
      // The highest face looks up and a side shows, so a good die is easy to spot
      return moveTo(die, { position, quaternion: die.poseFor(5), scale: SIZE }, seconds, { arc: position.distanceTo(die.position) > 1 ? 0.7 : 0 });
    }));
  }

  // How many dice the chosen recipe takes
  setRoom(room) {
    this.room = room;
    this.inside = this.inside.slice(-room);
    this.settle(this.actions.run());
  }

  toggle(uid) {
    if (this.inside.includes(uid)) this.inside = this.inside.filter((u) => u !== uid);
    else this.inside = [...this.inside, uid].slice(-this.room);
    this.sound.clack?.(4);
    this.settle(this.actions.run());
    this.actions.changed();
  }

  targets() {
    const run = this.actions.run();
    return this.sorted(run).map(({ uid }, i) => {
      const die = this.dice.get(uid);
      const slot = this.inside.indexOf(uid);
      return {
        point: slot >= 0 ? this.slotPoint(slot) : this.bagPoint(i), reach: 0.36,
        tap: () => this.toggle(uid),
        drag: {
          start: () => { die.userData.move = null; this.sound.lift?.(); },
          move: (x, y) => {
            const at = this.stage.toPlane(x, y - 34, 1);
            if (at) die.position.lerp(at, 0.6);
          },
          end: (x, y, cancelled) => {
            const near = die.position.z < -7.2;
            if (!cancelled && near !== slot >= 0) this.toggle(uid);
            else this.settle(run);
          },
        },
      };
    });
  }

  flicker(time) {
    const wave = 0.85 + 0.1 * Math.sin(time * 9) + 0.08 * Math.sin(time * 23.7);
    this.fireLight.intensity = 5 * wave * this.heat;
    for (const m of this.embers) m.emissiveIntensity = 1.1 * wave * this.heat;
  }

  swing(open) {
    if (!this.door) return wait(0.2);
    const from = this.door.rotation.y;
    this.closed ??= from;
    const to = open ? this.closed : this.closed + (this.door.userData.close ?? 1.9);
    return tween(0.45, (k) => { this.door.rotation.y = from + (to - from) * k; }, ease.inOut);
  }

  // apply() changes the run while the dice are out of sight inside the kiln
  async bake(run, apply) {
    const dice = this.inside.map((uid) => this.dice.get(uid));
    const deep = this.slot('slot_out').add(V(0, SIZE / 2, -1.6));
    await Promise.all(dice.map((d, i) => moveTo(d, { position: deep.clone().add(V((i - (dice.length - 1) / 2) * 0.62, 0, 0)) }, 0.5)));
    await this.swing(false);
    this.sound.fire?.();
    await tween(1.1, (k) => {
      this.heat = 1 + 2.6 * Math.sin(k * Math.PI * 0.85);
      dice.forEach((d) => d.setGlow(k * 1.6, '#ff5a1a'));
    }, ease.linear);

    const result = apply();
    for (const [uid, die] of this.dice) if (!run.bag.some((d) => d.uid === uid)) { die.removeFromParent(); this.dice.delete(uid); }
    const die = this.dice.get(result.uid);
    die.setLook([...result.faces], [...result.colors]);
    die.setGlow(1.6, '#ff5a1a');
    die.position.copy(deep);
    await this.swing(true);
    this.inside = [result.uid];
    await moveTo(die, { position: this.slotPoint(0), quaternion: die.poseFor(5) }, 0.5);
    this.sound.chime?.();
    await tween(1, (k) => {
      this.heat = 1.6 - 0.6 * k;
      die.setGlow(1.6 * (1 - k), '#ff5a1a');
    }, ease.linear);
    this.frameView(run);
    await this.settle(run);
  }
}
