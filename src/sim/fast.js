// The rules of core/project.js and core/scoring.js written over flat arrays, for the bots to search with.
// test/balance.test.js compares both on thousands of random boards, and every turn a bot plays is checked again
import { ALL_COLORS, COMBOS, GILD_GOLD, MAX_FACE, SPECIALS, TILES, comboValue, tileRules } from '../core/catalog.js';
import { boardLines, neighbors } from '../core/grid.js';

// What a die is, in bits. PRESENT is always on, so zero is an empty cell
const PRESENT = 1;
export const NUMERIC = 2;
export const FRESH = 4;
export const GREY = 8;
export const COPY = 16;
const CHANGED = 32;
const WILD = 64;
const DOUBLE = 128;
const GILD = 256;
const NUMBER_ECHO = 512;
const COLOR_ECHO = 1024;
export const ETERNAL = 2048;
const COLOSSUS = 4096;
const MERCHANT = 8192;
export const IMPRINT = 16384;

export const EVERY_COLOR = (1 << ALL_COLORS.length) - 1;
const maskOf = (colors) => colors.reduce((m, c) => m | (1 << ALL_COLORS.indexOf(c)), 0);
const [SAFFRON, EMERALD, CLAY] = ['saffron', 'emerald', 'clay'].map((c) => maskOf([c]));
const wrap = (value) => ((((value - 1) % 6) + 6) % 6) + 1;
const bitCount = (bits) => { let n = 0; for (let b = bits; b; b &= b - 1) n++; return n; };

const SPECIAL_IDS = [null, ...Object.keys(SPECIALS)];
const [BUD, MATRIX, GLASS, STEPS, KILN, COMPASS, INVERT, BRIDGE, AUREATE, PICK, BRUSH] =
  ['bud', 'matrix', 'glass', 'steps', 'kiln', 'compass', 'invert', 'bridge', 'mult', 'pick', 'brush'].map((id) => SPECIAL_IDS.indexOf(id));
const TILE_IDS = Object.keys(TILES);
const [
  MIDAS, ACES, SIXES, FOURFOLD, LOW_RELIEF, COLONNADE, ACANTHUS, DOUBLE_PAIR, CORNERS, GLAZED_STEPS, SUN, GARDEN, LIVING_CLAY,
  FRIEZE, PRISM, MORTAR, BASALT, SYMMETRY, CHISEL_DUST, ACE_SQUARE, ALHAMBRA, FILIGREE, STAINED_GLASS, NASRID_STAR,
] = [
  'midas', 'aces', 'sixes', 'fourfold', 'lowRelief', 'colonnade', 'acanthus', 'doublePair', 'corners', 'glazedSteps', 'saffron', 'emerald', 'terracotta',
  'frieze', 'prism', 'mortar', 'basalt', 'symmetry', 'chiselDust', 'aceSquare', 'alhambra', 'filigree', 'stainedGlass', 'nasridStar',
].map((id) => TILE_IDS.indexOf(id));

// How a die counts for number combos, in four bits: its number (7 is any) and 8 more when it is new.
// A Gemelos does not fit and is marked with TWIN
const ANY = 7;
const TWIN = 8;
function codeOf(v, x, s) {
  if (!(s & NUMERIC)) return 0;
  if (x) return TWIN;
  return ((s & (WILD | GREY | CHANGED)) === WILD ? ANY : v) | (s & FRESH ? 8 : 0);
}

// Every piece is made here, so that all of them have the same shape in memory.
// way: where a Pico points or a Brocha paints. shade: the colours of a Brocha
const WAYS = ['left', 'right', 'up', 'down', 'cross', 'row', 'col'];
const [LEFT, RIGHT, UP, DOWN, CROSS, ROW] = WAYS.map((_, i) => i);
const makePiece = (uid, v, x, m, s, sp, face, way, shade) => ({ uid, v, x, m, s, c: codeOf(v, x, s), sp, face, way, shade });

// The piece the search moves around: a die of the hand, a unique die or one already on the board
export function pieceOf(die) {
  const sp = SPECIAL_IDS.indexOf(die.special ?? null);
  const baked = die.baked ?? {};
  let s = PRESENT;
  if (SPECIALS[die.special]?.numeric !== false) s |= NUMERIC;
  if (!die.used) s |= FRESH;
  else if (!baked.eternal) s |= GREY;
  if (die.changed) s |= CHANGED;
  if (die.wild?.includes(die.face)) s |= WILD;
  if (baked.double) s |= DOUBLE;
  if (baked.gild) s |= GILD;
  if (baked.numberEcho) s |= NUMBER_ECHO;
  if (baked.colorEcho) s |= COLOR_ECHO;
  if (baked.eternal) s |= ETERNAL;
  if (die.special === 'colossus') s |= COLOSSUS;
  if (die.special === 'merchant') s |= MERCHANT;
  if (die.special === 'imprint') s |= IMPRINT;
  const v = typeof die.value === 'number' ? die.value : 0;
  const x = die.special === 'twin' ? die.extra ?? wrap(v + 1) : 0;
  const [way, shade] = typeof die.value === 'string' ? die.value.split(':') : [];
  return makePiece(die.uid, v, x, maskOf(die.colors), s, sp, die.value, WAYS.indexOf(way), shade === 'all' ? EVERY_COLOR : maskOf(shade ? [shade] : []));
}
export const specialPiece = ({ uid, id, value }) =>
  pieceOf({ uid, special: id, value, colors: id === 'imprint' ? [] : ALL_COLORS, used: false });

// ---- Lines ----

const layouts = new Map();
function layoutOf({ cols, rows, broken }) {
  const key = `${cols}x${rows}:${broken}`;
  let layout = layouts.get(key);
  if (layout) return layout;
  const size = cols * rows;
  const bits = (cells) => cells.reduce((m, i) => m | (1 << i), 0);
  const cells = Array.from({ length: size }, (_, i) => i);
  layout = {
    size, cols, rows,
    broken: bits(broken),
    open: cells.filter((i) => !broken.includes(i)),
    corners: [...new Set([0, cols - 1, size - cols, size - 1])],
    near: cells.map((i) => neighbors({ cols, rows }, i)),
    nearBits: cells.map((i) => bits(neighbors({ cols, rows }, i))),
    diagonals: cells.map((i) => cells.filter((o) => Math.abs((o % cols) - (i % cols)) === Math.abs(Math.floor(o / cols) - Math.floor(i / cols)))),
    lines: boardLines({ cols, rows }).map(({ id, cells: line }) => {
      const open = line.filter((i) => !broken.includes(i));
      return {
        row: id[0] === 'r', cells: line, n: line.length, open,
        bits: bits(line), openBits: bits(open),
        // Cells of a combo by its part of the line
        parts: Array.from({ length: 16 }, (_, part) => bits(line.slice(part >> 2, (part >> 2) + (part & 3) + 1))),
        // Three in a row, for Celosía de tres
        threes: open.length > 3 ? open.slice(2).map((_, i) => open.slice(i, i + 3)) : [],
      };
    }),
  };
  layout.openBits = bits(layout.open);
  layouts.set(key, layout);
  return layout;
}

const NUMBERS = ['pair', 'trio', 'quartet', 'straight', 'longStraight'];
const PAIR = 1;
const STRAIGHT = 4;

// Any number fits a wild die. Both take the values one by one, as f(k)
function repeats(f, length) {
  let known = ANY;
  for (let k = 0; k < length; k++) {
    const v = f(k);
    if (v === ANY) continue;
    if (known !== ANY && v !== known) return false;
    known = v;
  }
  return true;
}
function climbs(f, length) {
  for (let way = -1; way <= 1; way += 2) {
    let from = 0;
    let fits = true;
    for (let k = 0; k < length && fits; k++) {
      const v = f(k);
      if (v === ANY) continue;
      if (!from) from = v - k * way; else if (v !== from + k * way) fits = false;
      const last = from + (length - 1) * way;
      if (from < 1 || from > MAX_FACE || last < 1 || last > MAX_FACE) fits = false;
    }
    if (fits) return true;
  }
  return false;
}

// Every way to read some dice as numbers, where a Gemelos can be either of its two or both
const readings = (dice) => dice.reduce((list, d) => {
  const options = d.x ? [[d.v], [d.x], [d.v, d.x], [d.x, d.v]] : [[d.v]];
  return list.flatMap((before) => options.map((o) => [...before, ...o]));
}, [[]]);

// Every number combo a line has, one after another without choosing. A die is { v, x, fresh } or null
function listCombos(dice) {
  const n = dice.length;
  const found = [];
  for (let length = n; length > 0; length--) {
    for (let from = 0; from + length <= n; from++) {
      let whole = true;
      let fresh = false;
      let twin = false;
      for (let k = from; k < from + length; k++) {
        if (!dice[k]) { whole = false; break; }
        fresh ||= dice[k].fresh;
        twin ||= dice[k].x > 0;
      }
      if (!whole || !fresh) continue;
      let same = 0;
      let stairs = 0;
      if (twin) {
        for (const list of readings(dice.slice(from, from + length))) {
          const read = (k) => list[k];
          if (list.length < 2 || list.length > 4) continue;
          if (list.length > same && repeats(read, list.length)) same = list.length;
          if (list.length > 2 && list.length > stairs && climbs(read, list.length)) stairs = list.length;
        }
      } else if (length > 1 && length < 5) {
        const read = (k) => dice[from + k].v;
        if (repeats(read, length)) same = length;
        if (length > 2 && climbs(read, length)) stairs = length;
      }
      const places = ((1 << length) - 1) << from;
      const where = ((length - 1) << 3) | (from << 5);
      if (same) found.push({ id: same - 1, places, packed: (same - 1) | where });
      if (stairs) found.push({ id: stairs + 1, places, packed: (stairs + 1) | where });
    }
  }
  return found;
}

// The combos a line pays, packed in seven bits each: the combo, how many dice it has and its first place.
// The best ones go first and no die counts in two. No line of five holds more than two
function chooseCombos(found, worth, noPairs) {
  let packed = 0;
  let taken = 0;
  for (let shift = 0; ; shift += 7) {
    let best = null;
    for (const c of found) if (!(c.places & taken) && !(noPairs && c.id === PAIR) && (!best || worth[c.id] > worth[best.id])) best = c;
    if (!best) return packed;
    taken |= best.places;
    packed |= best.packed << shift;
  }
}

// What a line has does not change with the levels, so it is kept for good
const lists = [0, 1, 2, 3, 4, 5].map(() => new Map());
function listOf(key, n) {
  let found = lists[n].get(key);
  if (!found) {
    const codes = Array.from({ length: n }, (_, k) => (key >> (4 * (n - 1 - k))) & 15);
    found = listCombos(codes.map((c) => (c ? { v: c & 7, x: 0, fresh: c > 8 } : null)));
    lists[n].set(key, found);
  }
  return found;
}
const twinLists = new Map();
function listOfTwins(key, dice) {
  let found = twinLists.get(key);
  if (!found) {
    if (twinLists.size > 2e5) twinLists.clear();
    twinLists.set(key, found = listCombos(dice()));
  }
  return found;
}

// Which combos win depends on the order of their worth, not on the worth itself, so the tables outlive the levels.
// One table per length of line, indexed by the codes of its dice
const UNKNOWN = 0xffff;
const tables = new Map();
function tablesFor(worth, noPairs) {
  const key = `${worth.map((w) => worth.filter((o) => o > w).length)}${noPairs}`;
  if (!tables.has(key)) {
    if (tables.size >= 40) tables.delete(tables.keys().next().value);
    tables.set(key, { byLength: [], fives: new Map(), twins: new Map() });
  }
  return tables.get(key);
}

// Whether every die can show a different colour
export function distinct(masks, n) {
  let used = 0;
  let several = 0;
  for (let k = 0; k < n; k++) {
    const m = masks[k];
    if (m & (m - 1)) { several++; continue; }
    if (used & m) return false;
    used |= m;
  }
  return !several || (n <= ALL_COLORS.length && match(masks, n, 0, used));
}
function match(masks, n, k, used) {
  while (k < n && !(masks[k] & (masks[k] - 1))) k++;
  if (k >= n) return true;
  for (let free = masks[k] & ~used; free; free &= free - 1) if (match(masks, n, k + 1, used | (free & -free))) return true;
  return false;
}

export class Scorer {
  constructor({ board, levels, tiles, boss, bossColor }) {
    const layout = layoutOf(board);
    this.layout = layout;
    this.mods = board.mods;
    this.rules = tileRules(tiles);
    this.tiles = tiles.map((t) => TILE_IDS.indexOf(t.id));
    this.dull = boss === 'dull';
    this.noPairs = boss === 'noPairs';
    this.balance = boss === 'balance';
    this.toll = boss === 'toll';
    this.eclipse = boss === 'eclipse' ? maskOf([bossColor]) : 0;
    this.value = Object.fromEntries(Object.keys(COMBOS).map((id) => [id, comboValue(id, levels[id])]));
    this.worth = [0, ...NUMBERS.map((id) => this.value[id])];
    const rank = this.worth.map((w, id) => w + (id >= STRAIGHT ? this.rules.straightBonus ?? 0 : 0));
    this.rank = rank;
    this.table = tablesFor(rank, this.noPairs);
    const { byLength } = this.table;
    for (const { n } of layout.lines) if (n < 5) byLength[n] ??= new Uint16Array(16 ** n).fill(UNKNOWN);
    this.living = Boolean(this.rules.livingGlaze);
    this.lattice = Boolean(this.rules.lattice);
    this.stains = Boolean(this.rules.stained);
    this.lineValue = this.value.line;
    this.monoValue = this.value.mono;
    this.rainbowValue = this.value.rainbow;
    this.panelValue = this.value.panel;
    const { size } = layout;
    this.doubled = 0;
    this.golden = 0;
    this.glazed = 0;
    this.glazes = new Int32Array(size);
    board.mods.forEach((mod, i) => {
      if (mod?.id === 'double') this.doubled |= 1 << i;
      if (mod?.id === 'gold') this.golden |= 1 << i;
      if (mod?.id === 'glaze') { this.glazed++; this.glazes[i] = maskOf([mod.color]); }
    });
    this.V = new Int32Array(size);
    this.X = new Int32Array(size);
    this.M = new Int32Array(size);
    this.S = new Int32Array(size);
    this.C = new Int32Array(size);
    this.sources = new Int32Array(size);
    this.masks = new Int32Array(10);
    this.points = 0;
    this.mult = 1;
    this.gold = 0;
    this.total = 0;
    this.panel = false;
    this.broke = 0;
    this.dice = 0;
  }

  // The combos of a line with a Gemelos in it
  twins(line) {
    const { V, X, S } = this;
    const read = (i) => ((S[i] & (WILD | GREY | CHANGED)) === WILD ? ANY : V[i]);
    let key = line.n;
    for (const i of line.cells) {
      const kind = !(S[i] & NUMERIC) ? 0 : !X[i] ? read(i) : (X[i] === wrap(V[i] + 1) ? 7 : 13) + V[i];
      key = key * 64 + kind + (kind && S[i] & FRESH ? 32 : 0);
    }
    let packed = this.table.twins.get(key);
    if (packed === undefined) {
      const dice = () => line.cells.map((i) => (S[i] & NUMERIC ? { v: read(i), x: X[i], fresh: Boolean(S[i] & FRESH) } : null));
      packed = chooseCombos(listOfTwins(key, dice), this.rank, this.noPairs);
      this.table.twins.set(key, packed);
    }
    return packed;
  }

  number(line) {
    const { C } = this;
    const { cells, n } = line;
    let key = 0;
    for (let k = 0; k < n; k++) {
      const code = C[cells[k]];
      if (code === TWIN) return this.twins(line);
      key = (key << 4) | code;
    }
    return this.combos(key, n);
  }

  // key has the codes of the dice, four bits each. A table for lines of five would be too big
  combos(key, n) {
    if (n === 5) {
      let known = this.table.fives.get(key);
      if (known === undefined) this.table.fives.set(key, known = chooseCombos(listOf(key, n), this.rank, this.noPairs));
      return known;
    }
    const table = this.table.byLength[n];
    let packed = table[key];
    if (packed === UNKNOWN) table[key] = packed = chooseCombos(listOf(key, n), this.rank, this.noPairs);
    return packed;
  }

  // 0 nothing, 1 one colour, 2 all different
  color(cells) {
    const { M, S, X, masks } = this;
    let shared = EVERY_COLOR;
    let state = 0;
    let n = 0;
    let greys = this.living ? 1 : 0;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      const m = M[i];
      if (!S[i] || !m) return 0;
      state |= S[i];
      if (S[i] & GREY && greys-- === 0) return 0;
      shared &= m;
      masks[n++] = m;
      if (X[i]) masks[n++] = m;
    }
    if (!(state & FRESH)) return 0;
    if (shared) return 1;
    return distinct(masks, n) ? 2 : 0;
  }

  // Writes a number on a die, and the next one if it is a Gemelos
  write(i, value) {
    const { S, V, X } = this;
    if (!(S[i] & NUMERIC)) return;
    V[i] = value;
    if (X[i]) X[i] = value === 6 ? 1 : value + 1;
    S[i] |= CHANGED;
  }

  sameNumber(a, b) {
    const { S, V } = this;
    return (S[a] & S[b] & NUMERIC) !== 0 && V[a] === V[b];
  }

  // What the unique dice do to the board, in the same order as the game
  project(cells, odd) {
    const { V, X, M, S, sources, layout } = this;
    const { cols, rows, near, size, broken } = layout;
    let points = 0;
    let mult = 0;
    for (let k = 0; k < odd; k++) {
      const cell = sources[k];
      if (cells[cell].sp !== BUD) continue;
      const beside = near[cell];
      for (let n = 0; n < beside.length; n++) {
        const i = beside[n];
        if (S[i] || broken & (1 << i) || (i !== cell - 1 && i !== cell + 1)) continue;
        V[i] = cells[cell].v; X[i] = 0; M[i] = EVERY_COLOR; S[i] = PRESENT | NUMERIC | FRESH | GREY | COPY;
        points += 3;
      }
    }
    for (let k = 0; k < odd; k++) {
      const cell = sources[k];
      const die = cells[cell];
      const { sp, v } = die;
      const x0 = cell % cols;
      const row = cell - x0;
      const beside = near[cell];
      if (sp === MATRIX) for (let i = row; i < row + cols; i++) this.write(i, v);
      else if (sp === STEPS) for (let i = x0, value = wrap(v - row / cols); i < size; i += cols, value = value === 6 ? 1 : value + 1) this.write(i, value);
      else if (sp === INVERT) {
        for (let n = 0; n < beside.length; n++) {
          const i = beside[n];
          if (!(S[i] & NUMERIC)) continue;
          V[i] = 7 - V[i];
          if (X[i]) X[i] = 7 - X[i];
          S[i] |= CHANGED;
          points += 3;
        }
      } else if (sp === GLASS) {
        const diagonals = layout.diagonals[cell];
        for (let n = 0; n < diagonals.length; n++) if (S[diagonals[n]] && !(S[diagonals[n]] & IMPRINT)) M[diagonals[n]] = EVERY_COLOR;
      } else if (sp === KILN) for (let n = 0; n < beside.length; n++) S[beside[n]] &= ~GREY;
      else if (sp === BRUSH) {
        const across = die.way === ROW;
        for (let n = 0, i = across ? row : x0; n < (across ? cols : rows); n++, i += across ? 1 : cols) {
          if (S[i] && !(S[i] & (GREY | IMPRINT))) M[i] = die.shade;
        }
      }
    }
    for (let k = 0; k < odd; k++) {
      const cell = sources[k];
      const { sp, v, way } = cells[cell];
      if (sp === COMPASS) {
        const beside = near[cell];
        for (let n = 0; n < beside.length; n++) if (S[beside[n]]) mult += 0.1;
      } else if (sp === AUREATE) mult += v / 100;
      else if (sp === PICK) {
        let aim = layout.nearBits[cell];
        if (way === ROW) aim = (((1 << cols) - 1) << (cell - (cell % cols))) & ~(1 << cell);
        else if (way !== CROSS) aim &= 1 << (cell + (way === LEFT ? -1 : way === RIGHT ? 1 : way === UP ? -cols : cols));
        for (let i = 0; i < size; i++) {
          if (!(aim & (1 << i)) || !(S[i] & GREY) || (S[i] & (FRESH | COPY)) === FRESH) continue;
          points += 15;
          if (!(S[i] & COPY)) this.broke |= 1 << i;
        }
      } else if (sp === BRIDGE) {
        const x = cell % cols;
        const across = x > 0 && x < cols - 1 && this.sameNumber(cell - 1, cell + 1);
        const down = cell >= cols && cell < size - cols && this.sameNumber(cell - cols, cell + cols);
        if (!across && !down) continue;
        this.write(cell, V[across ? cell - 1 : cell - cols]);
        points += (across ? 12 : 0) + (down ? 12 : 0);
        mult += (across ? 0.15 : 0) + (down ? 0.15 : 0);
      }
    }
    this.points = points;
    this.mult = mult;
  }

  // The total of a turn. cells holds pieces or null, one per cell
  score(cells, chiselled = 0) {
    const { V, X, M, S, C, sources, worth, doubled, golden, layout, living, lattice, dull, eclipse, balance } = this;
    const { size, lines, openBits } = layout;
    let fresh = 0;
    let odd = 0;
    let traits = 0;
    for (let i = 0; i < size; i++) {
      const c = cells[i];
      if (c === null) { S[i] = 0; C[i] = 0; V[i] = 0; X[i] = 0; M[i] = 0; continue; }
      const dark = eclipse && c.m & eclipse && c.m !== EVERY_COLOR;
      const s = dark ? c.s | GREY : c.s;
      V[i] = c.v; X[i] = c.x; M[i] = c.m; S[i] = s; C[i] = dark ? codeOf(c.v, c.x, s) : c.c;
      traits |= s;
      if (s & FRESH) { fresh++; if (c.sp) sources[odd++] = i; }
    }
    this.points = 0; this.mult = 0; this.gold = 0; this.panel = false; this.broke = 0; this.total = 0;
    if (!fresh) { this.mult = 1; return 0; }

    if (this.glazed) for (let i = 0; i < size; i++) if (this.glazes[i] && S[i] & FRESH && !(S[i] & IMPRINT)) M[i] = this.glazes[i];
    if (odd) {
      this.project(cells, odd);
      for (let i = 0; i < size; i++) C[i] = codeOf(V[i], X[i], S[i]);
    }
    let { points } = this;
    let gold = 0;
    let present = 0;
    let freshBits = 0;
    let greyBits = 0;
    let stained = -1;
    let highest = 0;
    for (let i = 0; i < size; i++) {
      const s = S[i];
      if (!s) continue;
      const bit = 1 << i;
      present |= bit;
      if (s & FRESH) freshBits |= bit;
      if (s & GREY) { greyBits |= bit; continue; }
      if (s & (NUMERIC | COLOSSUS)) {
        const own = balance ? (V[i] & 1 ? 0 : V[i]) + (X[i] & 1 ? 0 : X[i]) : V[i] + X[i];
        points += own * (s & DOUBLE ? 2 : 1) * (doubled & bit && s & FRESH ? 2 : 1);
        const top = V[i] > X[i] ? V[i] : X[i];
        if (s & FRESH && top > highest) { highest = top; stained = i; }
      }
      if (!(s & FRESH)) continue;
      if (s & GILD) gold += GILD_GOLD;
      if (s & MERCHANT) gold += V[i];
      if (golden & bit) gold += 2;
    }
    if (this.toll) gold -= fresh;
    if (this.stains) { if (stained >= 0) M[stained] = EVERY_COLOR; } else stained = -1;

    // Combos of every line with a new die
    let numberEchoes = 0;
    let colorEchoes = 0;
    if (traits & (NUMBER_ECHO | COLOR_ECHO)) {
      for (let i = 0; i < size; i++) {
        if (S[i] & COPY || !S[i]) continue;
        if (S[i] & NUMBER_ECHO) numberEchoes |= 1 << i;
        if (S[i] & COLOR_ECHO) colorEchoes |= 1 << i;
      }
    }
    let mult = 1;
    let numbers = 0; let columns = 0; let columnsTimes = 0; let pairs = 0; let straights = 0; let straightTimes = 0;
    let colors = 0; let monoTimes = 0; let rainbowTimes = 0; let withStained = 0; let mended = 0;
    for (let l = 0; l < lines.length; l++) {
      const line = lines[l];
      if (!(freshBits & line.bits)) continue;
      for (let packed = this.number(line); packed; packed >>= 7) {
        const id = packed & 7;
        const dice = line.parts[(packed >> 3) & 15];
        const times = numberEchoes ? 1 + bitCount(numberEchoes & dice) : 1;
        points += worth[id] * times;
        numbers++;
        if (!line.row) { columns++; columnsTimes += times; }
        if (id === PAIR) pairs++;
        else if (id >= STRAIGHT) { straights++; straightTimes += times; }
        mended |= dice;
      }
      if (line.open.length < 2) continue;
      const full = (present & line.openBits) === line.openBits;
      if (full) points += this.lineValue;
      if (dull) continue;
      let color = full && (living || !(greyBits & line.openBits)) ? this.color(line.open) : 0;
      let dice = line.openBits;
      if (!color && lattice) {
        for (const three of line.threes) {
          const found = this.color(three);
          if (!found || (color && found !== 1)) continue;
          color = found;
          dice = (1 << three[0]) | (1 << three[1]) | (1 << three[2]);
          if (found === 1) break;
        }
      }
      if (!color) continue;
      const times = colorEchoes ? 1 + bitCount(colorEchoes & dice) : 1;
      mult += (color === 1 ? this.monoValue : this.rainbowValue) * times;
      colors++;
      if (color === 1) monoTimes += times; else rainbowTimes += times;
      if (stained >= 0 && dice & (1 << stained)) withStained++;
    }
    mult += this.mult;
    const panel = (present & openBits) === openBits;
    if (panel) points += this.panelValue;

    const { tiles } = this;
    for (let t = 0; t < tiles.length; t++) {
      switch (tiles[t]) {
        case MIDAS: points += 6 * chiselled; break;
        case ACES: points += 5 * this.count(1, 1); break;
        case SIXES: points += 4 * this.count(6, 6); break;
        case FOURFOLD: if (fresh >= 4) { points += 12; mult += 0.15; } break;
        case LOW_RELIEF: mult += 0.1 * this.count(1, 3); break;
        case COLONNADE: points += 6 * columnsTimes; mult += 0.08 * columns; break;
        case ACANTHUS: points += 18 * straightTimes; break;
        case DOUBLE_PAIR: if (pairs > 1) points += 10 * pairs; break;
        case CORNERS: {
          let n = 0;
          for (const i of layout.corners) if (S[i] && !(S[i] & GREY)) n++;
          points += 5 * n; mult += 0.07 * n;
          break;
        }
        case GLAZED_STEPS: mult += 0.15 * straights; break;
        case SUN: points += 4 * this.painted(SAFFRON); if (this.dice >= 3) gold += 2; break;
        case GARDEN: { const n = this.painted(EMERALD); points += 2 * n; mult += 0.12 * n; break; }
        case LIVING_CLAY: {
          points += 6 * this.painted(CLAY);
          let n = 0;
          for (let i = 0; i < size; i++) {
            if (S[i] && !(S[i] & GREY) && M[i] & CLAY && greyBits & layout.nearBits[i]) n += X[i] ? 2 : 1;
          }
          points += 4 * n; mult += 0.08 * n;
          break;
        }
        case FRIEZE: mult += 0.25 * monoTimes; break;
        case PRISM: mult += 0.15 * rainbowTimes; break;
        case MORTAR: for (let i = 0; i < size; i++) if (mended & greyBits & (1 << i)) points += 2 * V[i]; break;
        case BASALT: mult += 0.08 * bitCount(greyBits); break;
        case SYMMETRY: if (pairs > 1) mult += 0.15 + 0.15 * pairs; break;
        case CHISEL_DUST: mult += 0.22 * chiselled; break;
        case ACE_SQUARE: { const n = this.aceSquares(); if (n) { points += 25 * n; mult *= 1.5 ** n; } break; }
        case ALHAMBRA: if (panel) mult *= 1.75; break;
        case FILIGREE: if (this.allLow()) mult *= 2; break;
        case STAINED_GLASS: mult += 0.2 * withStained; break;
        case NASRID_STAR: if (numbers && colors) mult *= 1.3; break;
        default:
      }
    }
    this.points = points;
    this.mult = mult;
    this.gold = gold;
    this.panel = panel;
    this.total = Math.round(points * mult + 1e-9);
    return this.total;
  }

  // Numbers between two values among the dice that are not grey
  count(low, high) {
    const { V, X, S } = this;
    let n = 0;
    for (let i = 0; i < S.length; i++) {
      if ((S[i] & (NUMERIC | GREY)) !== NUMERIC) continue;
      if (V[i] >= low && V[i] <= high) n++;
      if (X[i] >= low && X[i] <= high && X[i]) n++;
    }
    return n;
  }

  // Dice of a colour that are not grey, where a Gemelos is two. Leaves in this.dice how many pieces they are
  painted(mask) {
    const { X, M, S } = this;
    let n = 0;
    this.dice = 0;
    for (let i = 0; i < S.length; i++) {
      if (!S[i] || S[i] & GREY || !(M[i] & mask)) continue;
      this.dice++;
      n += X[i] ? 2 : 1;
    }
    return n;
  }

  aceSquares() {
    const { V, X, S } = this;
    const { cols, size } = this.layout;
    let aces = 0;
    let fresh = 0;
    for (let i = 0; i < size; i++) {
      if (S[i] & NUMERIC && (V[i] === 1 || X[i] === 1)) aces |= 1 << i;
      if (S[i] & FRESH) fresh |= 1 << i;
    }
    let n = 0;
    for (let i = 0; i < size - cols; i++) {
      if (i % cols === cols - 1) continue;
      const square = (3 << i) | (3 << (i + cols));
      if ((aces & square) === square && fresh & square) n++;
    }
    return n;
  }

  allLow() {
    const { V, X, S } = this;
    for (let i = 0; i < S.length; i++) if (S[i] && (V[i] < 1 || V[i] > 3 || X[i] > 3)) return false;
    return true;
  }

  // The board that the next turn starts with, once these cells have been scored
  settle(cells) {
    const { V, X, S, broke, mods } = this;
    let marks = mods;
    const next = cells.map((c, i) => {
      if (!c || broke & (1 << i)) return null;
      const fresh = c.s & FRESH;
      if (fresh && c.s & IMPRINT) {
        const [id, color] = c.face.split(':');
        if (marks === mods) marks = [...mods];
        marks[i] = color ? { id, color } : { id };
        return null;
      }
      if (fresh && mods[i]?.id === 'fragile' && !(c.s & ETERNAL)) return null;
      const changed = S[i] & CHANGED;
      if (!fresh && !changed) return c;
      const s = (c.s & ~FRESH) | (c.s & ETERNAL ? 0 : GREY) | changed;
      return makePiece(c.uid, changed ? V[i] : c.v, X[i], c.m, s, c.sp, c.face, c.way, c.shade);
    });
    return { cells: next, mods: marks };
  }
}
