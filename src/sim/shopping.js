// Bots that spend: what to buy, what to bake and how to order the tiles
import { CELLS, COLORS, FINAL_ROUND, ROUNDS_PER_STAGE, SPECIALS, STAGES, TILES, TURNS, levelRules, tileRules } from '../core/catalog.js';
import * as game from '../core/run.js';
import { pick, pickWeighted, random, shuffle } from '../core/rng.js';
import { Scorer, pieceOf, specialPiece } from './fast.js';
import { Turn, withHammers } from './placement.js';

const stageAt = (round) => STAGES[Math.min(STAGES.length - 1, Math.floor((round - 1) / ROUNDS_PER_STAGE))];

// ---- Rehearsals ----

// A few rounds played quickly, always with the same dice, to see what a purchase would add to them
export class Rehearsal {
  constructor(run, rng, rounds) {
    this.run = run;
    const cellCount = levelRules(run.difficulty).cells;
    this.deals = Array.from({ length: rounds }, (_, i) => {
      // The next round, with its special rule if it has one, and one in four further on
      const next = run.round + 1;
      const round = i % 4 === 1 ? Math.max(next, Math.min(next + ROUNDS_PER_STAGE, FINAL_ROUND)) : next;
      const special = round === next && round % ROUNDS_PER_STAGE === 0 ? run.nextBoss : null;
      const { cols, rows, hand: full } = stageAt(round);
      const hand = full - (special === 'few' ? 1 : 0);
      const size = cols * rows;
      const broken = special === 'broken' ? [Math.floor(random(rng) * size)] : [];
      const mods = Array(size).fill(null);
      const places = shuffle(rng, [...mods.keys()].filter((c) => !broken.includes(c)));
      shuffle(rng, Object.keys(CELLS)).slice(0, cellCount).forEach((id, k) => { mods[places[k]] = id === 'glaze' ? { id, color: pick(rng, COLORS) } : { id }; });
      const order = shuffle(rng, run.bag.map((d) => d.uid));
      // One more than usual, in case the run buys it
      const turns = Array.from({ length: TURNS + 1 }, (_, t) => ({
        dice: order.slice(t * hand, (t + 1) * hand).map((uid) => ({ uid, face: Math.floor(random(rng) * 6), die: null, piece: null })),
        uniques: Object.fromEntries(Object.keys(SPECIALS).map((id) => [id, pick(rng, SPECIALS[id].faces)])),
      }));
      return { board: { cols, rows, broken, mods }, special, color: run.nextColor, turns, dice: new Set(order.slice(0, turns.length * hand)), plan: null, now: null, usual: 0 };
    });
    this.refresh();
  }

  build() {
    const { tiles, levels, specials, bag, chisel, extraTurns = 0 } = this.run;
    return { tiles, levels, specials, bag, chisel, extraTurns };
  }

  // Plays the deals again with what the run has now
  refresh() {
    const build = this.build();
    for (const deal of this.deals) {
      deal.now = this.play(deal, build, 1);
      deal.plan = deal.now.plan;
      // Every deal weighs the same, whatever its board
      deal.usual = Math.max(1, deal.now.points);
    }
  }

  // One deal played turn after turn, each one starting from its known plan and polished as many times as kicks
  play(deal, build, kicks) {
    const { board, special: boss, color: bossColor } = deal;
    const { levels, tiles } = build;
    const dice = new Map(build.bag.map((d) => [d.uid, d]));
    const rules = tileRules(tiles);
    let charges = boss === 'stuck' ? 0 : build.chisel + (rules.chisel ?? 0);
    let scorer = new Scorer({ board, levels, tiles, boss, bossColor });
    let base = Array(board.cols * board.rows).fill(null);
    let left = build.specials;
    let chiselled = 0;
    let points = 0;
    let gold = 0;
    const count = TURNS + build.extraTurns - (boss === 'short' ? 1 : 0);
    const plan = deal.turns.slice(0, count).map((rolls, t) => {
      const pieces = rolls.dice.map((roll) => {
        const die = dice.get(roll.uid);
        // Only the die that a recipe changes has to be made again
        if (die !== roll.die) { roll.die = die; roll.piece = pieceOf({ ...die, face: roll.face, value: die.faces[roll.face], used: false }); }
        return roll.piece;
      });
      for (const s of left) pieces.push(specialPiece({ uid: s.uid, id: s.id, value: rolls.uniques[s.id] }));
      const hand = withHammers(pieces, build, charges);
      const coin = deal.usual * goldWorth(this.run, 1);
      const turn = new Turn({ scorer, base, dice: hand, charges, chiselled, coin });
      const known = deal.plan?.[t];
      turn.solve(kicks, { rng: 1 }, known && hand.map((p) => known.get(p.uid) ?? -1));
      points += scorer.score(turn.cells, chiselled + turn.used);
      gold += scorer.gold + (rules.chiselGold ?? 0) * turn.used;
      const after = scorer.settle(turn.cells);
      charges -= turn.used;
      chiselled += turn.used;
      base = after.cells;
      if (after.mods !== scorer.mods) scorer = new Scorer({ board: { ...board, mods: after.mods }, levels, tiles, boss, bossColor });
      const placed = new Map();
      hand.forEach((p, d) => { if (turn.at[d] >= 0) placed.set(p.uid, turn.at[d]); });
      left = left.filter((s) => !placed.has(s.uid));
      return placed;
    });
    return { points, gold, plan };
  }

  // Relative gain of a change of the build, and the gold it brings every round. worth joins both.
  // It gives up halfway when it is far from being enough. changed: the only die that is different
  gain(change, worth, enough = -Infinity, changed = null) {
    const build = { ...this.build(), ...change };
    let points = 0;
    let gold = 0;
    let count = 0;
    for (const deal of this.deals) {
      count++;
      if (!changed || deal.dice.has(changed)) {
        const then = this.play(deal, build, 0);
        points += (then.points - deal.now.points) / deal.usual;
        gold += then.gold - deal.now.gold;
      }
      if (count === 2 && worth(points / count, gold / count) < enough / 3) break;
    }
    return worth(points / count, gold / count);
  }
}

// ---- Good shopper ----

// Ways to win that a player could go for: the pieces each one looks for, and how much it likes them over what they add
// in the rehearsals. A kind in the list stands for all of its pieces
export const BUILDS = {
  pairs: { pair: 3, doublePair: 3, symmetry: 3, numberEcho: 2.5, colonnade: 2, fourfold: 1.5, mortar: 1.5 },
  triples: { trio: 3, quartet: 3, matrix: 3, bridge: 3, wild: 3, numberEcho: 3, colonnade: 2.5, mortar: 2 },
  straights: { straight: 3, longStraight: 3, acanthus: 3, glazedSteps: 3, steps: 3, wild: 3, numberEcho: 3, twin: 2.5, colonnade: 2.5 },
  mono: { mono: 3, frieze: 3, dye: 3, colorEcho: 3, brush: 3, stainedGlass: 2.5, lattice: 2.5, livingGlaze: 2.5, nasridStar: 2, glass: 2 },
  rainbow: { rainbow: 3, prism: 3, colorEcho: 3, stainedGlass: 2.5, lattice: 2.5, livingGlaze: 2.5, glass: 2.5, nasridStar: 2, dye: 2 },
  hues: { saffron: 3, emerald: 3, terracotta: 3, dye: 3, brush: 2.5, glass: 2, mono: 2, frieze: 2 },
  lows: { aces: 3, lowRelief: 3, filigree: 3, aceSquare: 3, lower: 3, bud: 2.5, double: 1.5, pair: 1.5 },
  highs: { sixes: 3, raise: 3, double: 3, eternal: 2, colossus: 2, trio: 1.5, quartet: 1.5 },
  chisel: { chisel: 3, midas: 3, chiselDust: 3, pick: 2, turn: 2 },
  greys: { basalt: 3, mortar: 3, kiln: 3, bud: 3, livingGlaze: 2.5, terracotta: 2.5, numberEcho: 1.5 },
  full: { panel: 3, line: 3, alhambra: 3, corners: 3, fourfold: 2.5, turn: 2 },
  gold: { patience: 3, gild: 3, merchant: 3, midas: 2.5, saffron: 2.5 },
  uniques: { unique: 4 },
  kiln: { recipe: 3 },
};
const OTHERS = 0.5;
// The rehearsals fall short with unique dice, that win more runs than the points they show
const UNIQUE = 2.5;
export const tasteOf = (build) => (kind, id) => BUILDS[build]?.[id] ?? BUILDS[build]?.[kind] ?? (kind === 'unique' ? UNIQUE : BUILDS[build] ? OTHERS : 1);

// What a piece of gold would add if spent later, as a share of the points of a round
const GOLD_WORTH = 0.008;
const roundsLeft = (run) => Math.max(1, FINAL_ROUND - run.round);
const goldWorth = (run, perRound) => perRound * GOLD_WORTH * roundsLeft(run) / 2;

// Tiles act from left to right, so the ones that multiply go last
const RAISES_TOTAL = ['aceSquare', 'alhambra', 'filigree', 'nasridStar'];
const multiplies = (id) => RAISES_TOTAL.includes(id);
function sortTiles(run) {
  const order = [...run.tiles].sort((a, b) => multiplies(a.id) - multiplies(b.id));
  order.forEach((t, i) => game.moveTile(run, t.uid, i));
}

export const withTile = (tiles, id) => [...tiles, { uid: -1, id }].sort((a, b) => multiplies(a.id) - multiplies(b.id));

// Nobody knows exactly what a piece is worth: each player has an opinion of its own for every one, that lasts the whole run
function opinion(memory, rng, error, key) {
  memory.opinions ??= new Map();
  if (!memory.opinions.has(key)) {
    const bell = Math.sqrt(-2 * Math.log(1 - random(rng))) * Math.cos(2 * Math.PI * random(rng));
    memory.opinions.set(key, Math.exp(error * bell));
  }
  return memory.opinions.get(key);
}

class Shopper {
  constructor(run, memory, taste, rng, settings, log) {
    const like = (kind, id) => taste(kind, id) * (settings.error && id ? opinion(memory, rng, settings.error, `${kind}:${id}`) : 1);
    Object.assign(this, { run, memory, like, log });
    this.rehearsal = new Rehearsal(run, rng, settings.rounds);
    this.rates = new Map();
    this.losses = {};
  }

  worth(kind, id, change, enough, changed) {
    const { run, memory, like, rehearsal } = this;
    // The rehearsals play the three turns, so they can not see what the unused ones pay
    const saved = id === 'patience' ? memory.unused : 0;
    const liking = like(kind, id);
    return liking * rehearsal.gain(change, (points, gold) => points + goldWorth(run, gold + saved), enough / liking, changed);
  }

  // The same for something on sale, leaving a note of what it adds before opinions
  appraise(kind, id, change, enough, changed) {
    const worth = this.worth(kind, id, change, enough, changed);
    this.log.gain(kind, id, worth / this.like(kind, id));
    return worth;
  }

  // What adds the least of what already fills every place
  weakest(kind) {
    const list = kind === 'tile' ? this.run.tiles : this.run.specials;
    const change = (item) => ({ [kind === 'tile' ? 'tiles' : 'specials']: list.filter((o) => o !== item) });
    this.losses[kind] ??= list.map((item) => ({ item, loss: -this.worth(kind, item.id, change(item)) })).sort((a, b) => a.loss - b.loss);
    return this.losses[kind][0];
  }

  offers() {
    const { run } = this;
    const { shop } = run;
    const rules = levelRules(run.difficulty);
    const offers = [];
    const fullTiles = run.tiles.length >= rules.tiles;
    shop.tiles.forEach((o, i) => {
      if (o.sold) return;
      offers.push({
        kind: 'tile', id: o.id, price: o.price, swap: fullTiles, change: (old) => ({ tiles: withTile(run.tiles.filter((t) => t !== old), o.id) }),
        buy: (old) => { if (old) game.sellTile(run, old.uid); return game.buyTile(run, i); }, back: game.tileResale,
      });
    });
    shop.combos.forEach((o, i) => {
      if (!o.sold) offers.push({ kind: 'combo', id: o.id, price: o.price, change: () => ({ levels: { ...run.levels, [o.id]: run.levels[o.id] + 1 } }), buy: () => game.buyCombo(run, i) });
    });
    if (shop.special && !shop.special.sold) {
      const { id, price } = shop.special;
      offers.push({
        kind: 'unique', id, price, swap: run.specials.length >= rules.specials, change: (old) => ({ specials: [...run.specials.filter((s) => s !== old), { uid: -2, id }] }),
        buy: (old) => { if (old) game.sellSpecial(run, old.uid); return game.buySpecial(run); }, back: game.specialResale,
      });
    }
    const tool = game.toolOffer(run);
    if (tool) offers.push({ kind: 'tool', ...tool, change: () => (tool.id === 'chisel' ? { chisel: run.chisel + 1 } : { extraTurns: 1 }), buy: () => game.buyTool(run) });
    return offers;
  }

  // The offer that adds most for its price among those that can be paid now
  best(floor) {
    const { run, rates } = this;
    let best = null;
    let top = floor;
    // What looked good before the last purchase goes first, and what looked far from it is not tried again
    const key = (o) => `${o.kind}:${o.id}`;
    const offers = this.offers().sort((a, b) => (rates.get(key(b)) ?? 1) - (rates.get(key(a)) ?? 1));
    for (const offer of offers) {
      const { kind, id, price, swap } = offer;
      const cheapest = swap ? price - Math.max(...(kind === 'tile' ? run.tiles : run.specials).map(offer.back)) : price;
      this.log.offer(kind, id, cheapest <= run.gold);
      if (cheapest > run.gold || (rates.get(key(offer)) ?? Infinity) * 1.5 < top) continue;
      let old = null;
      let worth;
      let cost = price;
      if (swap) {
        // With every place taken, it is only worth it if it adds clearly more than the one that adds the least
        const alone = this.appraise(kind, id, offer.change(null), top * price / 2);
        rates.set(key(offer), alone / price);
        if (alone / price < top) continue;
        const weak = this.weakest(kind);
        if (weak.loss > alone) continue;
        old = weak.item;
        cost = Math.max(1, price - offer.back(old));
        worth = this.worth(kind, id, offer.change(old), top * cost);
      } else worth = this.appraise(kind, id, offer.change(null), top * price);
      rates.set(key(offer), worth / cost);
      if (cost <= run.gold && worth / cost > top) { top = worth / cost; best = { kind, id, cost, buy: () => offer.buy(old) }; }
    }
    return best;
  }

  buy(offer) {
    if (!offer.buy()) throw new Error(`could not buy ${offer.kind} ${offer.id}`);
    this.log.bought(offer.kind, offer.id, offer.cost);
    if (offer.kind === 'tile' || offer.kind === 'unique') this.losses[offer.kind] = null;
    if (this.sorts && offer.kind === 'tile') sortTiles(this.run);
    this.rehearsal.refresh();
  }

  bake(stack) {
    const { run } = this;
    const price = game.bakePrice(run);
    for (const recipe of run.shop.recipes) this.log.offer('recipe', recipe, run.gold >= price);
    if (run.gold < price) return;
    let best = null;
    let top = price * GOLD_WORTH / 2;
    for (const die of run.bag) {
      const { uid } = die;
      for (const recipe of run.shop.recipes) {
        for (const color of recipe === 'dye' && !die.baked.dye ? COLORS : [undefined]) {
          const result = game.tryBake(run, uid, recipe, color);
          if (!result) continue;
          // Recipes on the same die make each other better, and that only shows in the long run
          const extra = stack * Object.keys(die.baked).length;
          const worth = extra + this.appraise('recipe', recipe, { bag: run.bag.map((d) => (d.uid === uid ? result : d)) }, top - extra, uid);
          if (worth > top) { top = worth; best = { uid, recipe, color }; }
        }
      }
    }
    if (!best) return;
    game.bake(run, best.uid, best.recipe, best.color);
    this.log.baked(best.recipe, price);
  }
}

// rounds: deals of every rehearsal. floor: least gain per piece of gold worth paying.
// error: how wrong the opinions are, as the deviation of a logarithm: with 0.7 most are between half and double
export const SHOP = { rounds: 4, floor: 0.004, refreshes: 2, error: 0 };

export function goodShop(run, memory, strategy, rng, log, settings = SHOP) {
  if (strategy === 'none') return;
  const shopper = new Shopper(run, memory, tasteOf(strategy), rng, settings, log);
  shopper.sorts = true;
  const floor = roundsLeft(run) === 1 ? 0 : settings.floor;
  for (let refreshes = 0; ;) {
    const offer = shopper.best(floor);
    if (offer) { shopper.buy(offer); continue; }
    const price = run.shop.refreshPrice;
    if (refreshes++ >= settings.refreshes || run.gold < price + 5 || !game.refreshShop(run)) break;
    log.refreshed(price);
    shopper.rates.clear();
  }
  shopper.bake(strategy === 'kiln' ? 0.03 : 0.004);
  // Dice left in the hand go into the next kiln for sure
  memory.wish = new Map(run.bag.map((d) => [d.uid, (strategy === 'kiln' ? 3 : 1) * Object.keys(d.baked).length]));
}

// ---- New player ----

// Never compares the whole stall: it looks at a couple of things it can pay and takes the one that seems to add more.
// The recipe and its die are any
export function weakShop(run, memory, rng, log, looks = 2) {
  const shopper = new Shopper(run, memory, () => 1, rng, { rounds: 2 }, log);
  const weights = { tile: 3, combo: 2, unique: 3, tool: 1 };
  for (let step = 0; step < 12; step++) {
    const cheapest = [...run.tiles].sort((a, b) => TILES[a.id].price - TILES[b.id].price)[0];
    const offers = shopper.offers();
    for (const o of offers) log.offer(o.kind, o.id, o.price <= run.gold);
    // With every place taken it only changes its cheapest tile for a dearer one
    const payable = offers.filter((o) => o.price <= run.gold && (!o.swap || (o.kind === 'tile' && o.price > TILES[cheapest.id].price)));
    if (!payable.length || random(rng) < 0.15) break;
    const seen = [];
    while (seen.length < Math.min(looks, payable.length)) {
      const o = pickWeighted(rng, payable.filter((p) => !seen.includes(p)), (p) => weights[p.kind]);
      seen.push(o);
    }
    const old = (o) => (o.swap ? cheapest : null);
    const worth = new Map(seen.map((o) => [o, looks > 1 ? shopper.worth(o.kind, o.id, o.change(old(o))) : 0]));
    const choice = seen.sort((a, b) => worth.get(b) - worth.get(a))[0];
    shopper.buy({ kind: choice.kind, id: choice.id, cost: choice.price, buy: () => choice.buy(old(choice)) });
  }
  const price = game.bakePrice(run);
  for (const recipe of run.shop.recipes) log.offer('recipe', recipe, run.gold >= price);
  if (random(rng) < 0.8 && run.gold >= price) {
    const { uid } = pick(rng, run.bag);
    const recipe = pick(rng, run.shop.recipes);
    if (game.bake(run, uid, recipe, pick(rng, COLORS))) log.baked(recipe, price);
  }
}
