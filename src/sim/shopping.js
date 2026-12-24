import { FINAL_ROUND, MAX_FACE, STOKE, MIN_BAG, SPECIAL_SLOTS, STAGES, ROUNDS_PER_STAGE, TILES, TILE_SLOTS } from '../core/catalog.js';
import * as game from '../core/run.js';
import { pick, pickWeighted, random } from '../core/rng.js';
import { Scorer, pieceOf } from './fast.js';
import { Turn } from './placement.js';

const only = (liked, others) => (kind, id) => liked[id] ?? liked[kind] ?? others;

// How much each archetype likes a purchase over its measured worth
export const ARCHETYPES = {
  balanced: () => 1,
  pairs: only({ pair: 3, twoPair: 3, full: 2, twins: 3, mirror: 1.5, wild: 1.5 }, 0.7),
  trios: only({ trio: 3, poker: 3, full: 2.5, five: 3, graces: 3, mirror: 1.5, wild: 1.5, fuse: 1.5, stamp: 1.5 }, 0.7),
  straights: only({ straight: 3, longStraight: 3, stairs: 3, leap: 2.5, wheel: 2.5, wild: 1.5 }, 0.7),
  colour: only({ mono: 3, rainbow: 3, cobalt: 1.8, clay: 1.8, olive: 1.8, saffron: 1.8, enamel: 3, harlequin: 3, glass: 2.5, fuse: 1.3 }, 0.7),
  kiln: only({ fuse: 2.5, stoke: 2.5, stamp: 2.5, ember: 2, sixes: 3 }, 0.7),
  tiles: only({ tile: 2.5, combo: 0.5, special: 0.5, fuse: 0.3, stoke: 0.3, stamp: 0.3 }, 0.5),
  none: () => 0,
};

// ---- Worth of a purchase, as a fraction of what the bot scores per round ----

const roundsLeft = (run) => Math.max(1, FINAL_ROUND - run.round);
const TYPE_ORDER = { gold: 0, rules: 0, points: 1, mult: 2, times: 3 };

function tileType(id) {
  const t = TILES[id];
  if (id === 'echo') return 'echo';
  if (t.gold) return 'gold';
  if (t.rules) return 'rules';
  return /×1,|× ?1,/.test(t.text) ? 'times' : t.text.includes('×') ? 'mult' : 'points';
}

// Best order: points, then multipliers, then the tiles that multiply everything, with Eco behind the best one
export function ordered(tiles, worth) {
  const sorted = tiles.filter((t) => t.id !== 'echo').sort((a, b) => TYPE_ORDER[tileType(a.id)] - TYPE_ORDER[tileType(b.id)]);
  const echo = tiles.find((t) => t.id === 'echo');
  if (!echo || !sorted.length) return echo ? [echo] : sorted;
  let best = null;
  for (let i = 1; i <= sorted.length; i++) {
    const option = [...sorted.slice(0, i), echo, ...sorted.slice(i)];
    const value = worth(option);
    if (!best || value > best.value) best = { value, option };
  }
  return best.option;
}

function replay(snap, { levels, tiles, extra = null, charges = 0 }) {
  const scorer = new Scorer({ ...snap, boss: null, levels, tiles });
  const dice = extra ? [...snap.dice, extra] : snap.dice;
  const turn = new Turn({ scorer, base: snap.base, dice, charges: snap.charges + charges, need: Infinity, settings: { future: 0 } });
  turn.climb(extra ? [...snap.at, -1] : snap.at, 1);
  return turn.best.value;
}

// How much better the bag plays: higher faces, fewer different faces, two colours, enough dice
export const KILN_WORTH = { mean: 0.1, focus: 1.2, dual: 0.26, short: 0.12, high: 0.5 };
export function bagQuality(bag, cells, highPays = false) {
  const counts = Array(MAX_FACE + 1).fill(0);
  let sum = 0;
  for (const d of bag) for (const f of d.faces) { counts[f]++; sum += f; }
  const faces = bag.length * 6;
  const focus = counts.reduce((n, c) => n + (c / faces) ** 2, 0);
  const dual = bag.filter((d) => d.colors.length > 1).length / bag.length;
  const high = highPays ? counts.slice(6).reduce((a, b) => a + b, 0) / faces : 0;
  return KILN_WORTH.high * high + KILN_WORTH.mean * (sum / faces) + KILN_WORTH.focus * focus + KILN_WORTH.dual * dual
    - KILN_WORTH.short * Math.max(0, cells + 1 - bag.length);
}

const without = (bag, ...dice) => bag.filter((d) => !dice.includes(d));
const mean = (d) => d.faces.reduce((a, b) => a + b, 0) / 6;

function kilnOffers(run, cells) {
  const highPays = run.tiles.some((t) => t.id === 'sixes');
  const quality = (bag) => bagQuality(bag, cells, highPays);
  const base = quality(run.bag);
  const byMean = [...run.bag].sort((a, b) => mean(a) - mean(b));
  const offers = [];
  if (run.bag.length > MIN_BAG) {
    let best = null;
    const some = [...byMean.slice(0, 5), ...byMean.slice(-3)];
    for (const a of some) for (const b of some) {
      if (a.uid >= b.uid) continue;
      const gain = quality([...without(run.bag, a, b), game.fusedDie(a, b)]) - base;
      if (!best || gain > best.gain) best = { gain, a, b };
    }
    if (best) offers.push({ kind: 'fuse', id: 'fuse', worth: best.gain, price: game.kilnPrice(run, 'fuse'), buy: () => game.fuse(run, best.a.uid, best.b.uid) });
  }
  for (const recipe of ['stoke', 'stamp']) {
    let best = null;
    for (const d of run.bag) {
      const asc = [...d.faces].sort((a, b) => a - b);
      const faces = recipe === 'stoke' ? asc.map((f) => Math.min(MAX_FACE, f + STOKE)) : [...asc.slice(1), asc[5]];
      const gain = quality([...without(run.bag, d), { ...d, faces }]) - base;
      if (!best || gain > best.gain) best = { gain, d };
    }
    offers.push({ kind: recipe, id: recipe, worth: best.gain, price: game.kilnPrice(run, recipe), buy: () => game[recipe](run, best.d.uid) });
  }
  return offers;
}

function appraise(run, memory) {
  const snaps = memory.turns;
  const base = { levels: run.levels, tiles: run.tiles };
  const now = snaps.map((s) => replay(s, base));
  const total = Math.max(1, now.reduce((a, b) => a + b, 0));
  const passive = (change) => snaps.reduce((n, s, i) => n + replay(s, { ...base, ...change }) - now[i], 0) / total;
  // Once per round: only the best turn of each round counts
  const active = (change) => {
    const best = new Map();
    snaps.forEach((s, i) => best.set(s.round, Math.max(best.get(s.round) ?? 0, replay(s, { ...base, ...change }) - now[i])));
    return [...best.values()].reduce((a, b) => a + b, 0) / total;
  };
  return { passive, active, horizon: Math.min(10, roundsLeft(run)), lines: memory.lines ?? 3 };
}

const GOLD_WORTH = 0.015;
const RULE_WORTH = { breeze: 0.13 };
// The replays only see full boards and dice placed without the tile
const ADAPT = { gaps: 1.2, leap: 1.4, wheel: 1.4 };

function grownTile(id, n, run, { horizon, lines }) {
  const t = { uid: -1, id, n: 0 };
  const def = TILES[id];
  def.onRound?.(t);
  for (let i = 0; i < run.chisel * 0.6; i++) def.onChisel?.(t);
  def.onScore?.({ combos: Array.from({ length: Math.round(lines) }, () => ({ id: 'line' })) }, t);
  return { uid: -1, id, n: n + (t.n * horizon) / 2 };
}

function tileWorth(run, info, id, n, others, like) {
  const def = TILES[id];
  if (id === 'amphora') return 1.2 * GOLD_WORTH * Math.max(0, roundsLeft(run) - 3);
  if (def.gold) {
    const example = { ...run, turn: 2, maxTurns: 3, gold: Math.max(run.gold - 5, 4) };
    return def.gold(example) * GOLD_WORTH * roundsLeft(run);
  }
  if (id === 'ember') return (like('fuse', 'fuse') > 2 ? 3 : 1) * GOLD_WORTH * roundsLeft(run);
  if (RULE_WORTH[id]) return RULE_WORTH[id];
  const grown = def.grows ? grownTile(id, n, run, info) : { uid: -1, id, n };
  const put = (tiles) => ordered(tiles, (option) => info.passive({ tiles: option }));
  return (ADAPT[id] ?? 1) * info.passive({ tiles: put([...others, grown]) }) - (others.length === run.tiles.length ? 0 : info.passive({ tiles: put(others) }));
}

export function sortTiles(run, memory) {
  if (run.tiles.length < 2) return;
  const { passive } = appraise(run, memory);
  ordered(run.tiles, (option) => passive({ tiles: option })).forEach((t, i) => game.moveTile(run, t.uid, i));
}

export function goodShop(run, memory, archetype, log) {
  const like = ARCHETYPES[archetype];
  if (archetype === 'none') return;
  const { cols, rows } = STAGES[Math.min(STAGES.length - 1, Math.floor(run.round / ROUNDS_PER_STAGE))];
  const cells = cols * rows;
  for (let step = 0; step < 14; step++) {
    const info = appraise(run, memory);
    const offers = [];
    const mine = run.tiles.length >= TILE_SLOTS
      ? run.tiles.map((t) => ({ t, worth: tileWorth(run, info, t.id, t.n, run.tiles.filter((o) => o !== t), like) * like('tile', t.id) })).sort((a, b) => a.worth - b.worth)[0]
      : null;
    run.shop.tiles.forEach((o, i) => {
      if (o.sold) return;
      const others = mine ? run.tiles.filter((t) => t !== mine.t) : run.tiles;
      const worth = tileWorth(run, info, o.id, 0, others, like) * like('tile', o.id);
      const price = o.price - (mine ? game.tileResale(mine.t) : 0);
      offers.push({
        kind: 'tile', id: o.id, worth: worth - (mine ? mine.worth * 1.15 : 0), price: Math.max(1, price), gold: price,
        buy: () => { if (mine) { game.sellTile(run, mine.t.uid); log.sold(mine.t.id); } return game.buyTile(run, i); },
      });
    });
    run.shop.combos.forEach((o, i) => {
      if (o.sold) return;
      const worth = info.passive({ levels: { ...run.levels, [o.id]: run.levels[o.id] + 1 } }) * like('combo', o.id);
      offers.push({ kind: 'combo', id: o.id, worth, price: o.price, buy: () => game.buyCombo(run, i) });
    });
    const { special } = run.shop;
    if (!special.sold && run.specials.length < SPECIAL_SLOTS) {
      const extra = pieceOf({ uid: run.nextUid, id: special.id, value: 4 }, true);
      offers.push({ kind: 'special', id: special.id, worth: info.active({ extra }) * like('special', special.id), price: special.price, buy: () => game.buySpecial(run) });
    }
    if (run.chisel < game.CHISEL_MAX) {
      offers.push({ kind: 'chisel', id: 'chisel', worth: info.active({ charges: 1 }) * like('chisel', 'chisel'), price: game.chiselPrice(run), buy: () => game.buyChisel(run) });
    }
    for (const o of kilnOffers(run, cells)) offers.push({ ...o, worth: o.worth * like(o.kind, o.id) });

    if (step === 0) log.offers(offers);
    const rate = (o) => o.worth / (o.price + 1);
    const floor = roundsLeft(run) <= 2 ? 0.0005 : 0.006;
    offers.sort((a, b) => rate(b) - rate(a));
    const good = offers.filter((o) => rate(o) > floor);
    // Ánfora pays for gold kept in hand, so with it the bot only spends what is over its reserve
    const reserve = run.tiles.some((t) => t.id === 'amphora') && roundsLeft(run) > 3 ? Math.min(6, 2 * run.round) : 0;
    const next = good.find((o) => (o.gold ?? o.price) <= run.gold - reserve);
    const dream = good[0];
    // Save for something clearly better when it is within reach of the next payday
    if (dream && next && dream !== next && roundsLeft(run) > 2 && rate(dream) > 2 * rate(next) && run.gold + 5 >= dream.price && run.gold - next.price + 5 < dream.price) break;
    if (next) {
      if (!next.buy()) throw new Error(`refused ${next.kind} ${next.id}`);
      log.bought(next);
      sortTiles(run, memory);
      continue;
    }
    if (run.gold - reserve >= run.shop.refreshPrice + 5 && !dream) { game.refreshShop(run); log.refreshed(); continue; }
    if (run.gold - reserve >= run.shop.refreshPrice + 9) { game.refreshShop(run); log.refreshed(); continue; }
    break;
  }
}

// New player: never plans or compares the whole stall. It looks at two things it can pay and takes the one
// that would have scored more on its last boards; dice for the kiln are picked at random
export function weakShop(run, memory, rng, log) {
  for (let step = 0; step < 12; step++) {
    const info = appraise(run, memory);
    const die = () => pick(rng, run.bag).uid;
    // With every slot taken it only trades its worst tile for one that looks better
    const value = (id, owned) => tileWorth(run, info, id, owned?.n ?? 0, owned ? run.tiles.filter((t) => t !== owned) : run.tiles, () => 1);
    const worst = run.tiles.length < TILE_SLOTS ? null : run.tiles.map((t) => [value(t.id, t), t]).sort((a, b) => a[0] - b[0])[0][1];
    const { special } = run.shop;
    const extra = () => pieceOf({ uid: run.nextUid, id: special.id, value: 4 }, true);
    const offers = [
      ...run.shop.tiles.map((o, i) => ({ kind: 'tile', id: o.id, price: o.price, weight: 4, ok: !o.sold && (!worst || value(o.id) > value(worst.id, worst)), worth: () => value(o.id), buy: () => { if (worst) game.sellTile(run, worst.uid); return game.buyTile(run, i); } })),
      ...run.shop.combos.map((o, i) => ({ kind: 'combo', id: o.id, price: o.price, weight: 3, ok: !o.sold, worth: () => info.passive({ levels: { ...run.levels, [o.id]: run.levels[o.id] + 1 } }), buy: () => game.buyCombo(run, i) })),
      { kind: 'special', id: special.id, price: special.price, weight: 4, ok: !special.sold && run.specials.length < SPECIAL_SLOTS, worth: () => info.active({ extra: extra() }), buy: () => game.buySpecial(run) },
      { kind: 'chisel', id: 'chisel', price: game.chiselPrice(run), weight: 1, ok: run.chisel < game.CHISEL_MAX, worth: () => info.active({ charges: 1 }), buy: () => game.buyChisel(run) },
      ...['stoke', 'stamp', 'fuse'].map((r) => ({ kind: r, id: r, price: game.kilnPrice(run, r), weight: 1, ok: true, worth: () => 0.01, buy: () => (r === 'fuse' ? game.fuse(run, die(), die()) : game[r](run, die())) })),
    ].filter((o) => o.ok);
    if (step === 0) log.offers(offers);
    const payable = offers.filter((o) => o.price <= run.gold);
    if (!payable.length || random(rng) < 0.1) break;
    const looked = [0, 1].map(() => pickWeighted(rng, payable, (o) => o.weight));
    const choice = looked[0] === looked[1] || looked[0].worth() >= looked[1].worth() ? looked[0] : looked[1];
    if (choice.buy()) log.bought(choice);
  }
}
