// Memoised scorer for the bots. What a line contains comes from the engine and is kept for every level, and
// every committed turn is checked against preview().
import { COLORS, COMBOS, TILES, comboValue, tileRules } from '../core/catalog.js';
import { boardLines, neighbors, numberCombos, scoreBoard } from '../core/scoring.js';
import { random } from '../core/rng.js';

const MASK_COLORS = Array.from({ length: 16 }, (_, m) => COLORS.filter((_, i) => m & (1 << i)));
export const maskOf = (colors) => colors.reduce((m, c) => m | (1 << COLORS.indexOf(c)), 0);
// A place of a line in four bits: the number of its die and whether it is fresh, 0 when empty
const FRESH = 8;
const BROKEN = 7;
const byAscending = (a, b) => a - b;

// A piece is what the search moves around: a die of the hand, a special or a grey
export const pieceOf = (die, fresh) => ({
  uid: die.uid,
  v: die.value,
  m: die.special === 'glass' || die.id === 'glass' ? 15 : maskOf(die.colors ?? [COLORS[die.uid % 4]]),
  fresh,
  sp: die.special ?? die.id ?? null,
});

function cachePool(limit) {
  const caches = new Map();
  return (signature) => {
    const known = caches.get(signature);
    if (known) return known;
    if (caches.size >= limit) caches.delete(caches.keys().next().value);
    const cache = new Map();
    caches.set(signature, cache);
    return cache;
  };
}
const lineCache = cachePool(8);
const shapeCache = cachePool(6);

const colorIds = new Map();
function colorCombo(masks, n) {
  let key = n;
  for (let k = 0; k < n; k++) key = key * 16 + masks[k];
  let id = colorIds.get(key);
  if (id === undefined) {
    const cells = Array.from({ length: n }, (_, k) => ({ value: 1, colors: MASK_COLORS[masks[k]], used: false }));
    const { combos } = scoreBoard({ cols: n, rows: 1, cells, broken: [] });
    id = combos.find((c) => c.id === 'mono' || c.id === 'rainbow')?.id ?? null;
    colorIds.set(key, id);
  }
  return id;
}

// What the numbers of a line give whatever the combo levels are: its combos with their pips, and whether it is full
function shapeOf(key, n, rules, boss) {
  const codes = Array.from({ length: n }, (_, k) => (key >> (4 * (n - 1 - k))) & 15);
  const line = codes.map((c) => (c && c !== BROKEN ? { value: c & 7, fresh: c >= FRESH } : null));
  const pips = (list) => list.reduce((sum, d) => sum + d.value, 0);
  const dice = line.filter(Boolean);
  const open = codes.filter((c) => c !== BROKEN).length;
  return {
    numbers: numberCombos(line, { rules, boss }).map((c) => ({ id: c.id, pips: pips(c.dice) })),
    full: open > 1 && dice.length === open,
    pips: pips(dice),
  };
}

const layouts = new Map();
function layoutOf(board) {
  const key = `${board.cols}x${board.rows}:${board.broken}`;
  if (!layouts.has(key)) {
    const size = board.cols * board.rows;
    layouts.set(key, {
      size,
      cols: board.cols,
      lines: boardLines(board).map((l) => ({ row: l.id[0] === 'r', cells: l.cells, open: l.cells.filter((c) => !board.broken.includes(c)) })),
      blank: Array.from({ length: size }, (_, i) => (board.broken.includes(i) ? BROKEN : 0)),
      near: Array.from({ length: size }, (_, i) => neighbors(board, i)),
      open: Array.from({ length: size }, (_, i) => i).filter((i) => !board.broken.includes(i)),
    });
  }
  return layouts.get(key);
}

export class Scorer {
  constructor({ board, levels, tiles, boss, turn, maxTurns, gold }) {
    this.layout = layoutOf(board);
    this.tiles = tiles;
    this.turn = turn;
    this.maxTurns = maxTurns;
    this.gold = gold;
    this.panelValue = comboValue('panel', levels.panel);
    this.rules = tileRules(tiles);
    this.boss = boss;
    this.values = Object.fromEntries(Object.keys(COMBOS).map((id) => [id, comboValue(id, levels[id])]));
    const shape = `${boss === 'noPairs'}|${!!this.rules.gap}${!!this.rules.wrap}`;
    this.shapes = shapeCache(shape);
    this.cache = lineCache(`${Object.values(levels)}|${shape}`);
    this.V = new Int32Array(this.layout.size);
    this.M = new Int32Array(this.layout.size);
    this.F = new Int32Array(this.layout.size);
    this.masks = new Int32Array(5);
    this.pattern = new Int32Array(5);
    this.last = { points: 0, mult: 1, total: 0, aim: null, destroyed: null };
  }

  // Points of a line by the numbers in it, in their order
  line(key, n) {
    let entry = this.cache.get(key);
    if (entry !== undefined) return entry;
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = shapeOf(key, n, this.rules, this.boss);
      this.shapes.set(key, shape);
    }
    const { values } = this;
    let best = null; let worth = -1;
    for (const c of shape.numbers) if (values[c.id] + c.pips > worth) { worth = values[c.id] + c.pips; best = c; }
    entry = null;
    if (best || shape.full) {
      const ids = [best?.id, shape.full && 'line'].filter(Boolean);
      entry = {
        full: shape.full,
        points: (best ? values[best.id] : 0) + (shape.full ? values.line + shape.pips : best.pips),
        r: ids.map((id) => ({ id, line: 'r' })),
        c: ids.map((id) => ({ id, line: 'c' })),
      };
    }
    this.cache.set(key, entry);
    return entry;
  }

  // Colour combo of a full line. Here the order does not matter
  color(cells) {
    const n = cells.length;
    if (n < 3 || this.boss === 'dull') return null;
    const { M, masks } = this;
    for (let k = 0; k < n; k++) {
      const m = M[cells[k]];
      let j = k;
      while (j > 0 && masks[j - 1] > m) { masks[j] = masks[j - 1]; j--; }
      masks[j] = m;
    }
    return colorCombo(masks, n);
  }

  // Best total over the wild value and the mirror target, exactly what a player can choose
  score(cells) {
    let mirror = -1; let wild = -1; let odd = false;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c && c.fresh && c.sp) {
        odd = true;
        if (c.sp === 'mirror') mirror = i;
        else if (c.sp === 'wild') wild = i;
      }
    }
    if (!odd) return this.evaluate(cells, false, -1, -1, -1, 0);
    let best = -1; let aim = null; let value = 0;
    const aims = mirror < 0 ? [-1] : this.layout.near[mirror].filter((n) => cells[n]);
    if (!aims.length) aims.push(-1);
    for (const a of aims) {
      for (let v = wild < 0 ? 0 : 6; v >= (wild < 0 ? 0 : 1); v--) {
        const total = this.evaluate(cells, true, mirror, a, wild, v);
        if (total > best) { best = total; aim = a; value = v; }
      }
    }
    this.evaluate(cells, true, mirror, aim, wild, value);
    this.last.aim = aim < 0 ? null : aim;
    return best;
  }

  evaluate(cells, odd, mirror, aim, wild, wildValue) {
    const { V, M, F, layout } = this;
    const { cols, blank } = layout;
    let present = 0; let fresh = 0; let sun = -1; let volcano = -1; let tide = -1;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!c) { V[i] = 0; continue; }
      present++;
      V[i] = i === wild ? wildValue : c.v;
      M[i] = c.m;
      F[i] = c.fresh ? 1 : 0;
      if (odd && c.fresh) {
        if (c.sp === 'sun') sun = i;
        else if (c.sp === 'volcano') volcano = i;
        else if (c.sp === 'tide') tide = i;
      }
    }
    if (mirror >= 0 && aim >= 0) { V[mirror] = V[aim]; M[mirror] = M[aim]; }
    if (tide >= 0) {
      const from = tide - (tide % cols);
      for (let i = from; i < from + cols; i++) if (V[i]) F[i] = 1;
    }
    for (let i = 0; i < cells.length; i++) if (V[i] && F[i]) fresh++;

    let points = 0; let mult = 1;
    const wantCombos = this.tiles.length > 0;
    const combos = [];
    for (const { row, cells: line, open } of layout.lines) {
      let any = 0; let factor = 1; let key = 1;
      for (let k = 0; k < line.length; k++) {
        const i = line[k];
        const code = V[i] ? V[i] | (F[i] ? FRESH : 0) : blank[i];
        any |= code & FRESH;
        if (i === sun) factor = 2;
        key = key * 16 + code;
      }
      if (!any) continue;
      const entry = this.line(key, line.length);
      if (!entry) continue;
      points += entry.points * factor;
      if (wantCombos) for (const c of row ? entry.r : entry.c) combos.push(c);
      const color = entry.full ? this.color(open) : null;
      if (!color) continue;
      mult += this.values[color];
      if (wantCombos) combos.push({ id: color, line: row ? 'r' : 'c' });
    }
    const empty = layout.open.length - present;
    const panel = fresh > 0 && empty === 0;
    if (panel) points += this.panelValue;
    let destroyed = null;
    if (volcano >= 0) {
      destroyed = layout.near[volcano].filter((n) => V[n]);
      for (const n of destroyed) points += 3 * V[n];
    }
    if (fresh && wantCombos) {
      const dice = [];
      for (let i = 0; i < cells.length; i++) {
        if (V[i] && F[i]) dice.push({ value: V[i], colors: MASK_COLORS[M[i]], special: cells[i].fresh ? cells[i].sp : null, fresh: true });
      }
      const x = { combos, fresh: dice, empty, grey: present - fresh, panel, turn: this.turn, maxTurns: this.maxTurns, gold: this.gold };
      let previous = null;
      for (const tile of this.tiles) {
        const source = tile.id === 'echo' ? previous : tile;
        previous = source;
        const effect = source && TILES[source.id].score?.(x, source);
        if (!effect) continue;
        points += effect.points ?? 0;
        mult = (mult + (effect.mult ?? 0)) * (effect.times ?? 1);
      }
    }
    const { last } = this;
    last.points = points; last.mult = mult; last.destroyed = destroyed; last.aim = null;
    last.total = Math.round(points * mult + 1e-9);
    return last.total;
  }

  // Turns the board of a finished turn into the greys the next turn starts with
  settle(cells) {
    this.score(cells);
    const { V, M } = this;
    const gone = this.last.destroyed;
    return cells.map((c, i) => (c && !gone?.includes(i) ? { ...c, v: V[i], m: M[i], fresh: false } : null));
  }

  // Forecast of what the open lines may still give, sampled from the dice of the bag
  prepareForecast({ bag, seed, handSize, typical }) {
    const rng = { rng: seed };
    const samples = Array.from({ length: 16 }, () => Array.from({ length: 5 }, () => {
      const die = bag[Math.floor(random(rng) * bag.length)];
      return { v: die.faces[Math.floor(random(rng) * 6)], m: maskOf(die.colors) };
    }));
    // A player would place them in order, so each sample is also tried climbing and falling
    this.fillings = Array.from({ length: 6 }, (_, holes) => samples.map((s) => {
      const dice = s.slice(0, holes);
      const climbing = [...dice].sort((a, b) => a.v - b.v);
      return { masks: dice.map((d) => d.m), orders: [dice, climbing, [...climbing].reverse()].map((o) => o.map((d) => d.v | FRESH)) };
    }));
    this.handSize = handSize;
    this.typical = typical;
    this.potentials = new Map();
  }

  // this.pattern holds the greys of a line in their places, with their colours
  potential(key, n, holes) {
    const { pattern } = this;
    const { points: B, mult: K } = this.typical;
    const greys = [];
    for (let k = 0; k < n; k++) if (pattern[k] > BROKEN) greys.push(pattern[k] >> 3);
    const colored = greys.length + holes > 2 && this.boss !== 'dull';
    const values = this.fillings[holes].map(({ masks, orders }) => {
      let points = 0;
      for (const order of orders) {
        let line = 1; let next = 0;
        for (let k = 0; k < n; k++) line = line * 16 + (pattern[k] ? pattern[k] & 7 : order[next++]);
        points = Math.max(points, this.line(line, n)?.points ?? 0);
      }
      const color = colored && colorCombo([...greys, ...masks].sort(byAscending), greys.length + holes);
      return points * K + (color ? this.values[color] * B : 0);
    }).sort((a, b) => b - a);
    const top = values.slice(0, Math.max(3, Math.round(values.length / (2 + holes))));
    const value = top.reduce((a, b) => a + b, 0) / top.length;
    this.potentials.set(key, value);
    return value;
  }

  forecast(cells) {
    const { layout, last } = this;
    const { V, M } = this;
    const gone = last.destroyed;
    let holes = 0;
    for (const i of layout.open) if (!V[i] || gone?.includes(i)) holes++;
    if (!holes) return 0;
    let sum = 0;
    for (const { cells: line, open } of layout.lines) {
      if (open.length < 2) continue;
      let key = 1; let missing = 0;
      for (let k = 0; k < line.length; k++) {
        const i = line[k];
        const code = V[i] && !gone?.includes(i) ? V[i] | (M[i] << 3) : layout.blank[i];
        if (!code) missing++;
        this.pattern[k] = code;
        key = key * 128 + code;
      }
      if (missing) sum += this.potentials.get(key) ?? this.potential(key, line.length, missing);
    }
    const dice = this.handSize * (this.maxTurns - this.turn);
    return sum * Math.min(1, dice / holes) + (dice >= holes ? this.panelValue * this.typical.mult : 0);
  }
}

export const usefulCombos = (longest) => Object.keys(COMBOS).filter((id) => (COMBOS[id].size ?? 0) <= longest);
