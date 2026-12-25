// Whole runs played by a bot, with a record of what happened
import { BAGS, FINAL_ROUND, levelRules, tileRules } from '../core/catalog.js';
import * as game from '../core/run.js';
import { newMemory, playGoodTurn, playRandomTurn, playWeakTurn, remember } from './placement.js';
import { SHOP, goodShop, weakShop } from './shopping.js';

// The good player searches a while where to put its dice, imagines a couple of rounds for each offer and is often
// wrong about what a piece is worth. The expert does the same without mistakes and with more time: it is the ceiling
const HUMAN = { settings: { kicks: 3, samples: 0 }, shopping: { rounds: 2, error: 0.7 } };
const good = (shop) => ({ player: 'good', shop, ...HUMAN });
export const BOTS = {
  balanced: good('balanced'),
  pairs: good('pairs'),
  straights: good('straights'),
  colour: good('colour'),
  uniques: good('uniques'),
  kiln: good('kiln'),
  none: good('none'),
  expert: { player: 'good', shop: 'balanced' },
  weak: { player: 'weak', shop: 'weak' },
  random: { player: 'random', shop: 'weak' },
  // Half and half, to tell what matters more, placing or buying
  buyer: { player: 'weak', shop: 'balanced', shopping: HUMAN.shopping },
  placer: { player: 'good', shop: 'weak', settings: HUMAN.settings },
};
export const SHOPPERS = ['balanced', 'pairs', 'straights', 'colour', 'uniques', 'kiln', 'expert'];

const PLAYERS = { good: playGoodTurn, weak: playWeakTurn, random: playRandomTurn };

// before: called when the dice are on the board, just before scoring them
export function playTurn(run, bot, memory, rng, settings, before = () => {}) {
  const { expected } = PLAYERS[bot.player](run, memory, rng, settings);
  const { total } = game.preview(run);
  if (total !== expected) throw new Error(`the fast scorer says ${expected} and the game ${total}: ${JSON.stringify(run)}`);
  before();
  const result = game.endTurn(run);
  remember(memory, result);
  return result;
}

// Same sum as the game, with other numbers to try them out without touching the catalogue
function targetFrom({ targets, ease = {}, growth }, run) {
  const past = run.round - targets.length;
  const base = past <= 0 ? targets[run.round - 1] : Math.round((targets.at(-1) * growth ** past) / 10) * 10;
  return Math.round((base * (ease[run.boss] ?? 1) * levelRules(run.difficulty, run.bagId).target * (BAGS[run.bagId].target ?? 1)) / 5) * 5;
}

// numbers: targets, ease and growth instead of the ones of the catalogue. endless: rounds to play after winning.
// measure: nobody loses, every round is played to its last turn and pays as if it had stopped at its target.
// check(run): called after every step. reload: saves and restores the run at every step
export function playRun(seed, name, { bag = 'classic', difficulty = 0, numbers = null, endless = 0, measure = false, settings, shopping, check = () => {}, reload = false } = {}) {
  const bot = BOTS[name];
  const rng = { rng: (seed * 7919 + 13) | 0 };
  const memory = { ...newMemory(), unused: 0.5 };
  let run = game.createRun(seed, { bag, difficulty });
  const stats = {
    seed, bot: name, bag, difficulty, won: false, round: 0, last: 0, lostTo: null,
    // paths: score after each turn of every round
    scores: [], paths: [], targets: [], turns: [], bosses: [], idle: [], spent: 0, earned: 0, refreshes: 0, shops: [], buys: [], offers: [], gains: [], bakes: [],
  };
  const offers = new Map();
  const log = {
    // Each offer counts once per shop, and as payable if it was at any moment
    offer: (kind, id, payable) => { const key = `${run.round}:${kind}:${id}`; offers.set(key, offers.get(key) || payable); },
    bought: (kind, id, cost) => { stats.buys.push([run.round, kind, id, cost]); stats.spent += cost; stats.shops[stats.shops.length - 1]++; },
    gain: (kind, id, gain) => { stats.gains.push([run.round, kind, id, Math.round(gain * 1000) / 1000]); },
    refreshed: (price) => { stats.refreshes++; stats.spent += price; },
    baked: (recipe, price) => { stats.buys.push([run.round, 'recipe', recipe, price]); stats.bakes.push([run.round, recipe]); stats.spent += price; },
  };
  const step = () => { check(run); if (reload) run = JSON.parse(JSON.stringify(run)); };
  const begin = () => { if (numbers) run.target = targetFrom(numbers, run); };
  begin();
  step();
  for (;;) {
    const { target } = run;
    let reached = 0;
    const path = [];
    while (run.phase === 'play') {
      if (measure) run.target = Infinity;
      playTurn(run, bot, memory, rng, { ...bot.settings, ...settings }, () => { if (measure && run.turn === run.maxTurns) run.target = -1; });
      path.push(run.score);
      if (!reached && run.score >= target) reached = run.turn - (run.phase === 'play' ? 1 : 0);
      if (!measure) step();
    }
    if (measure && reached) {
      const saved = run.maxTurns - reached;
      const { patience = 0 } = tileRules(run.tiles);
      const { lean } = levelRules(difficulty);
      const extra = lean && !patience ? Math.floor(saved / 2) : saved * (lean ? patience : 1 + patience);
      run.gold += extra;
      run.income.total += extra;
    }
    stats.scores.push(run.score);
    stats.paths.push(path);
    stats.targets.push(target);
    stats.turns.push(measure ? reached : run.turn);
    stats.bosses.push(run.boss);
    stats.last = run.round;
    if (run.phase === 'lost') { stats.lostTo = run.boss; break; }
    stats.round = run.round;
    memory.unused += 0.3 * ((measure ? run.maxTurns - (reached || run.maxTurns) : run.maxTurns - run.turn) - memory.unused);
    if (run.phase === 'won') {
      stats.won = true;
      if (!endless) break;
      game.keepPlaying(run);
    }
    if (run.round >= FINAL_ROUND + endless) break;
    stats.shops.push(0);
    if (bot.shop === 'weak') weakShop(run, memory, rng, log, shopping?.looks); else goodShop(run, memory, bot.shop, rng, log, { ...SHOP, ...bot.shopping, ...shopping });
    stats.idle.push(run.gold);
    step();
    game.nextRound(run);
    begin();
    step();
  }
  // Runs start without gold, so whatever is not there was spent
  stats.earned = run.gold + stats.spent;
  stats.offers = [...offers].map(([key, payable]) => [...key.split(':'), payable ? 1 : 0]);
  Object.assign(stats, {
    uses: { ...run.uses }, levels: { ...run.levels }, chisel: run.chisel, tiles: run.tiles.map((t) => t.id), uniques: run.specials.map((s) => s.id),
    // Recipes done on each die, the most worked one first
    dice: run.bag.map((d) => Object.values(d.baked).reduce((a, b) => a + b, 0)).filter(Boolean).sort((a, b) => b - a),
  });
  return stats;
}
