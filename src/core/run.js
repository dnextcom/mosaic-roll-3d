import {
  ALL_COLORS, BAGS, BAG_SIZE, BOSSES, CELLS, CHISEL, COLORS, COMBOS, COMBO_OFFERS, ENDLESS_GROWTH, EXTRA_TURN, FACES, FINAL_ROUND, GOLD,
  LEAN_GOLD, RARITY, RECIPES, ROUNDS_PER_STAGE, SPECIALS, STAGES, TARGETS, TILES, TURNS,
  comboPrice, comboRound, levelRules, tileRules,
} from './catalog.js';
import { enchant } from './kiln.js';
import { pick, pickWeighted, random, shuffle } from './rng.js';
import { scoreBoard } from './scoring.js';

const stageOf = (round) => Math.min(STAGES.length - 1, Math.floor((round - 1) / ROUNDS_PER_STAGE));
export const targetFor = (round) => TARGETS[round - 1]
  ?? Math.round((TARGETS[TARGETS.length - 1] * ENDLESS_GROWTH ** (round - TARGETS.length)) / 10) * 10;

const bossTarget = (run, round, boss) =>
  Math.round((targetFor(round) * (BOSSES[boss]?.ease ?? 1) * levelRules(run.difficulty, run.bagId).target * (BAGS[run.bagId].target ?? 1)) / 5) * 5;
export function nextTarget(run) {
  const round = run.round + 1;
  return bossTarget(run, round, round % ROUNDS_PER_STAGE === 0 ? run.nextBoss : null);
}
export function setTarget(run) { run.target = bossTarget(run, run.round, run.boss); }

function addDie(run, color) {
  run.bag.push({ uid: run.nextUid++, faces: [...(BAGS[run.bagId].faces ?? FACES[color])], colors: [color], baked: {}, wild: [] });
}

export function createRun(seed, { bag = 'classic', difficulty = 0 } = {}) {
  const run = {
    seed, rng: seed | 0, nextUid: 1, bagId: bag, difficulty, phase: 'play', round: 0, best: 0,
    gold: 0, bag: [], specials: [], tiles: [], levels: {}, uses: {}, chisel: 1, extraTurns: 0,
    boss: null, bossColor: null, nextBoss: null, nextColor: null, pastBosses: [], asleep: [], marks: {}, special: null, shop: null, grew: false,
  };
  for (const id of Object.keys(COMBOS)) { run.levels[id] = 1; run.uses[id] = 0; }
  const { colors, relics } = BAGS[bag];
  for (let i = 0; i < BAG_SIZE; i++) addDie(run, colors[i % colors.length]);
  if (relics) for (const id of shuffle(run, Object.keys(SPECIALS)).slice(0, levelRules(difficulty).specials)) addSpecial(run, id);
  startRound(run);
  return run;
}

function startRound(run) {
  run.round++;
  const stage = stageOf(run.round);
  const { cols, rows, hand } = STAGES[stage];
  run.grew = run.round > 1 && stage !== stageOf(run.round - 1);
  if (run.round > 1) addDie(run, pick(run, BAGS[run.bagId].colors));

  if ((run.round - 1) % ROUNDS_PER_STAGE === 0) drawBoss(run);
  const special = run.round % ROUNDS_PER_STAGE === 0;
  run.boss = special ? run.nextBoss : null;
  run.bossColor = special ? run.nextColor : null;

  const size = cols * rows;
  if (run.grew || !run.marks) run.marks = {};
  run.board = { cols, rows, cells: Array(size).fill(null), broken: [], mods: Array(size).fill(null) };
  if (run.boss === 'broken') crack(run);
  addSpecialCells(run);
  run.phase = 'play';
  run.score = 0;
  run.turn = 1;
  setTarget(run);
  run.maxTurns = TURNS + (run.extraTurns ?? 0) - (run.boss === 'short' ? 1 : 0);
  run.chiselLeft = run.chisel + (tileRules(run.tiles).chisel ?? 0);
  run.chiselled = 0;
  run.handSize = hand - (run.boss === 'few' ? 1 : 0);
  run.shop = null;
  run.specials.forEach((s) => { s.used = false; });
  run.pile = shuffle(run, run.bag.map((d) => d.uid));
  deal(run);
}

// Known one stage ahead, so that the shop can announce it
function drawBoss(run) {
  run.pastBosses ??= [];
  const fits = Object.keys(BOSSES).filter((id) => {
    const { avoid = [], from = 1 } = BOSSES[id];
    return !run.pastBosses.slice(-2).includes(id) && !avoid.includes(run.bagId) && run.round + ROUNDS_PER_STAGE > from;
  });
  run.nextBoss = pick(run, fits);
  run.nextColor = run.nextBoss === 'eclipse' ? pick(run, COLORS) : null;
  run.pastBosses.push(run.nextBoss);
}

// Breaks an empty cell of the board, but never the last one: there would be nothing left to do
function crack(run) {
  const { board } = run;
  const holes = board.cells.map((_, i) => i).filter((i) => !board.cells[i] && !board.broken.includes(i));
  if (holes.length < 2) return;
  const cell = pick(run, holes);
  board.broken.push(cell);
  board.mods[cell] = null;
}

function addSpecialCells(run) {
  const { broken, mods } = run.board;
  const free = () => [...mods.keys()].filter((i) => !broken.includes(i) && !mods[i]);
  // What an Impronta left in earlier rounds
  for (const i of free()) if (run.marks[i]) mods[i] = run.marks[i];
  const most = levelRules(run.difficulty).cells;
  if (!most) return;
  const count = most > 1 && random(run) < 0.25 ? most - 1 : most;
  const places = shuffle(run, free());
  shuffle(run, Object.keys(CELLS)).slice(0, Math.min(count, places.length)).forEach((id, i) => {
    mods[places[i]] = id === 'glaze' ? { id, color: pick(run, COLORS) } : { id };
  });
}

function roll(run, uid) {
  const die = run.bag.find((d) => d.uid === uid);
  const face = Math.floor(random(run) * 6);
  return { ...structuredClone(die), face, value: die.faces[face], used: false };
}

function rollSpecial(run, special) {
  special.face = Math.floor(random(run) * 6);
  special.value = SPECIALS[special.id].faces[special.face];
}

function deal(run) {
  const drawn = run.pile.splice(0, run.handSize);
  if (drawn.length < run.handSize) {
    const busy = new Set([...drawn, ...run.board.cells.filter(Boolean).map((c) => c.uid)]);
    run.pile = shuffle(run, run.bag.map((d) => d.uid).filter((uid) => !busy.has(uid)));
    drawn.push(...run.pile.splice(0, run.handSize - drawn.length));
  }
  run.hand = drawn.map((uid) => roll(run, uid));
  run.specials.forEach((s) => rollSpecial(run, s));
  run.asleep = run.boss === 'slumber' ? shuffle(run, run.tiles.map((t) => t.uid)).slice(0, 2) : [];
}

// ---- Turn ----

// Dice already scored stay on the board. They are grey, unless their glaze is eternal
export const isGrey = (die) => Boolean(die?.used && !die.baked?.eternal);

const cellOf = (run, uid) => run.board.cells.findIndex((c) => c && !c.used && c.uid === uid);

function toCell(run, uid) {
  const die = run.hand.find((d) => d.uid === uid);
  if (die) return die;
  const special = run.specials.find((s) => s.uid === uid && !s.used);
  if (!special) return null;
  const { id, face, value } = special;
  return { uid, special: id, face, value, colors: id === 'imprint' ? [] : [...ALL_COLORS], used: false };
}

export function place(run, uid, cell) {
  const { cells, broken } = run.board;
  if (run.phase !== 'play' || !(cell in cells) || broken.includes(cell) || cells[cell]?.used) return false;
  const from = cellOf(run, uid);
  const die = from >= 0 ? cells[from] : toCell(run, uid);
  if (!die) return false;
  if (from >= 0) cells[from] = cells[cell];
  cells[cell] = { ...die };
  return true;
}

export function pickUp(run, uid) {
  const from = cellOf(run, uid);
  if (run.phase !== 'play' || from < 0) return false;
  run.board.cells[from] = null;
  return true;
}

// Tiles that work this turn
export const awake = (run) => run.tiles.filter((t) => !run.asleep?.includes(t.uid));

export function preview(run) {
  const { board, levels, boss, bossColor, chiselled } = run;
  return scoreBoard(board, { levels, tiles: awake(run), boss, bossColor, chiselled });
}

export function endTurn(run) {
  if (run.phase !== 'play') return null;
  const result = preview(run);
  const { cells, mods } = run.board;

  run.score += result.total;
  run.gold = Math.max(0, run.gold + result.gold);
  run.best = Math.max(run.best, result.total);
  result.combos.forEach((c) => { run.uses[c.id]++; });

  cells.forEach((c, i) => {
    if (!c) return;
    // The numbers written by unique dice stay
    const { value, extra, changed } = result.view[i];
    if (changed) Object.assign(c, { value, changed });
    if (extra !== undefined) c.extra = extra;
    if (c.used) return;
    c.used = true;
    const special = run.specials.find((s) => s.uid === c.uid);
    if (special) special.used = true;
    if (c.special === 'imprint') {
      const [id, color] = c.value.split(':');
      mods[i] = color ? { id, color } : { id };
      run.marks[i] = mods[i];
      cells[i] = null;
    } else if (mods[i]?.id === 'fragile' && isGrey(c)) cells[i] = null;
  });
  result.broken.forEach((i) => { cells[i] = null; });

  if (run.score >= run.target) winRound(run);
  else if (run.turn >= run.maxTurns) run.phase = 'lost';
  else {
    run.turn++;
    if (run.boss === 'broken') crack(run);
    deal(run);
    // The turns that are left would be empty ones
    if (isBlocked(run)) Object.assign(run, { phase: 'lost', blocked: true });
  }
  return result;
}

// Nowhere to put a die, and nothing that the chisel could break to make room
export function isBlocked(run) {
  const { cells, broken } = run.board;
  if (cells.some((c, i) => (c ? !c.used : !broken.includes(i)))) return false;
  return run.boss === 'stuck' || !run.chiselLeft || !cells.some(isGrey);
}

// Whether scoring now would lose the run with turns to spare
export function endsHere(run) {
  if (run.phase !== 'play' || run.turn >= run.maxTurns) return false;
  const copy = structuredClone(run);
  endTurn(copy);
  return copy.phase === 'lost';
}

function winRound(run) {
  const { lean } = levelRules(run.difficulty);
  const pay = lean ? LEAN_GOLD : GOLD;
  const patience = tileRules(awake(run)).patience ?? 0;
  const unused = run.maxTurns - run.turn;
  const base = pay.round + Math.min(pay.growth, Math.floor((run.round - 1) / ROUNDS_PER_STAGE));
  const turns = lean && !patience ? Math.floor(unused / 2) : unused * (lean ? patience : 1 + patience);
  const boss = run.boss ? pay.boss : 0;
  run.income = { base, turns, boss, total: base + turns + boss };
  run.gold += run.income.total;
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
  if (run.phase !== 'play' || run.boss === 'stuck' || !run.chiselLeft || !isGrey(run.board.cells[cell])) return false;
  run.chiselLeft--;
  run.chiselled++;
  run.board.cells[cell] = null;
  run.gold += tileRules(awake(run)).chiselGold ?? 0;
  return true;
}

// ---- Shop ----

function openShop(run) {
  // A unique die comes after each boss, and waits in the shop until it is bought or the next one arrives
  if (run.round % ROUNDS_PER_STAGE === 0) {
    const free = Object.keys(SPECIALS).filter((id) => id !== run.special && !run.specials.some((s) => s.id === id));
    run.special = pick(run, free);
  }
  run.shop = {
    refreshPrice: 2,
    recipes: shuffle(run, Object.keys(RECIPES)).slice(0, levelRules(run.difficulty).recipes),
    baked: false,
    special: run.special ? { id: run.special, price: SPECIALS[run.special].price, sold: false } : null,
  };
  stockShop(run);
}

// Better tiles come later, and the last of the three is never a common one
function stockTiles(run) {
  const order = Object.keys(RARITY);
  const best = Math.min(order.length - 1, 2 + Math.floor(run.round / ROUNDS_PER_STAGE));
  const taken = new Set(run.tiles.map((t) => t.id));
  return [0, 0, 1].map((worst) => {
    const free = Object.keys(TILES).filter((id) => !taken.has(id));
    const fits = free.filter((id) => { const r = order.indexOf(TILES[id].rarity); return r >= worst && r <= best; });
    const id = pickWeighted(run, fits.length ? fits : free, (t) => RARITY[TILES[t].rarity].weight);
    taken.add(id);
    return { id, price: TILES[id].price, sold: false };
  });
}

function stockShop(run) {
  const useful = Object.keys(COMBOS).filter((id) => comboRound(id) <= run.round + 1);
  const combos = shuffle(run, useful).slice(0, COMBO_OFFERS).map((id) => ({ id, price: comboPrice(id, run.levels[id]), sold: false }));
  Object.assign(run.shop, { tiles: stockTiles(run), combos });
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
  if (!offer || offer.sold || run.tiles.length >= levelRules(run.difficulty).tiles || !pay(run, offer.price)) return false;
  offer.sold = true;
  run.tiles.push({ uid: run.nextUid++, id: offer.id });
  return true;
}

export const tileResale = (tile) => Math.floor(TILES[tile.id].price / 2);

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

function addSpecial(run, id) {
  run.specials.push({ uid: run.nextUid++, id, face: 0, value: SPECIALS[id].faces[0], used: false });
}

export function buySpecial(run) {
  const offer = run.shop?.special;
  if (!offer || offer.sold || run.specials.length >= levelRules(run.difficulty).specials || !pay(run, offer.price)) return false;
  offer.sold = true;
  run.special = null;
  addSpecial(run, offer.id);
  return true;
}

export const specialResale = (special) => Math.floor(SPECIALS[special.id].price / 2);

export function sellSpecial(run, uid) {
  const index = run.specials.findIndex((s) => s.uid === uid);
  if (index < 0 || run.phase !== 'shop') return false;
  run.gold += specialResale(run.specials[index]);
  run.specials.splice(index, 1);
  return true;
}


// What hangs from the hook of the shop: the chisel until it is as good as it gets, then the extra turn, then nothing
export function toolOffer(run) {
  if (run.chisel < CHISEL.most) return { id: 'chisel', price: CHISEL.price * CHISEL.growth ** (run.chisel - 1) };
  if (!run.extraTurns && run.round + 1 >= EXTRA_TURN.from) return { id: 'turn', price: EXTRA_TURN.price };
  return null;
}

export function buyTool(run) {
  const offer = toolOffer(run);
  if (!offer || !pay(run, offer.price)) return false;
  if (offer.id === 'chisel') run.chisel++;
  else run.extraTurns = 1;
  return true;
}

// ---- Kiln ----

// The whole bag as the kiln shows it: the most worked dice first, and the rest by colour
export function sortedBag(run) {
  const work = ({ baked }) => Object.values(baked).reduce((n, times) => n + times, 0);
  const order = ({ colors, faces }) => ALL_COLORS.indexOf(colors[0]) * 100 + faces.reduce((a, b) => a + b, 0);
  return [...run.bag].sort((a, b) => work(b) - work(a) || order(a) - order(b) || a.uid - b.uid);
}

export const bakePrice = (run) => levelRules(run.difficulty).bakePrice;

// The die as it would come out, or null if that recipe does nothing for it
export function tryBake(run, uid, recipe, color) {
  const die = run.bag.find((d) => d.uid === uid);
  if (!die || !run.shop?.recipes.includes(recipe)) return null;
  return enchant(die, recipe, color, run.seed ^ (run.round * 7919) ^ (uid * 104729));
}

export function bake(run, uid, recipe, color) {
  const result = run.phase === 'shop' && !run.shop.baked && tryBake(run, uid, recipe, color);
  if (!result || !pay(run, bakePrice(run))) return null;
  run.shop.baked = true;
  Object.assign(run.bag.find((d) => d.uid === uid), result);
  return result;
}
