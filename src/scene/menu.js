import * as THREE from 'three';
import { BAGS, FACES, LEVELS } from '../core/catalog.js';
import { msg, t } from '../i18n.js';
import { bagBefore, hasEarnedBag, isBagOpen, isPaidOnly, openLevel } from '../core/progress.js';
import { hasModel, model } from './assets.js';
import { Die } from './dice.js';
import { figure } from './glaze.js';
import { still } from './painter.js';
import { ease, moveTo } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const IDS = Object.keys(BAGS);
// Where each bag stands, two by two
const SPOTS = [V(-1.32, 0, -3.1), V(1.32, 0, -3.1), V(-1.32, 0, 2.1), V(1.32, 0, 2.1)];
const CHOSEN = V(0, 0, -2);
const MEDAL_STEP = 0.84;
const FALLBACK = { classic: '#b9a98a', saffron: '#b8842c', even: '#5a6f94', relics: '#4a3226' };

// A few dice spilled in front of each bag say what is inside
const plain = (color, value, faces = FACES[color]) => ({ faces, colors: [color], baked: {}, wild: [], face: faces.indexOf(value), value });
const SAMPLES = {
  classic: [plain('cobalt', 6), plain('saffron', 3), plain('emerald', 5), plain('clay', 4)],
  saffron: [6, 3, 2, 1].map((v) => plain('saffron', v)),
  even: ['cobalt', 'saffron', 'emerald', 'clay'].map((c, i) => plain(c, [6, 4, 2, 4][i], BAGS.even.faces)),
  relics: [{ special: 'glass', face: 3, colors: [] }, { special: 'compass', face: 5, colors: [] }, { special: 'kiln', face: 0, colors: [] }, plain('marble', 5)],
};

function dim(object, amount) {
  object.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.bright ??= o.material;
    o.material = o.userData.bright;
    if (amount === 1) return;
    o.material = o.material.clone();
    o.material.color.multiplyScalar(amount);
  });
}

// The start menu, on the table: the four artisan bags, and then the six levels of the chosen one
export class Menu {
  constructor(stage) {
    this.root = new THREE.Group();
    this.root.visible = false;
    stage.scene.add(this.root);
    this.actions = {};
    this.bag = null;
  }

  // Built the first time it is needed, so that the game itself starts sooner
  build() {
    if (this.bags) return;
    this.bags = new Map(IDS.map((id, i) => {
      const group = new THREE.Group();
      const body = hasModel(`bag_${id}`) ? model(`bag_${id}`)
        : new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: FALLBACK[id], roughness: 0.9 }));
      still(body);
      const dice = SAMPLES[id].map((source, k) => {
        const die = new Die({ uid: `${id}${k}`, ...source });
        die.scale.setScalar(0.44);
        die.position.set((k - 1.5) * 0.56, 0.22, 1.12 + (k % 2) * 0.12);
        die.quaternion.setFromEuler(new THREE.Euler(0, (k - 1.4) * 0.16, 0)).multiply(die.poseFor());
        return die;
      });
      const lock = hasModel('lock') ? model('lock')
        : new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.15), new THREE.MeshStandardMaterial({ color: '#8a7a5c', metalness: 0.7, roughness: 0.5 }));
      lock.position.set(0, 0.72, 0.86);
      group.add(body, ...dice, lock);
      group.position.copy(SPOTS[i]);
      this.root.add(group);
      return [id, { group, body, dice, lock, spot: SPOTS[i] }];
    }));
    this.medals = LEVELS.map((_, i) => {
      const medal = new THREE.Group();
      const body = hasModel(`level_${i}`) ? model(`level_${i}`)
        : new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 32).translate(0, 0.05, 0), new THREE.MeshStandardMaterial({ color: ['#a4643f', '#4f7f6c', '#b9bcc0', '#c99a3a', '#27408b', '#7d1f2f'][i], roughness: 0.4 }));
      let light = true;
      body.traverse((o) => { if (o.userData.figure) light = o.userData.figure === 'light'; });
      const number = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: figure('level', i + 1, undefined, light), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
      number.position.y = 0.106;
      medal.add(body, number);
      medal.position.set((i - (LEVELS.length - 1) / 2) * MEDAL_STEP, 0, 1.05);
      this.root.add(medal);
      return medal;
    });
  }

  showBags(progress, full = true) {
    this.build();
    this.root.visible = true;
    this.bag = null;
    this.progress = progress;
    this.full = full;
    this.medals.forEach((m) => { m.visible = false; });
    for (const [id, { group, body, dice, lock, spot }] of this.bags) {
      const open = isBagOpen(progress, id, full);
      group.visible = true;
      lock.visible = !open;
      dice.forEach((d) => { d.visible = open; });
      dim(body, open ? 1 : 0.34);
      moveTo(group, { position: spot, scale: 1 }, 0.45);
    }
    this.view = { corners: [V(-2.4, 0, 4.7), V(2.4, 0, 4.7), V(-2.4, 1.7, -3.6), V(2.4, 1.7, -3.6)], pitch: 0.9, top: 72, bottom: 84, side: 4 };
  }

  showLevels(bag, level, full = true) {
    this.bag = bag;
    this.full = full;
    this.top = openLevel(this.progress, bag, full);
    for (const [id, { group }] of this.bags) {
      group.visible = id === bag;
      if (id === bag) moveTo(group, { position: CHOSEN, scale: 1.55 }, 0.55, { curve: ease.inOut });
    }
    this.medals.forEach((m, i) => { m.visible = true; dim(m.children[0], i <= this.top ? 1 : 0.3); });
    this.pick(level);
    this.view = { corners: [V(-2.5, 0, 1.75), V(2.5, 0, 1.75), V(-1.4, 2.7, -2.6), V(1.4, 2.7, -2.6)], pitch: 0.7, top: 74, bottom: 262, side: 8 };
  }

  pick(level) {
    this.medals.forEach((m, i) => {
      moveTo(m, { position: V(m.position.x, i === level ? 0.16 : 0, m.position.z), scale: i === level ? 1.12 : 0.94 }, 0.2);
    });
  }

  hide() { this.root.visible = false; }

  targets() {
    if (this.bag) {
      return this.medals.map((m, i) => ({ point: V(m.position.x, 0.1, m.position.z), reach: 0.42, tap: () => this.actions.pickLevel(i, i <= this.top) }));
    }
    return [...this.bags].flatMap(([id, { spot }]) => [V(0, 0.8, 0), V(0, 0.2, 1.1)].map((offset) => ({ point: spot.clone().add(offset), reach: 0.95, tap: () => this.actions.pickBag(id) })));
  }

  // Name and a line under each bag
  tags() {
    if (this.bag) return [];
    return [...this.bags].map(([id, { spot }]) => {
      const open = isBagOpen(this.progress, id, this.full);
      const earned = hasEarnedBag(this.progress, id);
      const beaten = this.progress.won[id];
      return {
        point: spot.clone().add(V(0, 0, 1.5)), name: BAGS[id].name, open,
        text: open ? BAGS[id].text : !this.full && isPaidOnly(id, 0) ? (earned ? 'Versión completa' : msg`Versión completa · Gana con: ${t(BAGS[bagBefore(id)].name)}`) : msg`Gana con: ${t(BAGS[bagBefore(id)].name)}`,
        level: beaten === undefined ? null : beaten + 1,
      };
    });
  }
}
