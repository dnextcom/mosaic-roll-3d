import * as THREE from 'three';
import { COMBOS, TILE_SLOTS } from '../core/catalog.js';
import { hasModel, model } from './assets.js';
import { Die } from './dice.js';
import { Plaque, box, buildChisel } from './props.js';
import { plaqueTarget } from './table.js';
import { moveTo } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AT = V(-3.1, 0, -9.4);
// What you already own rests on the near edge, in front of the stall
const OWNED_Z = -6.2;
const STEP = 1.05;

const FALLBACK = {
  tile_0: [-1.7, 1.9, -0.3], tile_1: [-0.6, 1.9, -0.3], tile_2: [0.5, 1.9, -0.3], chisel_0: [1.4, 1.6, -0.1],
  combo_0: [-1.8, 0.9, 0.5], combo_1: [-0.65, 0.9, 0.5], combo_2: [0.5, 0.9, 0.5], special_0: [1.7, 0.9, 0.5],
};

export class Shop {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.stall = new THREE.Group();
    this.stall.position.copy(AT);
    this.root.add(this.stall);
    if (hasModel('stall')) this.stall.add(model('stall'));
    else {
      const wood = new THREE.MeshStandardMaterial({ color: '#7a5535', roughness: 0.7 });
      const counter = box(5, 0.8, 1.4, wood);
      counter.position.set(0, 0.4, 0.5);
      const shelf = box(5, 0.1, 0.9, wood);
      shelf.position.set(0, 1.4, -0.5);
      this.stall.add(counter, shelf);
    }
    stage.scene.add(this.root);
    this.items = new Map();
    this.plaques = new Map();
    this.owned = new Map();
    this.actions = {};
    this.stall.updateWorldMatrix(true, true);
    this.view = {
      corners: [V(AT.x - 2.75, 0, OWNED_Z + 1.9), V(AT.x + 2.75, 0, OWNED_Z + 1.9), V(AT.x - 2.5, 3.6, AT.z - 0.4), V(AT.x + 2.5, 3.6, AT.z - 0.4)],
      pitch: 0.62, top: 96, bottom: 96, side: 8,
    };
  }

  anchor(name) {
    const node = this.stall.getObjectByName(name);
    if (!node) return { p: V(...FALLBACK[name]).add(AT), q: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), name.startsWith('tile') ? 1 : 0.35) };
    return { p: node.getWorldPosition(V(0, 0, 0)), q: node.getWorldQuaternion(new THREE.Quaternion()) };
  }

  offers(run) {
    const { tiles, combos, special } = run.shop;
    return [
      ...tiles.map((o, i) => ({ ...o, kind: 'tile', index: i, spot: `tile_${i}` })),
      ...combos.map((o, i) => ({ ...o, kind: 'combo', index: i, spot: `combo_${i}` })),
      { ...special, kind: 'special', index: 0, spot: 'special_0' },
      { id: 'chisel', kind: 'chisel', index: 0, spot: 'chisel_0', price: this.actions.chiselPrice(run), sold: this.actions.chiselPrice(run) === null },
    ];
  }

  // What you own is also on the table, so here it is only shown while shopping
  clear(hidden) {
    for (const object of [...this.plaques.values(), ...this.owned.values()]) object.visible = !hidden;
  }

  stock(run) {
    for (const { object } of this.items.values()) object.removeFromParent();
    this.items.clear();
    for (const offer of this.offers(run)) {
      if (offer.sold) continue;
      const { p, q } = this.anchor(offer.spot);
      const object = this.build(offer);
      const size = { tile: 1, combo: 0.9, special: 0.72, chisel: 0.8 }[offer.kind];
      object.position.copy(p);
      object.quaternion.copy(q);
      if (offer.kind === 'special') { object.quaternion.setFromEuler(new THREE.Euler(0.35, 0.5, 0)); object.position.y += 0.4; }
      if (offer.kind === 'chisel') object.quaternion.setFromEuler(new THREE.Euler(-0.576, 0, -0.35));
      object.scale.setScalar(0.001);
      this.root.add(object);
      moveTo(object, { scale: size }, 0.35);
      this.items.set(offer.spot, { object, offer });
    }
    this.clear(false);
    this.syncOwned(run, 0);
  }

  build({ kind, id }) {
    if (kind === 'special') return new Die({ uid: -1, special: id });
    if (kind === 'chisel') return new THREE.Group().add(buildChisel());
    return new Plaque({ uid: -1, id, gain: kind === 'combo' ? this.actions.comboGain(id) : null });
  }

  plaquePoint(index, total) { return V(AT.x + (index - (total - 1) / 2) * STEP, 0.05, OWNED_Z); }
  specialPoint(index) { return V(AT.x - 1.1 + index * 1.1, 0.35, OWNED_Z + 1.35); }

  syncOwned(run, seconds = 0.3) {
    const sync = (map, list, make, point, size) => {
      const ids = new Set(list.map((o) => o.uid));
      for (const [uid, object] of map) if (!ids.has(uid)) { object.removeFromParent(); map.delete(uid); }
      list.forEach((o, i) => {
        let object = map.get(o.uid);
        const position = point(i, list.length);
        if (!object) {
          object = make(o);
          object.position.copy(this.bought ?? position);
          object.scale.setScalar(size);
          map.set(o.uid, object);
          this.root.add(object);
          moveTo(object, { position, quaternion: new THREE.Quaternion() }, this.bought ? 0.45 : 0, { arc: this.bought ? 0.6 : 0 });
        } else moveTo(object, { position }, seconds);
      });
    };
    sync(this.plaques, run.tiles, (t) => new Plaque(t), (i, n) => this.plaquePoint(i, n), 0.94);
    sync(this.owned, run.specials, (s) => new Die({ uid: s.uid, special: s.id }), (i) => this.specialPoint(i), 0.66);
    this.bought = null;
  }

  // Bought things travel from the shelf to the player's side
  take(spot) {
    const item = this.items.get(spot);
    if (!item) return;
    this.bought = item.object.position.clone();
    item.object.removeFromParent();
    this.items.delete(spot);
  }

  tagPoint({ object, offer }) {
    return object.position.clone().add({ tile: V(0, -0.55, 0.35), combo: V(0, -0.27, 0.36), special: V(0, -0.3, 0.5), chisel: V(0.2, -0.13, 0.17) }[offer.kind]);
  }

  targets() {
    const run = this.actions.run();
    // The price can be touched as well as the thing itself
    const list = [...this.items.values()].flatMap((item) => [item.object.position, this.tagPoint(item)]
      .map((point) => ({ point, reach: 0.5, tap: () => this.actions.showOffer(item.offer, item.object.position) })));
    run.tiles.forEach((t, i) => list.push(plaqueTarget(this, run, t, i, this.actions.showTile, this.actions.moveTile)));
    run.specials.forEach((s, i) => list.push({ point: this.specialPoint(i), reach: 0.45, tap: () => this.actions.showSpecial(s.uid, this.specialPoint(i)) }));
    return list;
  }

  carry(object, x, y, height) {
    const point = this.stage.toPlane(x, y - 34, height);
    if (point) object.position.lerp(point, 0.6);
  }

  tags(run) {
    return [...this.items.values()].map((item) => ({
      point: this.tagPoint(item), price: item.offer.price, poor: run.gold < item.offer.price,
      name: item.offer.kind === 'combo' ? COMBOS[item.offer.id].name : null,
    }));
  }
}
