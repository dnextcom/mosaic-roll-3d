import * as THREE from 'three';
import { model } from './assets.js';
import { Die, throwDice } from './dice.js';
import { figure } from './glaze.js';
import { Plaque, haloOf } from './props.js';
import { ease, moveTo, tween, wait } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MEDAL = V(0, 1.75, -1.5);
const MOST_DICE = 14;

// The table after winning a run: the medal of the level, the azulejos that helped, and the dice of the bag thrown in joy
export class Feast {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.root.visible = false;
    stage.scene.add(this.root);
    this.dice = [];
    this.view = { corners: [V(-2.5, 0, 2.6), V(2.5, 0, 2.6), V(-1.9, 3.5, -1.8), V(1.9, 3.5, -1.8)], pitch: 0.62, top: 118, bottom: 268, side: 6 };
  }

  enter(run) {
    this.hide();
    this.root.visible = true;
    const body = model(`level_${run.difficulty}`);
    let light = true;
    body.traverse((o) => { if (o.userData.figure) light = o.userData.figure === 'light'; });
    const number = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: figure('level', run.difficulty + 1, undefined, light), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    number.position.y = 0.106;
    // Lying down it faces up. Standing, it faces the player
    const face = new THREE.Group().add(body, number);
    face.rotation.x = Math.PI / 2 - 0.35;
    this.medal = new THREE.Group().add(face);
    this.medal.position.copy(MEDAL).add(V(0, 5, 0));
    this.medal.scale.setScalar(3);
    this.halo = haloOf(6.4, 6.4);
    this.halo.position.copy(MEDAL).add(V(0, 0, -0.5));
    this.halo.rotation.x = -0.5;
    this.halo.material.opacity = 0;
    this.root.add(this.medal, this.halo);
    this.plaques = run.tiles.map((t, i) => {
      const plaque = new Plaque(t);
      plaque.position.set((i - (run.tiles.length - 1) / 2) * 0.98, 0.05, 2.1);
      plaque.scale.setScalar(0.001);
      this.root.add(plaque);
      return plaque;
    });
    // The most worked dice come first
    const worked = (die) => Object.keys(die.baked).length;
    this.bag = [...run.bag].sort((a, b) => worked(b) - worked(a)).slice(0, MOST_DICE);
    this.specials = run.specials;
  }

  async play(sound) {
    sound.fanfare();
    const landing = moveTo(this.medal, { position: MEDAL }, 0.8, { curve: ease.out });
    tween(1.6, (k) => { this.medal.rotation.y = (1 - k) * Math.PI * 4; }, ease.out);
    await landing;
    tween(0.8, (k) => { this.halo.material.opacity = 0.85 * k; });
    this.plaques.forEach((plaque, i) => wait(i * 0.1).then(() => { sound.place(); return moveTo(plaque, { scale: 0.94 }, 0.3); }));
    const source = (d) => ({ ...d, face: Math.floor(Math.random() * 6) });
    this.dice = [...this.bag.map((d) => new Die(source(d))), ...this.specials.map((s) => new Die({ uid: s.uid, special: s.id, face: 0, colors: [] }))];
    this.root.add(...this.dice);
    await throwDice(this.dice, { x0: -2.5, x1: 2.5, z0: -0.6, z1: 1.2 }, 0.5, (speed) => sound.clack(speed));
  }

  hide() {
    this.root.visible = false;
    this.dice.forEach((die) => die.remove());
    this.dice = [];
    this.root.clear();
  }
}
