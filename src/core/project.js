import { ALL_COLORS, SPECIALS } from './catalog.js';
import { neighbors } from './grid.js';

const numeric = (piece) => SPECIALS[piece.special]?.numeric !== false;
const wrap = (value) => ((((value - 1) % 6) + 6) % 6) + 1;

// Grey dice a Pico would break from this cell. The ones just played are safe, even if an eclipse has turned them grey
function pointed(board, cells, cell, way) {
  const { cols } = board;
  const row = Math.floor(cell / cols);
  const around = neighbors(board, cell);
  const cellsOf = {
    left: around.filter((i) => i === cell - 1),
    right: around.filter((i) => i === cell + 1),
    up: around.filter((i) => i === cell - cols),
    down: around.filter((i) => i === cell + cols),
    cross: around,
    row: Array.from({ length: cols }, (_, x) => row * cols + x).filter((i) => i !== cell),
  }[way];
  return cellsOf.filter((i) => cells[i]?.grey && (cells[i].copy || !cells[i].fresh));
}

// What the board looks like once the unique dice and the special cells have done their work, before scoring.
// Returns the dice as they count, and what those effects add by themselves. eclipse: colour that counts as grey
export function project(board, eclipse = null) {
  const { cols, rows, broken = [], mods = [] } = board;
  const cells = board.cells.map((piece, cell) => piece && {
    cell,
    value: piece.value,
    extra: piece.extra,
    colors: piece.colors,
    numeric: numeric(piece),
    special: piece.special ?? null,
    fresh: !piece.used,
    grey: (piece.used && !piece.baked?.eternal) || (piece.colors.includes(eclipse) && piece.colors.length < ALL_COLORS.length),
    changed: Boolean(piece.changed),
    copy: false,
    brushed: false,
    piece,
  });
  const steps = [];
  const broke = new Set();
  const add = (id, touched, effect) => steps.push({ type: 'special', id, cells: touched, ...effect });
  const at = (x, y) => (x >= 0 && x < cols && y >= 0 && y < rows ? cells[y * cols + x] : null);
  const setNumber = (die, value) => {
    if (!die?.numeric) return;
    die.value = value;
    if (die.extra !== undefined) die.extra = wrap(value + 1);
    die.changed = true;
  };
  const paint = (die, colors) => { if (die && die.special !== 'imprint') die.colors = colors; };
  const sources = cells.filter((d) => d?.special && d.fresh);

  for (const die of sources) {
    if (die.special === 'twin') die.extra = wrap(die.value + 1);
    if (die.special !== 'bud') continue;
    const holes = neighbors(board, die.cell).filter((i) => Math.abs(i - die.cell) === 1 && !cells[i] && !broken.includes(i));
    for (const i of holes) cells[i] = { ...die, cell: i, grey: true, copy: true };
    if (holes.length) add('bud', [die.cell], { points: 3 * holes.length });
  }

  mods.forEach((mod, i) => { if (mod?.id === 'glaze' && cells[i]?.fresh && !cells[i].copy) paint(cells[i], [mod.color]); });

  for (const die of sources) {
    const { cell } = die;
    // Its own face, even if another unique die has just changed its number
    const { value } = die.piece;
    const x0 = cell % cols;
    const y0 = Math.floor(cell / cols);
    if (die.special === 'matrix') for (let x = 0; x < cols; x++) setNumber(at(x, y0), value);
    if (die.special === 'steps') for (let y = 0; y < rows; y++) setNumber(at(x0, y), wrap(value + y - y0));
    if (die.special === 'invert') {
      const turned = neighbors(board, cell).filter((i) => cells[i]?.numeric);
      for (const i of turned) {
        cells[i].value = 7 - cells[i].value;
        if (cells[i].extra !== undefined) cells[i].extra = 7 - cells[i].extra;
        cells[i].changed = true;
      }
      if (turned.length) add('invert', [cell, ...turned], { points: 3 * turned.length });
    }
    if (die.special === 'glass') {
      for (const other of cells) if (other && Math.abs(Math.floor(other.cell / cols) - y0) === Math.abs((other.cell % cols) - x0)) paint(other, ALL_COLORS);
    }
    if (die.special === 'kiln') for (const i of neighbors(board, cell)) if (cells[i]) cells[i].grey = false;
    if (die.special === 'brush') {
      const [way, shade] = value.split(':');
      const line = way === 'row' ? Array.from({ length: cols }, (_, x) => at(x, y0)) : Array.from({ length: rows }, (_, y) => at(x0, y));
      for (const other of line) {
        if (!other) continue;
        paint(other, shade === 'all' ? ALL_COLORS : [shade]);
        // Grey ones too: with fresh paint they count for colour combos
        other.brushed = true;
      }
    }
  }

  for (const die of sources) {
    const { cell, value } = die;
    const around = neighbors(board, cell);
    if (die.special === 'compass') {
      const beside = around.filter((i) => cells[i]);
      if (beside.length) add('compass', [cell, ...beside], { mult: 0.1 * beside.length });
    }
    if (die.special === 'mult') add('mult', [cell], { mult: value / 100 });
    if (die.special === 'pick') {
      const targets = pointed(board, cells, cell, value);
      for (const i of targets) if (!cells[i].copy) broke.add(i);
      if (targets.length) add('pick', [cell, ...targets], { points: 25 * targets.length });
    }
    if (die.special === 'bridge') {
      const across = [[cell - 1, cell + 1], [cell - cols, cell + cols]].filter(([a, b]) =>
        around.includes(a) && around.includes(b) && cells[a]?.numeric && cells[b]?.numeric && cells[a].value === cells[b].value);
      if (across.length) {
        setNumber(die, cells[across[0][0]].value);
        add('bridge', [cell, ...across.flat()], { points: 20 * across.length });
      }
    }
  }
  return { cells, steps, broken: [...broke] };
}
