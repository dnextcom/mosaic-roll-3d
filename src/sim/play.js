import { MAX_FACE, STOKE } from '../core/catalog.js';
import * as game from '../core/run.js';
import { GOOD, newMemory, playGoodTurn, playWeakTurn } from './placement.js';
import { goodShop, weakShop } from './shopping.js';

export const BOTS = {
  balanced: { skill: 'good', shop: 'balanced' },
  pairs: { skill: 'good', shop: 'pairs' },
  trios: { skill: 'good', shop: 'trios' },
  straights: { skill: 'good', shop: 'straights' },
  colour: { skill: 'good', shop: 'colour' },
  kiln: { skill: 'good', shop: 'kiln' },
  tiles: { skill: 'good', shop: 'tiles' },
  none: { skill: 'good', shop: 'none' },
  weak: { skill: 'weak', shop: 'naive' },
  weakSmart: { skill: 'weak', shop: 'balanced' },
  goodNaive: { skill: 'good', shop: 'naive' },
  weakNone: { skill: 'weak', shop: 'none' },
};
export const ALL_ARCHETYPES = ['balanced', 'pairs', 'trios', 'straights', 'colour', 'kiln', 'tiles'];

function remember(run, memory, snap, result) {
  memory.points += 0.3 * (Math.max(5, result.points) - memory.points);
  memory.mult += 0.3 * (result.mult - memory.mult);
  memory.lines = (memory.lines ?? 3) * 0.7 + 0.9 * result.combos.filter((c) => c.id === 'line').length;
  if (result.total) memory.turns.push(snap);
  while (memory.turns.length > 5) memory.turns.shift();
}

const typicalOf = (memory) => ({ points: memory.points, mult: memory.mult });

export function playTurn(run, bot, memory, rng) {
  const at = { board: { ...run.board }, round: run.round, turn: run.turn, maxTurns: run.maxTurns, gold: run.gold };
  const played = bot.skill === 'weak' ? playWeakTurn(run, memory, rng) : playGoodTurn(run, Object.assign(memory, { typical: typicalOf(memory) }), rng, bot.settings ?? GOOD);
  const { total } = game.preview(run);
  if (total !== played.expected && !run.tiles.some((t) => t.id === 'mason')) throw new Error(`fast scorer ${played.expected} != ${total}`);
  const { turn } = played;
  const snap = { ...at, base: turn.base, dice: turn.dice, at: [...played.at], charges: turn.charges };
  const result = game.endTurn(run);
  remember(run, memory, snap, result);
  return result;
}

// Infinity is only used by the simulator to keep a round going and does not survive JSON
const reloaded = (run) => ({ ...JSON.parse(JSON.stringify(run)), target: run.target });
const sum = (list) => list.reduce((a, b) => a + b, 0);

// Free gift at the start, to measure what one thing is worth on its own
function give(run, { tile, special, level, chisel, bake, times = 1 }) {
  if (tile) run.tiles.push({ uid: run.nextUid++, id: tile, n: 0 });
  if (special) run.specials.push({ uid: run.nextUid++, id: special, value: 1 + (run.nextUid % 6), used: false });
  if (chisel) { run.chisel += chisel; run.chiselLeft += chisel; }
  if (level) run.levels[level] += 2;
  for (let i = 0; bake && i < times; i++) {
    const [a, ...rest] = [...run.bag].sort((x, y) => sum(x.faces) - sum(y.faces));
    const b = rest.find((d) => d.colors.every((c) => !a.colors.includes(c))) ?? rest[0];
    if (bake === 'fuse') { Object.assign(a, game.fusedDie(a, b)); run.bag.splice(run.bag.indexOf(b), 1); }
    if (bake === 'stoke') a.faces = a.faces.map((f) => Math.min(MAX_FACE, f + STOKE));
    if (bake === 'stamp') a.faces = [...a.faces.slice(1), a.faces[5]];
  }
  // The first pile was dealt before the gift
  if (bake) { run.pile = run.bag.map((d) => d.uid); run.hand = run.pile.splice(0, run.handSize).map((uid) => { const d = run.bag.find((o) => o.uid === uid); return { uid, face: 0, value: d.faces[uid % 6], faces: d.faces, colors: d.colors }; }); }
}

// measure: never stops at the target, plays the three turns and keeps the total of every round
export function playRun(seed, botName, { measure = false, grant = null, check = null, reload = false, settings = null, targets = null } = {}) {
  const bot = { ...BOTS[botName], ...(settings && BOTS[botName].skill === 'good' ? { settings: { ...GOOD, ...settings } } : {}) };
  let run = game.createRun(seed);
  const rng = { rng: seed * 7919 + 13 };
  const memory = newMemory();
  const stats = { seed, bot: botName, won: false, round: 0, totals: [], turns: [], bosses: [], idle: [], buys: [], offered: [], refreshes: 0, perShop: [], uses: null, earned: 0 };
  let count = 0;
  const log = {
    offers: (list) => list.forEach((o) => stats.offered.push([run.round, o.kind, o.id, o.price <= run.gold ? 1 : 0])),
    bought: (o) => { count++; stats.buys.push([run.round, o.kind, o.id, o.price]); },
    sold: () => {},
    refreshed: () => { stats.refreshes++; },
  };
  if (grant) give(run, grant);
  const setTarget = () => { if (targets) run.target = targets[run.round - 1]; if (measure) { stats.real = run.target; run.target = Infinity; } };
  setTarget();
  for (;;) {
    while (run.phase === 'play') {
      if (measure && run.turn === run.maxTurns) run.target = -1;
      playTurn(run, bot, memory, rng);
      check?.(run);
      if (reload) run = reloaded(run);
    }
    stats.totals.push(run.score);
    stats.turns.push(run.turn);
    if (run.boss) stats.bosses.push(run.boss);
    if (run.phase === 'lost') break;
    stats.round = run.round;
    if (run.phase === 'won') { stats.won = true; break; }
    stats.earned += run.income.base + run.income.extra.reduce((n, e) => n + e.gold, 0);
    count = 0;
    if (bot.shop === 'naive') weakShop(run, memory, rng, log);
    else goodShop(run, memory, bot.shop, log);
    check?.(run);
    stats.perShop.push(count);
    stats.idle.push(run.gold);
    game.nextRound(run);
    setTarget();
  }
  stats.uses = { ...run.uses };
  stats.tiles = run.tiles.map((t) => t.id);
  stats.specials = run.specials.map((s) => s.id);
  stats.levels = { ...run.levels };
  stats.bag = run.bag.length;
  stats.last = run.round;
  return stats;
}
