import { COLORS, COMBOS, TILES, comboValue, tileRules } from './catalog.js';

export function neighbors({ cols, rows }, i) {
  const x = i % cols;
  const y = Math.floor(i / cols);
  return [
    x > 0 && i - 1,
    x < cols - 1 && i + 1,
    y > 0 && i - cols,
    y < rows - 1 && i + cols,
  ].filter((n) => n !== false);
}

export function boardLines({ cols, rows }) {
  const lines = [];
  for (let y = 0; y < rows; y++) lines.push({ id: `r${y}`, cells: Array.from({ length: cols }, (_, x) => y * cols + x) });
  for (let x = 0; x < cols; x++) lines.push({ id: `c${x}`, cells: Array.from({ length: rows }, (_, y) => y * cols + x) });
  return lines;
}

const sum = (list, f) => list.reduce((n, item) => n + f(item), 0);

// How many of the wanted colours the dice can show at once, one colour per die
function canCover(dice, wanted) {
  const taken = new Map();
  const assign = (color, seen) => dice.some((d, i) => {
    if (seen.has(i) || !d.colors.includes(color)) return false;
    seen.add(i);
    if (taken.has(i) && !assign(taken.get(i), seen)) return false;
    taken.set(i, color);
    return true;
  });
  return wanted.filter((color) => assign(color, new Set())).length;
}

function straights(dice, rules) {
  const byValue = new Map();
  for (const d of dice) {
    const known = byValue.get(d.value);
    if (!known || (!known.fresh && d.fresh)) byValue.set(d.value, d);
  }
  const values = [...byValue.keys()].sort((a, b) => a - b);
  // Faces above 6 come from the kiln and never take part in the wrap
  const low = values.filter((v) => v <= 6);
  const sequences = [values];
  if (rules.wrap && byValue.has(6) && byValue.has(1)) sequences.push([...low, ...low.map((v) => v + 6)]);
  const runs = [];
  for (const starts of sequences) {
    for (let i = 0; i < starts.length; i++) {
      const run = [starts[i]];
      let gap = rules.gap ? 1 : 0;
      for (let j = i + 1; j < starts.length; j++) {
        const step = starts[j] - run[run.length - 1];
        if (step === 2 && gap) gap--;
        else if (step !== 1) break;
        run.push(starts[j]);
      }
      const members = [...new Set(run.map((v) => byValue.get(starts === values ? v : ((v - 1) % 6) + 1)))];
      if (members.length >= 3) runs.push(members);
    }
  }
  return runs;
}

export function numberCombos(dice, { rules, boss }) {
  const groups = [...new Set(dice.map((d) => d.value))]
    .map((v) => dice.filter((d) => d.value === v))
    .filter((g) => g.length > 1)
    .sort((a, b) => b.length - a.length);
  const found = groups.map((g) => ({ id: ['pair', 'trio', 'poker', 'five'][Math.min(g.length, 5) - 2], dice: g }));
  if (groups.length > 1) {
    found.push({ id: groups[0].length > 2 ? 'full' : 'twoPair', dice: [...groups[0], ...groups[1]] });
  }
  for (const members of straights(dice, rules)) {
    found.push({ id: members.length > 3 ? 'longStraight' : 'straight', dice: members });
  }
  return found.filter((c) => c.dice.some((d) => d.fresh) && !(boss === 'noPairs' && c.id === 'pair'));
}

function resolveDice(board, wildValues) {
  const dice = board.cells.map((cell, i) => cell && {
    cell: i,
    value: wildValues.get(i) ?? cell.value,
    colors: cell.special === 'glass' ? COLORS : cell.colors,
    fresh: !cell.used,
    special: cell.used ? null : cell.special,
  });
  for (const d of dice) {
    if (!d || board.cells[d.cell].special !== 'mirror' || d.special === null) continue;
    const source = dice[board.cells[d.cell].aim];
    if (source && board.cells[source.cell].special !== 'mirror') {
      d.value = source.value;
      d.colors = source.colors;
    }
  }
  for (const d of dice) {
    if (d?.special !== 'tide') continue;
    const row = Math.floor(d.cell / board.cols);
    for (const other of dice) if (other && Math.floor(other.cell / board.cols) === row) other.fresh = true;
  }
  return dice;
}

function evaluate(board, options, wildValues) {
  const { levels = {}, tiles = [], boss = null, turn = 1, maxTurns = 3, gold = 0 } = options;
  const rules = tileRules(tiles);
  const dice = resolveDice(board, wildValues);
  const broken = new Set(board.broken);
  const value = (id) => comboValue(id, levels[id]);
  const suns = dice.filter((d) => d?.special === 'sun').map((d) => d.cell);

  const lines = [];
  for (const { id, cells } of boardLines(board)) {
    const open = cells.filter((c) => !broken.has(c));
    const present = open.map((c) => dice[c]).filter(Boolean);
    if (!present.some((d) => d.fresh)) continue;

    const combos = [];
    const scoring = new Set();
    const push = (combo, members) => {
      combos.push({ id: combo, line: id, kind: COMBOS[combo].kind, value: value(combo), cells: members.map((d) => d.cell) });
      members.forEach((d) => scoring.add(d));
    };

    const best = numberCombos(present, { rules, boss })
      .map((c) => ({ ...c, worth: value(c.id) + sum(c.dice, (d) => d.value) }))
      .sort((a, b) => b.worth - a.worth)[0];
    if (best) push(best.id, best.dice);

    if (present.length === open.length && open.length > 1) {
      push('line', present);
      if (open.length > 2 && boss !== 'dull') {
        const shared = COLORS.some((c) => present.every((d) => d.colors.includes(c)));
        if (shared) push('mono', present);
        else if (canCover(present, COLORS) >= Math.min(present.length, COLORS.length)) push('rainbow', present);
      }
    }
    if (!combos.length) continue;

    const pips = sum([...scoring], (d) => d.value);
    const factor = 2 ** suns.filter((s) => cells.includes(s)).length;
    lines.push({
      id,
      cells: [...scoring].map((d) => d.cell),
      combos,
      factor,
      points: (sum(combos, (c) => (c.kind === 'points' ? c.value : 0)) + pips) * factor,
      mult: sum(combos, (c) => (c.kind === 'mult' ? c.value : 0)),
    });
  }

  const present = dice.filter(Boolean);
  const freshDice = present.filter((d) => d.fresh);
  const empty = board.cells.length - broken.size - present.length;
  const panel = freshDice.length > 0 && empty === 0;

  const destroyed = new Set();
  for (const d of dice) {
    if (d?.special === 'volcano') neighbors(board, d.cell).forEach((n) => dice[n] && destroyed.add(n));
  }
  const eruption = 3 * sum([...destroyed], (n) => dice[n].value);

  let points = sum(lines, (l) => l.points) + (panel ? value('panel') : 0) + eruption;
  let mult = 1 + sum(lines, (l) => l.mult);

  const combos = lines.flatMap((l) => l.combos);
  const context = { combos, fresh: freshDice, empty, grey: present.length - freshDice.length, panel, turn, maxTurns, gold };
  const tileEvents = [];
  if (freshDice.length) {
    let previous = null;
    for (const tile of tiles) {
      const source = tile.id === 'echo' ? previous : tile;
      previous = source;
      const effect = source && TILES[source.id].score?.(context, source);
      if (!effect) continue;
      points += effect.points ?? 0;
      mult = (mult + (effect.mult ?? 0)) * (effect.times ?? 1);
      tileEvents.push({ uid: tile.uid, ...effect });
    }
  }

  return {
    lines, combos, context, panel, panelValue: panel ? value('panel') : 0, eruption, destroyed: [...destroyed],
    tileEvents, points, mult, total: Math.round(points * mult + 1e-9),
    values: dice.map((d) => d && d.value),
  };
}

export function scoreBoard(board, options = {}) {
  const wilds = board.cells.flatMap((c, i) => (c?.special === 'wild' && !c.used ? [i] : []));
  let tries = [new Map()];
  for (const cell of wilds) {
    tries = tries.flatMap((t) => [6, 5, 4, 3, 2, 1].map((v) => new Map(t).set(cell, v)));
  }
  return tries.map((t) => evaluate(board, options, t)).reduce((a, b) => (b.total > a.total ? b : a));
}
