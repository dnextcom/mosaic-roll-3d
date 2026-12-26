import * as THREE from 'three';
import { COMBOS, ROUNDS_PER_STAGE, TILES, levelRules } from '../core/catalog.js';
import { model } from './assets.js';
import { Die } from './dice.js';
import { still } from './painter.js';
import { Plaque, buildChisel, buildHourglass, fuse, haloOf, scrap } from './props.js';
import { plaqueTarget } from './table.js';
import { SLOT, buildRack, place } from './terrace.js';
import { ease, loop, moveTo, tween } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const AT = V(-3.1, 0, -9.4);
// What you already own waits on the edge of the table, in front of the shop. The dice go behind, or they would hide the rack
const OWNED_Z = -5.1;
const DICE_Z = -6.2;
const SIZE = { tile: 1.35, combo: 1.15, special: 0.84, chisel: 0.8, turn: 1.3 };
const OWNED = { tile: 0.88, special: 0.78 };
const CHISEL = 1.6;

export class Shop {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.stall = still(model('stall'), ['niche', 'niche_left', 'niche_right']);
    this.stall.position.copy(AT);
    this.mine = new THREE.Group();
    this.mine.visible = false;
    this.root.add(this.stall, this.mine);
    stage.scene.add(this.root);
    this.items = new Map();
    this.plaques = new Map();
    this.owned = new Map();
    this.actions = {};
    this.stall.updateWorldMatrix(true, true);
    this.shutters = ['niche_left', 'niche_right'].map((name) => this.stall.getObjectByName(name));
    this.lining = this.stall.getObjectByName('niche').material;
    this.lining.emissive.set('#ffa94a');
    this.lining.emissiveMap = this.lining.map;
    this.halo = haloOf(1.9, 1.9);
    this.halo.position.copy(this.anchor('special_0').p).add(V(0, 0.5, -0.3));
    this.root.add(this.halo);
    this.openNiche(0);
    this.view = {
      corners: [V(AT.x - 2.6, 0, OWNED_Z + 0.6), V(AT.x + 2.6, 0, OWNED_Z + 0.6), V(AT.x - 2.6, 5.75, AT.z - 0.6), V(AT.x + 2.6, 5.75, AT.z - 0.6)],
      pitch: 0.5, top: 66, bottom: 148, side: 5,
    };
  }

  anchor(name) {
    const node = this.stall.getObjectByName(name);
    return { p: node.getWorldPosition(V(0, 0, 0)), q: node.getWorldQuaternion(new THREE.Quaternion()) };
  }

  offers(run) {
    const { tiles, combos, special } = run.shop;
    const tool = this.actions.toolOffer(run);
    return [
      ...tiles.map((o, i) => ({ ...o, kind: 'tile', index: i, spot: `tile_${i}` })),
      ...combos.map((o, i) => ({ ...o, kind: 'combo', index: i, spot: `combo_${i}` })),
      special && { ...special, kind: 'special', index: 0, spot: 'special_0' },
      tool && { ...tool, kind: tool.id, index: 0, spot: 'chisel_0' },
    ].filter((offer) => offer && !offer.sold);
  }

  // What you own is also on the table, so here it is only shown while shopping
  clear(hidden) {
    this.mine.visible = !hidden;
    loop.wake();
  }

  stock(run) {
    // The warning of a boss takes more room than a target
    this.view.bottom = (run.round + 1) % ROUNDS_PER_STAGE ? 148 : 196;
    for (const { object } of this.items.values()) object.removeFromParent();
    this.items.clear();
    // The first time that a die is there, its shutters open in front of the player
    const behind = run.shop.special?.id ?? null;
    if (behind !== this.behind) { this.behind = behind; this.openNiche(0); }
    for (const offer of this.offers(run)) {
      const { p, q } = this.anchor(offer.spot);
      const object = this.build(offer);
      object.position.copy(p);
      object.quaternion.copy(q);
      if (offer.kind === 'special') { object.position.y += 0.42; object.quaternion.copy(turn(0.14, 0.5, 0)); }
      if (offer.kind === 'chisel') { object.position.y -= CHISEL * SIZE.chisel; object.quaternion.copy(turn(0, 1.05, 0)); }
      // It does not hang: it stands under the hook
      if (offer.kind === 'turn') object.position.set(p.x - 0.08, this.anchor('special_0').p.y, AT.z - 0.36);
      object.scale.setScalar(0.001);
      this.root.add(object);
      moveTo(object, { scale: SIZE[offer.kind] }, 0.35);
      this.items.set(offer.spot, { object, offer });
    }
    this.furnish(levelRules(run.difficulty));
    this.clear(false);
    this.syncOwned(run, 0);
  }

  // The same rack and the same saucers as on the table, so the empty places are seen
  furnish({ tiles, specials }) {
    if (this.slots === tiles && this.saucers === specials) return;
    Object.assign(this, { slots: tiles, saucers: specials });
    const loose = new THREE.Group();
    const rack = buildRack(tiles);
    rack.position.set(AT.x, 0, OWNED_Z);
    loose.add(rack);
    for (let i = 0; i < specials; i++) place(loose, 'saucer', this.specialPoint(i).x, DICE_Z);
    scrap(this.shelf);
    this.shelf = still(fuse(loose));
    this.mine.add(this.shelf);
  }

  build({ kind, id }) {
    if (kind === 'special') return new Die({ uid: -1, special: id });
    if (kind === 'chisel') return new THREE.Group().add(buildChisel());
    if (kind === 'turn') return new THREE.Group().add(buildHourglass());
    return new Plaque({ uid: -1, id, gain: kind === 'combo' ? this.actions.comboGain(id) : null });
  }

  openNiche(k) {
    this.opened = k;
    for (const leaf of this.shutters) leaf.rotation.y = k * leaf.userData.open;
    this.lining.emissiveIntensity = 0.5 * k;
    this.halo.material.opacity = 0.75 * k;
    this.halo.visible = k > 0;
  }

  // A unique die is not there every day: its shutters open when there is one and close once it is sold
  async reveal() {
    const to = this.items.has('special_0') ? 1 : 0;
    const from = this.opened;
    if (from === to) return;
    if (to) this.sound.chime?.();
    await tween(to ? 0.9 : 0.5, (k) => this.openNiche(from + (to - from) * k), ease.inOut);
  }

  nichePoint() { return this.anchor('special_0').p.add(V(0, 0.6, 0.3)); }
  plaquePoint(index) { return V(AT.x + (index - (this.slots - 1) / 2) * SLOT, 0.055, OWNED_Z); }
  specialPoint(index) { return V(AT.x + (index - (this.saucers - 1) / 2) * 1.05, 0.43, DICE_Z); }

  syncOwned(run, seconds = 0.3) {
    const sync = (map, list, make, point, size) => {
      const ids = new Set(list.map((o) => o.uid));
      for (const [uid, object] of map) if (!ids.has(uid)) { object.removeFromParent(); map.delete(uid); }
      list.forEach((o, i) => {
        const position = point(i);
        const known = map.get(o.uid);
        if (known) { moveTo(known, { position }, seconds); return; }
        const object = make(o);
        const from = this.bought;
        object.position.copy(from?.position ?? position);
        if (from) object.quaternion.copy(from.quaternion);
        object.scale.setScalar(from?.scale.x ?? size);
        map.set(o.uid, object);
        this.mine.add(object);
        if (from) moveTo(object, { position, quaternion: new THREE.Quaternion(), scale: size }, 0.5, { arc: 0.9 });
      });
    };
    sync(this.plaques, run.tiles, (t) => new Plaque(t), (i) => this.plaquePoint(i), OWNED.tile);
    sync(this.owned, run.specials, (s) => new Die({ uid: s.uid, special: s.id }), (i) => this.specialPoint(i), OWNED.special);
    this.bought = null;
  }

  // Bought things travel from their shelf to the player's side
  take(spot) {
    const item = this.items.get(spot);
    if (!item) return;
    this.bought = item.object;
    item.object.removeFromParent();
    this.items.delete(spot);
  }

  tagPoint({ object, offer }) {
    if (offer.kind === 'chisel') return object.position.clone().add(V(0, -0.1, 0.1));
    if (offer.kind === 'turn') return object.position.clone().add(V(0.06, -0.1, 0.4));
    if (offer.kind === 'special') return object.position.clone().add(V(0, -0.5, 0.62));
    // On the lip of the rack, right under the tile
    return V(0, 0.05, offer.kind === 'tile' ? 0.6 : 0.5).multiplyScalar(SIZE[offer.kind]).applyQuaternion(object.quaternion).add(object.position);
  }

  targets() {
    const run = this.actions.run();
    // The price can be touched as well as the thing itself
    const list = [...this.items.values()].flatMap((item) => {
      const middle = item.object.position.clone();
      if (['chisel', 'turn'].includes(item.offer.kind)) middle.y += 0.6;
      return [middle, this.tagPoint(item)].map((point) => ({ point, reach: 0.62, tap: () => this.actions.showOffer(item.offer, middle) }));
    });
    if (!this.items.has('special_0')) list.push({ point: this.nichePoint(), reach: 0.8, tap: () => this.actions.showNiche() });
    run.tiles.forEach((t, i) => list.push(plaqueTarget(this, run, t, i, this.actions.showTile, this.actions.moveTile)));
    run.specials.forEach((s, i) => list.push({ point: this.specialPoint(i), reach: 0.45, tap: () => this.actions.showSpecial(s.uid, this.specialPoint(i)) }));
    return list;
  }

  carry(object, x, y, height) {
    const point = this.stage.toPlane(x, y - 34, height);
    if (point) object.position.lerp(point, 0.6);
  }

  // What a new player has to know about each shelf
  places() {
    // At the foot of each one, so that it can still be seen
    const under = (name, y, z) => this.anchor(name).p.add(V(0, y, z));
    return [
      { point: under('special_0', -0.05, 0.6), text: 'Dado único. Llega uno después de cada jefe' },
      { point: under('tile_1', -0.62, 0.35), text: 'Azulejos. Ayudan en cada jugada' },
      { point: under('combo_1', -0.6, 0.45), text: 'Mejoras. Tus combos suman más' },
      { point: V(AT.x, 0, OWNED_Z + 0.75), text: 'Lo tuyo. Tócalo si quieres venderlo' },
    ];
  }

  tags(run) {
    return [...this.items.values()].map((item) => ({
      point: this.tagPoint(item), price: item.offer.price, poor: run.gold < item.offer.price,
      name: item.offer.kind === 'combo' ? COMBOS[item.offer.id].name : null,
      rarity: item.offer.kind === 'tile' ? TILES[item.offer.id].rarity : null,
    }));
  }
}
