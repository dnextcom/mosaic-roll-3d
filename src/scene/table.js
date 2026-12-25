import * as THREE from 'three';
import { ALL_COLORS, levelRules } from '../core/catalog.js';
import { isGrey } from '../core/run.js';
import { Die, throwDice } from './dice.js';
import { still } from './painter.js';
import { Plaque, buildCell, buildChisel, buildFrame, buildTable, fuse, scrap, shatter, vanish } from './props.js';
import { SLOT, Terrace } from './terrace.js';
import { ease, loop, moveTo, tween, wait } from './tween.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const REST_POSE = turn(0, 0.25, Math.PI / 2);
const STRIKE_POSE = turn(-0.35, 0, -0.35);
const ASLEEP = turn(Math.PI, 0, 0);
const AWAKE = new THREE.Quaternion();
const ON_BOARD = 0.74;
const BOARD_Y = 0.2;
const WIDTH = 4.8;
const PLAQUE_SIZE = 0.88;
const MARK = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);

export class Table {
  constructor(stage) {
    this.stage = stage;
    // The tabletop is always there. The root holds what is on it
    stage.scene.add(still(buildTable()));
    this.root = new THREE.Group();
    this.board = new THREE.Group();
    this.root.add(this.board);
    stage.scene.add(this.root);

    this.dice = new Map();
    this.ghosts = new Map();
    this.plaques = new Map();
    // One for each use left. The last one is the next to strike
    this.chisels = [];
    this.marks = [];
    this.selected = null;
    this.armed = null;
    this.broken = [];
    // How every die on the board counts right now, as told by the rules
    this.counted = null;
    // Where the tutorial wants the next die, and which one
    this.guide = null;
    this.actions = {};
    this.sound = {};
    stage.onFrame.push((dt, time) => this.idle(time));
    stage.glows.push(() => this.root.visible && (this.selected !== null || this.armed !== null || this.guide !== null));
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
      slots: levelRules(run.difficulty).tiles,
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
    return V((index % perRow - (inRow - 1) / 2) * handStep, handDie / 2 + 0.02, handZ + row * handStep);
  }

  specialPoint(index) { return V(-1.95 + index * 0.95, 0.43, this.layout.toolZ); }
  plaquePoint(index) { return V((index - (this.layout.slots - 1) / 2) * SLOT, 0.055, this.layout.plaqueZ); }
  chiselPoint(index = 0) { return V(2.25 - index * 0.05, 0.12, this.layout.toolZ + 0.24 - index * 0.24); }
  get chisel() { return this.chisels[this.chisels.length - 1] ?? null; }

  buildBoard(run) {
    this.measure(run);
    if (!this.terrace) {
      this.terrace = new Terrace();
      this.root.add(this.terrace.root);
    }
    this.terrace.lay(this.layout, levelRules(run.difficulty));
    const { cols, rows } = run.board;
    const { scale, boardZ } = this.layout;
    this.board.clear();
    this.kinds = null;
    this.board.position.set(0, BOARD_Y, boardZ);
    this.board.scale.setScalar(scale);
    this.frame = buildFrame(cols, rows);
    this.marks = Array.from({ length: cols * rows }, (_, i) => {
      const at = this.cellPoint(i);
      const mark = this.marker();
      mark.position.set(at.x / scale, -0.105, (at.z - boardZ) / scale);
      mark.visible = false;
      this.board.add(mark);
      return mark;
    });
    this.syncCells(run);
  }

  marker() {
    return new THREE.Mesh(MARK, new THREE.MeshBasicMaterial({ color: '#ffd48a', transparent: true, opacity: 0, depthWrite: false }));
  }

  // Special cells can appear in the middle of a round
  syncCells(run) {
    const { broken, mods } = run.board;
    this.broken = [...broken];
    const kinds = JSON.stringify([broken, mods]);
    if (this.kinds === kinds) return;
    this.kinds = kinds;
    const loose = new THREE.Group().add(this.frame);
    this.marks.forEach((mark, i) => {
      const cell = buildCell({ broken: broken.includes(i), mod: mods[i] });
      cell.position.set(mark.position.x, 0, mark.position.z);
      loose.add(cell);
    });
    scrap(this.whole);
    this.whole = still(fuse(loose));
    this.board.add(this.whole);
    loop.wake();
  }

  // Takes the new board apart and leaves its pieces where they were on the old one
  shrink(run, { cols, rows }, old) {
    const { scale, boardZ } = this.layout;
    const wide = cols / run.board.cols;
    const deep = rows / run.board.rows;
    this.growing = new THREE.Group();
    this.whole.visible = false;
    this.pieces = [];
    for (const piece of [...buildFrame(run.board.cols, run.board.rows).children]) {
      const to = piece.position.clone();
      const sideways = Math.abs(Math.sin(piece.rotation.y)) > 0.5;
      // Only what goes along a side has to be stretched with it. Corners stand on both
      const corner = Math.abs(to.x) === run.board.cols / 2 && Math.abs(to.z) === run.board.rows / 2;
      this.pieces.push({ object: piece, from: V(to.x * wide, 0, to.z * deep), to, stretch: corner ? 1 : sideways ? deep : wide });
      this.growing.add(piece);
    }
    this.marks.forEach((mark, i) => {
      const x = i % run.board.cols;
      const y = Math.floor(i / run.board.cols);
      const cell = buildCell({ broken: run.board.broken.includes(i), mod: run.board.mods[i] });
      const to = V(mark.position.x, 0, mark.position.z);
      const fresh = x >= cols || y >= rows;
      this.pieces.push({ object: cell, to, fresh, from: fresh ? to.clone().add(V(0, 3.4, 0)) : V(x - (cols - 1) / 2, 0, y - (rows - 1) / 2) });
      cell.visible = !fresh;
      this.growing.add(cell);
    });
    this.growing.userData = { scale: old.scale / scale, z: (old.boardZ - boardZ) / scale };
    this.board.add(this.growing);
    this.stretch(0);
  }

  stretch(k) {
    const { scale, z } = this.growing.userData;
    this.growing.scale.setScalar(scale + (1 - scale) * k);
    this.growing.position.z = z * (1 - k);
    for (const { object, from, to, stretch = 1, fresh } of this.pieces) {
      if (fresh) continue;
      object.position.lerpVectors(from, to, k);
      object.scale.x = stretch + (1 - stretch) * k;
    }
  }

  // The frame gives way and the new cells drop into the room it leaves
  async grow() {
    if (!this.growing) return;
    this.sound.wood?.();
    await tween(0.75, (k) => this.stretch(k), ease.inOut);
    await Promise.all(this.pieces.filter((p) => p.fresh).map(async ({ object, from, to }, i) => {
      await wait(i * 0.09);
      object.visible = true;
      object.position.copy(from);
      await moveTo(object, { position: to }, 0.3, { curve: ease.in });
      this.sound.clack?.(8);
      // It gives a little when it lands
      await tween(0.16, (k) => { object.position.y = 0.07 * Math.sin(k * Math.PI); }, ease.linear);
    }));
    this.growing.removeFromParent();
    this.growing = null;
    this.whole.visible = true;
    loop.wake();
  }

  clear(hidden) {
    this.root.visible = !hidden;
    loop.wake();
  }

  // ---- Keeping the scene equal to the run ----

  // before: the board of the round before, when this one is bigger. It is still like that until grow()
  async enter(run, before = null) {
    this.clear(false);
    for (const die of this.dice.values()) die.remove();
    this.dice.clear();
    this.select(null);
    this.growing?.removeFromParent();
    this.growing = null;
    const old = before && this.layout;
    this.buildBoard(run);
    if (old) this.shrink(run, before, old);
    this.syncPlaques(run, 0);
    this.syncChisels(run);
    this.syncGhosts();
    run.board.cells.forEach((c, i) => {
      if (!c) return;
      const die = this.ensureDie(c);
      this.dress(run, die, c, i);
      die.scale.setScalar(this.layout.die);
      die.quaternion.copy(die.poseFor());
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
    return die;
  }

  // Unique dice change others as soon as they are placed, so the player sees what will count
  dress(run, die, source, cell) {
    const view = this.counted?.[cell] ?? null;
    // An eclipse shows from the hand
    const dark = run.boss === 'eclipse' && !die.special && source.colors.includes(run.bossColor) && source.colors.length < ALL_COLORS.length;
    die.wear(source, { view, grey: view ? view.grey : dark || isGrey(source) });
  }

  homes(run) {
    const onBoard = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
    const homes = new Map();
    run.board.cells.forEach((c, cell) => { if (c) homes.set(c.uid, { point: this.cellPoint(cell), size: this.layout.die, cell, source: c }); });
    run.hand.forEach((d, i) => {
      if (!onBoard.has(d.uid)) homes.set(d.uid, { point: this.handPoint(i, run.hand.length), size: this.layout.handDie, source: d });
    });
    run.specials.forEach((s, i) => {
      if (!onBoard.has(s.uid) && !s.used) homes.set(s.uid, { point: this.specialPoint(i), size: 0.78, source: { uid: s.uid, special: s.id, face: s.face, value: s.value, colors: [] } });
    });
    return homes;
  }

  settle(run, seconds = 0.28, arc = 0.25) {
    const homes = this.homes(run);
    const moves = [];
    for (const { point, size, cell, source } of homes.values()) {
      const die = this.ensureDie(source);
      this.dress(run, die, source, cell);
      const far = die.position.distanceTo(point) > 0.02;
      moves.push(moveTo(die, { position: point, quaternion: die.poseFor(), scale: size }, seconds, { arc: far ? arc : 0 }));
    }
    for (const [uid, die] of this.dice) {
      if (homes.has(uid)) continue;
      this.dice.delete(uid);
      moves.push(vanish(die));
    }
    this.syncGhosts();
    return Promise.all(moves);
  }

  // The copies a Brote will leave, see-through until they score
  syncGhosts() {
    const copies = new Map((this.counted ?? []).flatMap((v, i) => (v?.copy ? [[i, v]] : [])));
    for (const [cell, ghost] of this.ghosts) if (!copies.has(cell)) { ghost.remove(); this.ghosts.delete(cell); }
    for (const [cell, view] of copies) {
      const source = { uid: -1 - cell, special: 'bud', face: 0, value: view.value, colors: [] };
      if (!this.ghosts.has(cell)) {
        const ghost = new Die(source);
        ghost.setGhost();
        this.ghosts.set(cell, ghost);
        this.root.add(ghost);
      }
      const ghost = this.ghosts.get(cell);
      ghost.wear(source, { view, grey: true });
      ghost.scale.setScalar(this.layout.die);
      ghost.quaternion.copy(ghost.poseFor());
      ghost.position.copy(this.cellPoint(cell));
    }
  }

  syncPlaques(run, seconds = 0.3) {
    const ids = new Set(run.tiles.map((t) => t.uid));
    for (const [uid, plaque] of this.plaques) if (!ids.has(uid)) { plaque.removeFromParent(); this.plaques.delete(uid); }
    run.tiles.forEach((t, i) => {
      let plaque = this.plaques.get(t.uid);
      const position = this.plaquePoint(i);
      const quaternion = run.asleep?.includes(t.uid) ? ASLEEP : AWAKE;
      if (!plaque) {
        plaque = new Plaque(t);
        plaque.position.copy(position);
        plaque.scale.setScalar(PLAQUE_SIZE);
        this.plaques.set(t.uid, plaque);
        this.root.add(plaque);
      }
      const turned = plaque.quaternion.angleTo(quaternion) > 0.1;
      if (seconds) moveTo(plaque, { position, quaternion }, turned ? 0.45 : seconds, { arc: turned ? 0.7 : 0 });
      else { plaque.position.copy(position); plaque.quaternion.copy(quaternion); }
    });
  }

  syncChisels(run) {
    const count = run.boss === 'stuck' ? 0 : run.chiselLeft;
    while (this.chisels.length > count) this.chisels.pop().removeFromParent();
    while (this.chisels.length < count) {
      const chisel = new THREE.Group().add(buildChisel());
      this.chisels.push(chisel);
      this.root.add(chisel);
    }
    this.chisels.forEach((chisel, i) => {
      chisel.position.copy(this.chiselPoint(i));
      chisel.quaternion.copy(REST_POSE);
    });
  }

  restChisel() { return moveTo(this.chisel, { position: this.chiselPoint(this.chisels.length - 1), quaternion: REST_POSE }, 0.25); }

  async deal(run) {
    const { handZ, toolZ } = this.layout;
    const fresh = run.hand.map((d) => {
      const die = this.ensureDie(d);
      this.dress(run, die, d);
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
      mark.material.opacity = this.guide ? (i === this.guide.cell && open ? 0.7 : 0) : !lit || !open ? 0 : i === hover ? 0.75 : 0.22;
      mark.visible = mark.material.opacity > 0;
    });
    loop.wake();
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
      const lit = this.selected === uid || (this.guide?.uid === uid && this.armed === null);
      if (lit && !this.carried) die.setGlow(0.12 + 0.08 * Math.sin(time * 6));
      else if (die.userData.hinted && !lit) die.setGlow(0);
      die.userData.hinted = lit;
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
    const { run: getRun, place, pickUp, chisel, explain, showCell, showTile, showDie, moveTile } = this.actions;
    const run = getRun();
    const list = [];
    for (const [uid, { point, source, cell }] of this.homes(run)) {
      if (source.used) continue;
      const die = this.dice.get(uid);
      list.push({
        point, reach: 0.5 * this.layout.scale,
        tap: () => {
          if (cell !== undefined && this.selected !== null && this.selected !== uid) return place(this.selected, cell);
          if (cell !== undefined) return pickUp(uid);
          return this.select(this.selected === uid ? null : uid);
        },
        info: () => showDie(source, point),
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
            else if (cell !== undefined) pickUp(uid);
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
          if (c) return isGrey(c) ? chisel(i) : showDie(c, this.cellPoint(i));
          if (this.selected !== null) return place(this.selected, i);
          this.disarm();
          return run.board.mods[i] && showCell(run.board.mods[i], this.cellPoint(i));
        },
        info: () => (c ? showDie(c, this.cellPoint(i)) : run.board.mods[i] && showCell(run.board.mods[i], this.cellPoint(i))),
      });
    });
    if (this.chisel && this.armed === null) {
      list.push({ point: this.chiselPoint().add(V(-0.7, 0, 0)), reach: 0.75, tap: () => explain('chisel') });
    }
    run.tiles.forEach((t, i) => list.push(plaqueTarget(this, run, t, i, showTile, moveTile)));
    return list;
  }

  // ---- Moments ----

  async strike(run, cell) {
    const at = this.cellPoint(cell);
    this.armed = null;
    const { chisel } = this;
    await moveTo(chisel, { position: V(at.x + 0.1, 1.5, at.z), quaternion: STRIKE_POSE }, 0.14);
    await moveTo(chisel, { position: V(at.x, 0.62, at.z) }, 0.09, { curve: ease.in });
    this.crush([cell]);
    await moveTo(chisel, { position: V(at.x + 0.2, 1.3, at.z) }, 0.18);
    await moveTo(chisel, { scale: 0.001 }, 0.18);
    this.syncChisels(run);
  }

  dieAt(cell) {
    const at = this.cellPoint(cell);
    return this.ghosts.get(cell) ?? [...this.dice.values()].find((d) => Math.hypot(d.position.x - at.x, d.position.z - at.z) < 0.25);
  }

  liftDice(cells, seconds = 0.34, height = 0.26) {
    const dice = [...new Set(cells)].map((c) => this.dieAt(c)).filter(Boolean);
    const y = this.layout.dieY;
    return tween(seconds, (k) => {
      const s = Math.sin(k * Math.PI);
      for (const die of dice) {
        die.position.y = y + s * height;
        die.setGlow(s * 0.14);
      }
    }, ease.linear);
  }

  crush(cells) {
    if (!cells.length) return null;
    this.sound.crack?.();
    return Promise.all(cells.map((c) => {
      const die = this.dieAt(c);
      if (!die) return null;
      this.dice.delete(die.uid);
      die.remove();
      return shatter(this.root, this.cellPoint(c));
    }));
  }

  // After scoring: the dice are fired, and some may have left a special cell behind
  fire(run) {
    this.counted = null;
    const cracks = run.board.broken.filter((i) => !this.broken.includes(i));
    if (cracks.length) this.sound.crack?.();
    for (const i of cracks) shatter(this.root, this.cellPoint(i), ['#e6dcc6', '#b0684a', '#d9ceb6']);
    this.syncCells(run);
    run.board.cells.forEach((c, i) => { if (c) this.dress(run, this.ensureDie(c), c, i); });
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
