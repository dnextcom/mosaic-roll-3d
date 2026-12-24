import {
  BOSSES, COLORS, COMBOS, ENDLESS_GROWTH, FINAL_ROUND, GOLD, MAX_FACE, MIN_BAG, RARITY, ROUNDS_PER_STAGE,
  SPECIALS, SPECIAL_SLOTS, STAGES, STOKE, TARGETS, TILES, TILE_SLOTS, TURNS, comboPrice, tileRules,
} from './catalog.js';
import { pick, pickWeighted, random, shuffle } from './rng.js';
import { neighbors, scoreBoard } from './scoring.js';

const newDie = (run, color, faces = [1, 2, 3, 4, 5, 6]) => ({ uid: run.nextUid++, faces, colors: [color] });
const stageOf = (round) => Math.min(STAGES.length - 1, Math.floor((round - 1) / ROUNDS_PER_STAGE));
export const targetFor = (round) => TARGETS[round - 1]
  ?? Math.round((TARGETS[TARGETS.length - 1] * ENDLESS_GROWTH ** (round - TARGETS.length)) / 50) * 50;

const bossTarget = (round, boss) => Math.round((targetFor(round) * (BOSSES[boss]?.ease ?? 1)) / 5) * 5;
export function nextTarget(run) {
  const round = run.round + 1;
  return bossTarget(round, round % ROUNDS_PER_STAGE === 0 ? run.nextBoss : null);
}

export function createRun(seed) {
  const run = {
    seed, rng: seed | 0, nextUid: 1, phase: 'play', round: 0, best: 0,
    gold: GOLD.start, bag: [], specials: [], tiles: [], levels: {}, uses: {}, chisel: 1,
    boss: null, nextBoss: null, shop: null, grew: false,
  };
  for (const id of Object.keys(COMBOS)) { run.levels[id] = 1; run.uses[id] = 0; }
  for (let i = 0; i < 3; i++) for (const color of COLORS) run.bag.push(newDie(run, color));
  startRound(run);
  return run;
}

function startRound(run) {
  run.round++;
  const stage = stageOf(run.round);
  const { cols, rows, hand } = STAGES[stage];
  run.grew = run.round > 1 && stage !== stageOf(run.round - 1);
  // A bigger panel needs more dice to fill it
  if (run.grew) for (const color of COLORS) run.bag.push(newDie(run, color));

  if ((run.round - 1) % ROUNDS_PER_STAGE === 0) {
    run.nextBoss = pick(run, Object.keys(BOSSES).filter((id) => id !== run.nextBoss));
  }
  run.boss = run.round % ROUNDS_PER_STAGE === 0 ? run.nextBoss : null;

  run.board = { cols, rows, cells: Array(cols * rows).fill(null), broken: [] };
  if (run.boss === 'broken') run.board.broken = [Math.floor(random(run) * cols * rows)];
  run.phase = 'play';
  run.score = 0;
  run.turn = 1;
  run.target = bossTarget(run.round, run.boss);
  run.maxTurns = TURNS - (run.boss === 'short' ? 1 : 0);
  run.chiselLeft = run.chisel;
  run.handSize = hand;
  run.shop = null;
  run.specials.forEach((s) => { s.used = false; });
  run.pile = shuffle(run, run.bag.map((d) => d.uid));
  deal(run);
}

function roll(run, uid) {
  const { faces, colors } = run.bag.find((d) => d.uid === uid);
  const face = Math.floor(random(run) * 6);
  return { uid, face, value: faces[face], faces: [...faces], colors: [...colors] };
}

function deal(run) {
  const drawn = run.pile.splice(0, run.handSize);
  if (drawn.length < run.handSize) {
    const busy = new Set([...drawn, ...run.board.cells.filter(Boolean).map((c) => c.uid)]);
    run.pile = shuffle(run, run.bag.map((d) => d.uid).filter((uid) => !busy.has(uid)));
    drawn.push(...run.pile.splice(0, run.handSize - drawn.length));
  }
  run.hand = drawn.map((uid) => roll(run, uid));
  run.specials.forEach((s) => { s.value = 1 + Math.floor(random(run) * 6); });
  run.rerolls = tileRules(run.tiles).reroll ?? 0;
}

export function reroll(run) {
  if (run.phase !== 'play' || !run.rerolls) return false;
  run.rerolls--;
  const placed = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
  run.hand = run.hand.map((d) => (placed.has(d.uid) ? d : roll(run, d.uid)));
  return true;
}

const cellOf = (run, uid) => run.board.cells.findIndex((c) => c && !c.used && c.uid === uid);

function toCell(run, uid) {
  const die = run.hand.find((d) => d.uid === uid);
  if (die) return { ...die, used: false };
  const special = run.specials.find((s) => s.uid === uid && !s.used);
  if (!special) return null;
  return { uid, special: special.id, value: special.value, colors: special.id === 'glass' ? [...COLORS] : [COLORS[uid % 4]], used: false };
}

export function place(run, uid, cell) {
  const { cells, broken } = run.board;
  if (run.phase !== 'play' || !(cell in cells) || broken.includes(cell) || cells[cell]?.used) return false;
  const from = cellOf(run, uid);
  const die = from >= 0 ? cells[from] : toCell(run, uid);
  if (!die) return false;
  if (from >= 0) cells[from] = cells[cell];
  cells[cell] = die;
  aimMirrors(run);
  return true;
}

export function pickUp(run, uid) {
  const from = cellOf(run, uid);
  if (run.phase !== 'play' || from < 0) return false;
  run.board.cells[from] = null;
  aimMirrors(run);
  return true;
}

const mirrorTargets = (run, cell) => neighbors(run.board, cell)
  .filter((n) => run.board.cells[n] && run.board.cells[n].special !== 'mirror');

function aimMirrors(run) {
  run.board.cells.forEach((c, i) => {
    if (c?.special !== 'mirror' || c.used) return;
    const targets = mirrorTargets(run, i);
    if (!targets.includes(c.aim)) c.aim = targets[0] ?? null;
  });
}

export function turnMirror(run, cell) {
  const die = run.board.cells[cell];
  if (die?.special !== 'mirror' || die.used) return false;
  const targets = mirrorTargets(run, cell);
  if (targets.length < 2) return false;
  die.aim = targets[(targets.indexOf(die.aim) + 1) % targets.length];
  return true;
}

export function preview(run) {
  const { board, levels, tiles, boss, turn, maxTurns, gold } = run;
  return scoreBoard(board, { levels, tiles, boss, turn, maxTurns, gold });
}

export function endTurn(run) {
  if (run.phase !== 'play') return null;
  const result = preview(run);
  const { cells } = run.board;

  run.score += result.total;
  run.best = Math.max(run.best, result.total);
  result.combos.forEach((c) => { run.uses[c.id]++; });
  if (result.panel) run.uses.panel++;
  run.tiles.forEach((t) => TILES[t.id].onScore?.(result.context, t));

  cells.forEach((c, i) => {
    if (!c || c.used) return;
    c.value = result.values[i];
    const copied = c.special === 'mirror' && cells[c.aim];
    if (copied && copied.special !== 'mirror') c.colors = [...copied.colors];
    c.used = true;
    const special = run.specials.find((s) => s.uid === c.uid);
    if (special) special.used = true;
  });
  result.destroyed.forEach((i) => { cells[i] = null; });

  if (run.score >= run.target) winRound(run);
  else if (run.turn >= run.maxTurns) run.phase = 'lost';
  else {
    run.turn++;
    deal(run);
  }
  return result;
}

function winRound(run) {
  const base = run.boss ? GOLD.boss : GOLD.round;
  const extra = run.tiles.map((t) => ({ uid: t.uid, gold: TILES[t.id].gold?.(run) ?? 0 })).filter((e) => e.gold);
  run.income = { base, extra };
  run.gold += base + extra.reduce((n, e) => n + e.gold, 0);
  run.tiles.forEach((t) => TILES[t.id].onRound?.(t));
  run.phase = run.round === FINAL_ROUND ? 'won' : 'shop';
  openShop(run);
}

export function keepPlaying(run) {
  if (run.phase !== 'won') return false;
  run.phase = 'shop';
  return true;
}

export function nextRound(run) {
  if (run.phase !== 'shop') return false;
  startRound(run);
  return true;
}

export function chisel(run, cell) {
  if (run.phase !== 'play' || run.boss === 'stuck' || !run.chiselLeft || !run.board.cells[cell]?.used) return false;
  run.chiselLeft--;
  run.board.cells[cell] = null;
  aimMirrors(run);
  run.tiles.forEach((t) => TILES[t.id].onChisel?.(t));
  return true;
}

// ---- Shop ----

function openShop(run) {
  run.shop = { refreshPrice: 2, baked: 0 };
  stockShop(run);
}

function stockShop(run) {
  const owned = new Set(run.tiles.map((t) => t.id));
  const tiles = [];
  for (let i = 0; i < 3; i++) {
    const free = Object.keys(TILES).filter((id) => !owned.has(id));
    const id = pickWeighted(run, free, (t) => RARITY[TILES[t].rarity].weight);
    owned.add(id);
    tiles.push({ id, price: RARITY[TILES[id].rarity].price, sold: false });
  }
  const { cols, rows } = STAGES[stageOf(run.round + 1)];
  const useful = Object.keys(COMBOS).filter((id) => (COMBOS[id].size ?? 0) <= Math.max(cols, rows));
  const combos = shuffle(run, useful).slice(0, 2).map((id) => ({ id, price: comboPrice(run.levels[id]), sold: false }));
  const special = pick(run, Object.keys(SPECIALS).filter((id) => !run.specials.some((s) => s.id === id)));
  Object.assign(run.shop, { tiles, combos, special: { id: special, price: SPECIALS[special].price, sold: false } });
}

function pay(run, price) {
  if (run.phase !== 'shop' || run.gold < price) return false;
  run.gold -= price;
  return true;
}

export function refreshShop(run) {
  if (!pay(run, run.shop?.refreshPrice)) return false;
  run.shop.refreshPrice++;
  stockShop(run);
  return true;
}

export function buyTile(run, index) {
  const offer = run.shop?.tiles[index];
  if (!offer || offer.sold || run.tiles.length >= TILE_SLOTS || !pay(run, offer.price)) return false;
  offer.sold = true;
  run.tiles.push({ uid: run.nextUid++, id: offer.id, n: 0 });
  return true;
}

export const tileResale = (tile) => Math.floor(RARITY[TILES[tile.id].rarity].price / 2);

export function sellTile(run, uid) {
  const index = run.tiles.findIndex((t) => t.uid === uid);
  if (index < 0 || run.phase !== 'shop') return false;
  run.gold += tileResale(run.tiles[index]);
  run.tiles.splice(index, 1);
  return true;
}

export function moveTile(run, uid, to) {
  const from = run.tiles.findIndex((t) => t.uid === uid);
  if (from < 0 || !(to in run.tiles)) return false;
  run.tiles.splice(to, 0, ...run.tiles.splice(from, 1));
  return true;
}

export function buyCombo(run, index) {
  const offer = run.shop?.combos[index];
  if (!offer || offer.sold || !pay(run, offer.price)) return false;
  offer.sold = true;
  run.levels[offer.id]++;
  return true;
}

export function buySpecial(run) {
  const offer = run.shop?.special;
  if (!offer || offer.sold || run.specials.length >= SPECIAL_SLOTS || !pay(run, offer.price)) return false;
  offer.sold = true;
  run.specials.push({ uid: run.nextUid++, id: offer.id, value: 1, used: false });
  return true;
}

export function sellSpecial(run, uid) {
  const index = run.specials.findIndex((s) => s.uid === uid);
  if (index < 0 || run.phase !== 'shop') return false;
  run.gold += Math.floor(SPECIALS[run.specials[index].id].price / 2);
  run.specials.splice(index, 1);
  return true;
}

export const CHISEL_MAX = 3;
export const chiselPrice = (run) => 2 + 4 * run.chisel;

export function buyChisel(run) {
  if (run.chisel >= CHISEL_MAX || !pay(run, chiselPrice(run))) return false;
  run.chisel++;
  return true;
}

// ---- Kiln ----

const KILN = { fuse: 3, stoke: 2, stamp: 2, step: 1 };

export function kilnPrice(run, recipe) {
  return Math.max(1, KILN[recipe] + KILN.step * (run.shop?.baked ?? 0) - (tileRules(run.tiles).kilnDiscount ?? 0));
}

const ascending = (faces) => [...faces].sort((a, b) => a - b);

export function fusedDie(a, b) {
  return {
    faces: ascending([...ascending(a.faces).slice(3), ...ascending(b.faces).slice(3)]),
    colors: [...new Set([...a.colors, ...b.colors])].slice(0, 2),
  };
}

function bake(run, recipe) {
  if (!pay(run, kilnPrice(run, recipe))) return false;
  run.shop.baked++;
  return true;
}

export function fuse(run, uidA, uidB) {
  const a = run.bag.find((d) => d.uid === uidA);
  const b = run.bag.find((d) => d.uid === uidB);
  if (!a || !b || a === b || run.bag.length <= MIN_BAG || !bake(run, 'fuse')) return null;
  Object.assign(a, fusedDie(a, b));
  run.bag.splice(run.bag.indexOf(b), 1);
  return a;
}

export function stoke(run, uid) {
  const die = run.bag.find((d) => d.uid === uid);
  if (!die || die.faces.every((f) => f >= MAX_FACE) || !bake(run, 'stoke')) return null;
  die.faces = die.faces.map((f) => Math.min(MAX_FACE, f + STOKE));
  return die;
}

export function stamp(run, uid) {
  const die = run.bag.find((d) => d.uid === uid);
  if (!die) return null;
  const [, ...rest] = ascending(die.faces);
  const top = rest[rest.length - 1];
  if (die.faces.every((f) => f === top) || !bake(run, 'stamp')) return null;
  die.faces = [...rest, top];
  return die;
}
