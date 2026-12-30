import { ALL_COLORS, COMBOS, GILD_GOLD, MAX_FACE, NUMBER_COMBOS, TILES, comboValue, tileRules } from './catalog.js';
import { boardLines } from './grid.js';
import { project } from './project.js';

const sum = (list, f) => list.reduce((n, item) => n + f(item), 0);

// null stands for any number
const valueOf = (die) => (!die.grey && !die.changed && die.piece.wild?.includes(die.piece.face) ? null : die.value);
const LADDERS = [1, -1].flatMap((way) => [1, 2, 3, 4, 5, 6].map((from) => ({ way, from })));
const climbs = (values) => LADDERS.some(({ way, from }) => {
  const last = from + (values.length - 1) * way;
  return last >= 1 && last <= MAX_FACE && values.every((v, i) => v === null || v === from + i * way);
});
function repeats(values) {
  const known = values.filter((v) => v !== null);
  return known.every((v) => v === known[0]);
}

// Number combos of a line: dice side by side, equal or in order. No die counts in two of the same line
function numberCombos(line, { value, rules, boss }) {
  const found = [];
  for (let length = line.length; length > 0; length--) {
    for (let from = 0; from + length <= line.length; from++) {
      const dice = line.slice(from, from + length);
      if (dice.some((d) => !d?.numeric) || !dice.some((d) => d.fresh)) continue;
      // A Gemelos can enter with either of its numbers or with both
      const ways = dice.reduce((list, d) => {
        const v = valueOf(d);
        const options = d.extra === undefined ? [[v]] : [[v], [d.extra], [v, d.extra], [d.extra, v]];
        return list.flatMap((before) => options.map((o) => [...before, ...o]));
      }, [[]]).filter((v) => v.length > 1 && v.length < 5);
      const same = Math.max(0, ...ways.filter(repeats).map((v) => v.length));
      const stairs = Math.max(0, ...ways.filter((v) => v.length > 2 && climbs(v)).map((v) => v.length));
      const cells = dice.map((d) => d.cell);
      if (same) found.push({ id: ['pair', 'trio', 'quartet'][same - 2], cells });
      if (stairs) found.push({ id: stairs === 4 ? 'longStraight' : 'straight', cells, bonus: rules.straightBonus });
    }
  }
  const taken = new Set();
  return found
    .filter((c) => !(boss === 'noPairs' && c.id === 'pair'))
    .map((c) => ({ ...c, worth: value(c.id) + (c.bonus ?? 0) }))
    .sort((a, b) => b.worth - a.worth)
    .filter((c) => {
      if (c.cells.some((i) => taken.has(i))) return false;
      c.cells.forEach((i) => taken.add(i));
      return true;
    });
}

// Whether the dice can show one different colour each
function allDifferent(dice, i = 0, used = new Set()) {
  if (i === dice.length) return true;
  return dice[i].colors.some((color) => {
    if (used.has(color)) return false;
    used.add(color);
    if (allDifferent(dice, i + 1, used)) return true;
    used.delete(color);
    return false;
  });
}

function colorCombo(dice, rules) {
  if (dice.some((d) => !d?.colors.length) || !dice.some((d) => d.fresh)) return null;
  if (dice.filter((d) => d.grey && !d.brushed).length > (rules.livingGlaze ? 1 : 0)) return null;
  const shared = dice[0].colors.some((color) => dice.every((d) => d.colors.includes(color)));
  // A Gemelos is two dice here as well
  const id = shared ? 'mono' : allDifferent(dice.flatMap((d) => (d.extra === undefined ? [d] : [d, d]))) ? 'rainbow' : null;
  return id && { id, cells: dice.map((d) => d.cell) };
}

function lineColor(line, rules) {
  const whole = colorCombo(line, rules);
  if (whole || !rules.lattice) return whole;
  const threes = line.slice(2).map((_, i) => colorCombo(line.slice(i, i + 3), rules)).filter(Boolean);
  return threes.find((c) => c.id === 'mono') ?? threes[0] ?? null;
}

// The new die that Vidriera del Sultán turns into every colour: the highest one
function stainedCell(cells) {
  let best = null;
  for (const d of cells) {
    if (!d?.fresh || d.grey || !(d.numeric || d.special === 'colossus')) continue;
    if (!best || Math.max(d.value, d.extra ?? 0) > Math.max(best.value, best.extra ?? 0)) best = d;
  }
  return best?.cell ?? -1;
}

// Everything a turn scores, as a list of steps in the order they are told:
// the dice, the combos of each line, the unique dice, the panel and the tiles from left to right
export function scoreBoard(board, options = {}) {
  const { levels = {}, tiles = [], boss = null, bossColor = null, chiselled = 0 } = options;
  const { cols, rows, broken = [], mods = [] } = board;
  const rules = tileRules(tiles);
  const { cells, steps: specialSteps, broken: broke } = project(board, boss === 'eclipse' ? bossColor : null);
  const value = (id) => comboValue(id, levels[id]);
  const fresh = cells.filter((d) => d?.fresh && !d.copy);
  const own = (v) => (boss === 'balance' && v % 2 ? 0 : v);
  const steps = [];
  const combos = [];
  let gold = 0;
  let panel = false;
  let stained = -1;

  if (fresh.length) {
    if (rules.stained) {
      stained = stainedCell(cells);
      if (stained >= 0) cells[stained].colors = ALL_COLORS;
    }

    const dice = [];
    for (const d of cells) {
      if (!d || d.grey) continue;
      if (d.numeric || d.special === 'colossus') {
        const factor = (d.piece.baked?.double ? 2 : 1) * (d.fresh && mods[d.cell]?.id === 'double' ? 2 : 1);
        dice.push({ cell: d.cell, points: (own(d.value) + own(d.extra ?? 0)) * factor });
      }
      if (!d.fresh) continue;
      if (d.piece.baked?.gild) gold += GILD_GOLD;
      if (d.special === 'merchant') gold += d.value;
      if (mods[d.cell]?.id === 'gold') gold += 2;
    }
    if (dice.length) steps.push({ type: 'dice', cells: dice.map((d) => d.cell), points: sum(dice, (d) => d.points), dice });

    if (boss === 'toll') gold -= fresh.length;

    // An echo die makes each of its number or colour combos count once more
    const play = (id, line, touched) => {
      const echo = COMBOS[id].kind === 'mult' ? 'colorEcho' : NUMBER_COMBOS.includes(id) ? 'numberEcho' : null;
      const times = 1 + touched.filter((i) => cells[i].piece.baked?.[echo] && !cells[i].copy).length;
      for (let n = 0; n < times; n++) {
        const combo = { type: 'combo', id, line, cells: touched, echo: n > 0, [COMBOS[id].kind]: value(id) };
        combos.push(combo);
        steps.push(combo);
      }
    };
    for (const { id, cells: all } of boardLines(board)) {
      const line = all.map((i) => cells[i]);
      if (!line.some((d) => d?.fresh)) continue;
      const open = all.filter((i) => !broken.includes(i)).map((i) => cells[i]);
      for (const c of numberCombos(line, { value, rules, boss })) play(c.id, id, c.cells);
      // A broken cell can leave a single one in a line, and a die alone is not a line
      if (open.length < 2) continue;
      if (open.every(Boolean)) play('line', id, open.map((d) => d.cell));
      const color = boss === 'dull' ? null : lineColor(open, rules);
      if (color) play(color.id, id, color.cells);
    }
    steps.push(...specialSteps);
    const open = cells.map((_, i) => i).filter((i) => !broken.includes(i));
    panel = open.every((i) => cells[i]);
    if (panel) play('panel', 'panel', open);

    const x = { cols, rows, cells, combos, fresh: fresh.length, panel, chiselled, stained };
    for (const tile of tiles) {
      const effect = TILES[tile.id].score?.(x);
      if (!effect) continue;
      gold += effect.gold ?? 0;
      steps.push({ type: 'tile', uid: tile.uid, ...effect });
    }
  }

  const points = sum(steps, (s) => s.points ?? 0);
  const mult = steps.reduce((m, s) => (m + (s.mult ?? 0)) * (s.times ?? 1), 1);
  return {
    steps, combos, panel, gold, broken: broke, points, mult,
    total: Math.round(points * mult + 1e-9),
    // How each cell counts right now, for the scene to show it before scoring
    view: cells.map((d) => d && { value: d.value, extra: d.extra, colors: d.colors, grey: d.grey, copy: d.copy, changed: d.changed }),
  };
}
