import * as THREE from 'three';
import { TILE_SLOTS } from '../core/catalog.js';
import { Die, throwDice } from './dice.js';
import { Plaque, buildCell, buildChisel, buildFrame, buildTable, shatter, vanish } from './props.js';
import { ease, moveTo, tween, wait } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const REST_POSE = turn(0, 0.25, Math.PI / 2);
const STRIKE_POSE = turn(-0.35, 0, -0.35);
const ON_BOARD = 0.74;
const BOARD_Y = 0.2;
const WIDTH = 4.8;
const PLAQUE_STEP = 0.95;
const PLAQUE_SIZE = 0.88;

export class Table {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.root.add(buildTable());
    this.board = new THREE.Group();
    this.root.add(this.board);
    stage.scene.add(this.root);

    this.dice = new Map();
    this.plaques = new Map();
    this.chisel = buildChisel();
    this.root.add(this.chisel);
    this.marks = [];
    this.selected = null;
    this.armed = null;
    this.revived = new Set();
    this.actions = {};
    this.sound = {};
    stage.onFrame.push((dt, time) => this.idle(time));
  }

  // ---- Layout ----

  // Everything is sized from the width of the screen: small boards get big dice
  measure(run) {
    const { cols, rows } = run.board;
    const scale = Math.min(1.25, WIDTH / (cols + 0.8));
    const handRows = run.handSize > 5 ? 2 : 1;
    const handStep = Math.min(1.16, WIDTH / Math.ceil(run.handSize / handRows));
    const depth = (rows / 2 + 0.35) * scale;
    const boardZ = 0.8 + depth;
    const handZ = boardZ + depth + 0.3 + handStep / 2;
    const toolZ = handZ + (handRows - 1) * handStep + handStep / 2 + 0.75;
    const middle = toolZ / 2;
    this.layout = {
      cols, rows, scale, handRows, handStep,
      die: ON_BOARD * scale, handDie: handStep * 0.8,
      dieY: BOARD_Y + (ON_BOARD / 2 - 0.12) * scale,
      plaqueZ: -middle, boardZ: boardZ - middle, handZ: handZ - middle, toolZ: toolZ - middle,
    };
    const w = WIDTH / 2;
    const z0 = this.layout.plaqueZ - 0.5;
    const z1 = this.layout.toolZ + 0.5;
    this.view = { corners: [V(-w, 0, z0), V(w, 0, z0), V(-w, 0, z1), V(w, 0, z1)], pitch: 1.1, top: 112, bottom: 122, side: 8 };
  }

  cellPoint(cell) {
    const { cols, rows, boardZ, scale, dieY } = this.layout;
    return V(((cell % cols) - (cols - 1) / 2) * scale, dieY, boardZ + (Math.floor(cell / cols) - (rows - 1) / 2) * scale);
  }

  handPoint(index, total) {
    const { handRows, handZ, handStep, handDie } = this.layout;
    const perRow = Math.ceil(total / handRows);
    const row = Math.floor(index / perRow);
    const inRow = Math.min(perRow, total - row * perRow);
    return V((index % perRow - (inRow - 1) / 2) * handStep, handDie / 2, handZ + row * handStep);
  }

  specialPoint(index) { return V(-1.95 + index * 0.9, 0.36, this.layout.toolZ); }
  plaquePoint(index, total) { return V((index - (total - 1) / 2) * PLAQUE_STEP, 0.05, this.layout.plaqueZ); }
  chiselPoint() { return V(2.25, 0.1, this.layout.toolZ + 0.1); }

  buildBoard(run) {
    this.measure(run);
    const { cols, rows } = run.board;
    this.board.clear();
    this.marks = [];
    this.board.position.set(0, BOARD_Y, this.layout.boardZ);
    this.board.scale.setScalar(this.layout.scale);
    this.board.add(buildFrame(cols, rows));
    const ring = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);
    for (let i = 0; i < cols * rows; i++) {
      const at = this.cellPoint(i);
      const cell = buildCell(run.board.broken.includes(i));
      const { scale, boardZ } = this.layout;
      cell.position.set(at.x / scale, 0, (at.z - boardZ) / scale);
      const mark = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#ffd48a', transparent: true, opacity: 0, depthWrite: false }));
      mark.position.set(at.x / scale, -0.105, (at.z - boardZ) / scale);
      this.board.add(cell, mark);
      this.marks.push(mark);
    }
  }

  // Only the bare tabletop stays while the camera is at the shop or the kiln
  clear(hidden) { this.root.children.slice(1).forEach((o) => { o.visible = !hidden; }); }

  // ---- Keeping the scene equal to the run ----

  async enter(run) {
    this.clear(false);
    for (const die of this.dice.values()) die.removeFromParent();
    this.dice.clear();
    this.select(null);
    this.buildBoard(run);
    this.syncPlaques(run, 0);
    this.syncChisel(run);
    run.board.cells.forEach((c, i) => {
      if (!c) return;
      const die = this.ensureDie(c);
      die.setUsed(c.used);
      die.scale.setScalar(this.layout.die);
      die.quaternion.copy(die.poseFor(c.special ? c.value - 1 : c.face));
      die.position.copy(this.cellPoint(i));
    });
  }

  ensureDie(source) {
    let die = this.dice.get(source.uid);
    if (!die) {
      die = new Die(source);
      this.dice.set(source.uid, die);
      this.root.add(die);
    }
    if (source.face !== undefined) die.face = source.face;
    return die;
  }

  homes(run) {
    const onBoard = new Map(run.board.cells.flatMap((c, i) => (c ? [[c.uid, { cell: i, die: c }]] : [])));
    const homes = new Map();
    for (const [uid, { cell, die }] of onBoard) homes.set(uid, { point: this.cellPoint(cell), size: this.layout.die, cell, face: die.face, source: die });
    run.hand.forEach((d, i) => {
      if (!onBoard.has(d.uid)) homes.set(d.uid, { point: this.handPoint(i, run.hand.length), size: this.layout.handDie, face: d.face, source: d });
    });
    run.specials.forEach((s, i) => {
      if (!onBoard.has(s.uid) && !s.used) homes.set(s.uid, { point: this.specialPoint(i), size: 0.7, source: { uid: s.uid, special: s.id, value: s.value } });
    });
    return homes;
  }

  settle(run, seconds = 0.28, arc = 0.25) {
    const homes = this.homes(run);
    const values = this.previewValues ?? [];
    const moves = [];
    for (const { point, size, cell, face, source } of homes.values()) {
      const die = this.ensureDie(source);
      // Mirror and wild turn to the number they are taking
      const top = die.special ? (values[cell] ?? source.value) - 1 : face;
      // The tide wakes up its grey dice before scoring, so the player sees what will count
      if (cell !== undefined) die.setUsed(source.used && !this.revived.has(cell));
      const far = die.position.distanceTo(point) > 0.02;
      moves.push(moveTo(die, { position: point, quaternion: die.poseFor(top), scale: size }, seconds, { arc: far ? arc : 0 }));
    }
    for (const [uid, die] of this.dice) {
      if (homes.has(uid)) continue;
      this.dice.delete(uid);
      moves.push(vanish(die));
    }
    return Promise.all(moves);
  }

  syncPlaques(run, seconds = 0.3) {
    const ids = new Set(run.tiles.map((t) => t.uid));
    for (const [uid, plaque] of this.plaques) if (!ids.has(uid)) { plaque.removeFromParent(); this.plaques.delete(uid); }
    run.tiles.forEach((t, i) => {
      let plaque = this.plaques.get(t.uid);
      const position = this.plaquePoint(i, run.tiles.length);
      if (!plaque) {
        plaque = new Plaque(t);
        plaque.position.copy(position);
        plaque.scale.setScalar(PLAQUE_SIZE);
        this.plaques.set(t.uid, plaque);
        this.root.add(plaque);
      }
      if (seconds) moveTo(plaque, { position }, seconds);
      else plaque.position.copy(position);
    });
  }

  syncChisel(run) {
    this.chisel.visible = run.boss !== 'stuck' && run.chiselLeft > 0;
    this.chisel.position.copy(this.chiselPoint());
    this.chisel.quaternion.copy(REST_POSE);
  }

  restChisel() { return moveTo(this.chisel, { position: this.chiselPoint(), quaternion: REST_POSE }, 0.25); }

  async deal(run) {
    const { handZ, toolZ } = this.layout;
    const fresh = run.hand.map((d) => {
      const die = this.ensureDie(d);
      die.setUsed(false);
      return die;
    });
    const area = { x0: -2.4, x1: 2.4, z0: handZ - 0.6, z1: toolZ + 0.2 };
    await throwDice(fresh, area, this.layout.handDie, (speed) => this.sound.clack?.(speed));
    await wait(0.12);
    await this.settle(run, 0.3, 0.15);
  }

  // ---- Touch ----

  select(uid) {
    this.selected = uid;
    this.disarm();
    this.markCells();
  }

  markCells(hover = -1) {
    const run = this.actions.run?.();
    const lit = run && this.selected !== null;
    this.marks.forEach((mark, i) => {
      const open = !run?.board.cells[i]?.used && !run?.board.broken.includes(i);
      mark.material.opacity = !lit || !open ? 0 : i === hover ? 0.75 : 0.22;
    });
  }

  // First touch on a grey die: the chisel waits over it. The second one strikes
  arm(cell) {
    this.select(null);
    this.armed = cell;
    const at = this.cellPoint(cell);
    this.sound.lift?.();
    moveTo(this.chisel, { position: V(at.x + 0.1, 1.15, at.z), quaternion: STRIKE_POSE }, 0.25);
  }

  disarm() {
    if (this.armed === null) return;
    this.dieAt(this.armed)?.setGlow(0);
    this.armed = null;
    this.restChisel();
  }

  idle(time) {
    if (this.armed !== null) this.dieAt(this.armed)?.setGlow(0.14 + 0.08 * Math.sin(time * 6), '#ff8a5a');
    for (const [uid, die] of this.dice) {
      if (this.selected === uid && !this.carried) die.setGlow(0.12 + 0.08 * Math.sin(time * 6));
      else if (die.userData.hinted && this.selected !== uid) die.setGlow(0);
      die.userData.hinted = this.selected === uid;
    }
  }

  nearestCell(point, reach = 0.75 * this.layout.scale) {
    let best = -1;
    let least = reach;
    this.marks.forEach((_, i) => {
      const at = this.cellPoint(i);
      const d = Math.hypot(at.x - point.x, at.z - point.z);
      if (d < least) { least = d; best = i; }
    });
    return best;
  }

  carry(object, x, y, height) {
    // Held a little ahead of the finger so the finger does not hide it
    const point = this.stage.toPlane(x, y - 34, height);
    if (point) object.position.lerp(point, 0.6);
    return point;
  }

  targets() {
    const { run: getRun, place, pickUp, chisel, mirror, showTile, showSpecial, moveTile } = this.actions;
    const run = getRun();
    const list = [];
    for (const [uid, { point, source }] of this.homes(run)) {
      if (source.used) continue;
      const die = this.dice.get(uid);
      const cell = run.board.cells.findIndex((c) => c?.uid === uid);
      list.push({
        point, reach: 0.5 * this.layout.scale,
        tap: () => {
          if (cell >= 0 && this.selected !== null && this.selected !== uid) return place(this.selected, cell);
          if (cell >= 0 && die.special === 'mirror' && mirror(cell)) return undefined;
          if (cell >= 0) return pickUp(uid);
          const again = this.selected === uid;
          this.select(again ? null : uid);
          if (die.special && !again) showSpecial(uid, point);
          return undefined;
        },
        drag: {
          start: () => {
            this.carried = die;
            die.userData.move = null;
            die.setGlow(0);
            this.select(uid);
            this.sound.lift?.();
          },
          move: (x, y) => {
            const at = this.carry(die, x, y, 0.95);
            if (at) this.markCells(this.nearestCell(at));
          },
          end: (x, y, cancelled) => {
            const at = this.stage.toPlane(x, y - 34, 0.95);
            const to = cancelled || !at ? -1 : this.nearestCell(at);
            this.carried = null;
            this.select(null);
            if (to >= 0) place(uid, to);
            else if (cell >= 0) pickUp(uid);
            else this.settle(run);
          },
        },
      });
    }
    run.board.cells.forEach((c, i) => {
      if (c && !c.used) return;
      list.push({
        point: this.cellPoint(i), reach: 0.5 * this.layout.scale,
        tap: () => {
          if (c) return chisel(i);
          if (this.selected !== null) return place(this.selected, i);
          return this.disarm();
        },
      });
    });
    if (this.chisel.visible && this.armed === null) {
      list.push({ point: this.chiselPoint().add(V(-0.7, 0, 0)), reach: 0.75, tap: () => this.actions.explainChisel(this.chiselPoint().add(V(-0.7, 0, 0))) });
    }
    run.tiles.forEach((t, i) => list.push(plaqueTarget(this, run, t, i, showTile, moveTile)));
    return list;
  }

  // ---- Moments ----

  async strike(run, cell) {
    const at = this.cellPoint(cell);
    this.armed = null;
    this.chisel.visible = true;
    await moveTo(this.chisel, { position: V(at.x + 0.1, 1.5, at.z), quaternion: STRIKE_POSE }, 0.14);
    await moveTo(this.chisel, { position: V(at.x, 0.62, at.z) }, 0.09, { curve: ease.in });
    this.sound.crack?.();
    const [uid, die] = [...this.dice].find(([, d]) => d.position.distanceTo(at) < 0.2) ?? [];
    if (die) { die.removeFromParent(); this.dice.delete(uid); }
    shatter(this.root, at);
    await moveTo(this.chisel, { position: V(at.x + 0.2, 1.3, at.z) }, 0.18);
    await this.restChisel();
    this.syncChisel(run);
  }

  dieAt(cell) {
    const at = this.cellPoint(cell);
    return [...this.dice.values()].find((d) => Math.hypot(d.position.x - at.x, d.position.z - at.z) < 0.25);
  }

  liftDice(cells, seconds = 0.34) {
    const dice = cells.map((c) => this.dieAt(c)).filter(Boolean);
    const y = this.layout.dieY;
    return tween(seconds, (k) => {
      const s = Math.sin(k * Math.PI);
      for (const die of dice) {
        die.position.y = y + s * 0.26;
        die.setGlow(s * 0.14);
      }
    }, ease.linear);
  }

  async erupt(cells) {
    this.sound.crack?.();
    await Promise.all(cells.map((c) => {
      const die = this.dieAt(c);
      if (!die) return null;
      this.dice.delete(die.uid);
      die.removeFromParent();
      return shatter(this.root, this.cellPoint(c), ['#8d8880', '#3a2c26', '#d9622b']);
    }));
  }

  fire(run) {
    this.revived = new Set();
    run.board.cells.forEach((c) => {
      const die = c && this.dice.get(c.uid);
      if (!die || !c.used) return;
      die.setUsed(true);
    });
  }
}

export function plaqueTarget(view, run, tile, index, show, move) {
  const plaque = view.plaques.get(tile.uid);
  const home = view.plaquePoint(index, run.tiles.length);
  return {
    point: home, reach: 0.52,
    tap: () => show(tile.uid, home),
    drag: {
      start: () => { plaque.userData.move = null; },
      move: (x, y) => view.carry(plaque, x, y, home.y + 0.5),
      end: (x, y) => {
        const at = view.stage.toPlane(x, y - 34, home.y + 0.5);
        const order = run.tiles.map((_, i) => Math.abs(view.plaquePoint(i, run.tiles.length).x - (at?.x ?? home.x)));
        move(tile.uid, order.indexOf(Math.min(...order)));
      },
    },
  };
}
