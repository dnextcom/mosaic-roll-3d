// npm run sim -- [--runs 200] [--bots balanced,weak] [--bags classic] [--levels 1] [--seed 1] [--workers 3]
//                [--endless 0] [--targets 45,60,...] [--json file]
// Levels go from 1 to 6. With several bags or levels it prints a table of win rates first
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BAGS, BOSSES, COMBOS, ENDLESS_GROWTH, FINAL_ROUND, LEVELS, RECIPES, SPECIALS, TILES } from '../core/catalog.js';
import { BOTS, SHOPPERS } from './play.js';
import { runJobs } from './pool.js';

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '200' },
    bots: { type: 'string', default: 'balanced,weak' },
    bags: { type: 'string', default: 'classic' },
    levels: { type: 'string', default: '1' },
    seed: { type: 'string', default: '1' },
    workers: { type: 'string', default: '3' },
    endless: { type: 'string', default: '0' },
    targets: { type: 'string' },
    json: { type: 'string' },
  },
});
const list = (text, valid) => {
  const chosen = text === 'all' ? valid : text.split(',');
  const wrong = chosen.filter((c) => !valid.includes(c));
  if (wrong.length) throw new Error(`unknown ${wrong}: choose among ${valid}`);
  return chosen;
};
const runs = Number(args.runs);
const seed = Number(args.seed);
const endless = Number(args.endless);
const bots = list(args.bots, Object.keys(BOTS));
const bags = list(args.bags, Object.keys(BAGS));
const levels = list(args.levels, LEVELS.map((_, i) => String(i + 1))).map((n) => n - 1);
const ease = Object.fromEntries(Object.entries(BOSSES).map(([id, b]) => [id, b.ease ?? 1]));
const numbers = args.targets ? { targets: args.targets.split(',').map(Number), ease, growth: ENDLESS_GROWTH } : null;

const sum = (values) => values.reduce((a, b) => a + b, 0);
const average = (values) => (values.length ? sum(values) / values.length : 0);
const percent = (x, digits = 0) => `${(100 * x).toFixed(digits)}%`;
// 95% interval of a rate (Wilson, that also holds near 0% and 100%), as its longest side
function margin(p, n) {
  const z = 1.96 ** 2 / n;
  const centre = (p + z / 2) / (1 + z);
  const half = Math.sqrt(z * p * (1 - p) + z * z / 4) / (1 + z);
  return Math.max(p - centre + half, centre + half - p);
}
const rate = (won) => `${percent(average(won))}±${percent(margin(average(won), won.length))}`;
const row = (name, cells, width = 7) => console.log(name.padEnd(24) + cells.map((c) => String(c).padStart(width)).join(''));
const title = (text) => console.log(`\n== ${text}`);
const rounds = Array.from({ length: FINAL_ROUND + endless }, (_, i) => i + 1);

const jobs = [];
for (const bag of bags) for (const difficulty of levels) for (const bot of bots) for (let i = 0; i < runs; i++) jobs.push({ bot, seed: seed + i, options: { bag, difficulty, endless, numbers } });
const started = Date.now();
const results = await runJobs(jobs, {
  workers: Number(args.workers),
  onProgress: (done, all) => { if (process.stderr.isTTY && done % 10 === 0) process.stderr.write(`\r${done}/${all}`); },
});
if (args.json) writeFileSync(args.json, JSON.stringify(results));
const of = (bot, bag, difficulty) => results.filter((r) => r.bot === bot && (!bag || (r.bag === bag && r.difficulty === difficulty)));
console.log(`${runs} runs of each kind, seeds ${seed} to ${seed + runs - 1}, ${Math.round((Date.now() - started) / 1000)} s`);

if (bags.length * levels.length > 1) {
  for (const bot of bots) {
    title(`Win rate of ${bot} by bag and level (95% interval)`);
    row('', levels.map((l) => `level ${l + 1}`), 11);
    for (const bag of bags) row(bag, levels.map((l) => rate(of(bot, bag, l).map((r) => r.won))), 11);
  }
}

for (const bag of bags) {
  for (const difficulty of levels) {
    console.log(`\n######## ${BAGS[bag].name}, level ${difficulty + 1}`);
    title('Win rate, runs that beat rounds 1, 4, 8 and 12, purchases per shop, and gold');
    row('', ['win', '±', 'R1', 'R4', 'R8', 'R12', 'buys', 'rolls', 'bakes', 'earned', 'spent', 'idle', '>15']);
    for (const bot of bots) {
      const all = of(bot, bag, difficulty);
      const win = average(all.map((r) => r.won));
      const beat = (n) => percent(average(all.map((r) => r.round >= n)));
      const idle = all.flatMap((r) => r.idle);
      const shops = Math.max(1, sum(all.map((r) => r.shops.length)));
      row(bot, [
        percent(win), percent(margin(win, runs)), beat(1), beat(4), beat(8), beat(12), (sum(all.flatMap((r) => r.shops)) / shops).toFixed(2),
        (sum(all.map((r) => r.refreshes)) / shops).toFixed(2), (sum(all.map((r) => r.bakes.length)) / shops).toFixed(2),
        average(all.map((r) => r.earned)).toFixed(0), average(all.map((r) => r.spent)).toFixed(0), average(idle).toFixed(1), percent(average(idle.map((g) => g > 15))),
      ]);
    }

    title('Runs lost in each round, % of all runs');
    row('', rounds, 5);
    for (const bot of bots) row(bot, rounds.map((n) => Math.round(100 * average(of(bot, bag, difficulty).map((r) => r.last === n && r.scores.at(-1) < r.targets.at(-1))))), 5);

    title('Runs lost in each kind of round, % of those that got there');
    row('', ['plain', ...Object.keys(BOSSES)], 9);
    for (const bot of bots) {
      const all = of(bot, bag, difficulty);
      const share = (boss) => {
        const faced = all.flatMap((r) => r.bosses.map((b, i) => (b === boss ? [r.scores[i] < r.targets[i] ? 1 : 0] : []))).flat();
        return faced.length ? percent(average(faced), 1) : '-';
      };
      row(bot, [share(null), ...Object.keys(BOSSES).map(share)], 9);
    }

    title('Turns used and gold left after each shop');
    row('', rounds, 6);
    for (const bot of bots) {
      const all = of(bot, bag, difficulty);
      const at = (key, n) => { const values = all.map((r) => r[key][n - 1]).filter((v) => v !== undefined); return values.length ? average(values).toFixed(1) : '-'; };
      row(`${bot} turns`, rounds.map((n) => at('turns', n)), 6);
      row(`${bot} gold`, rounds.map((n) => at('idle', n)), 6);
    }

    if (endless) {
      title(`Rounds beaten after round ${FINAL_ROUND}, by the runs that won`);
      row('', ['runs', 'p10', 'p25', 'median', 'p75', 'p90'], 8);
      for (const bot of bots) {
        const extra = of(bot, bag, difficulty).filter((r) => r.won).map((r) => r.round - FINAL_ROUND).sort((a, b) => a - b);
        if (extra.length) row(bot, [extra.length, ...[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => extra[Math.floor(p * (extra.length - 1))])], 8);
      }
    }
  }
}

// Late purchases belong to runs that were going well, so each one is compared with the runs of the same kind that
// also got as far as that shop
const shoppers = results.filter((r) => SHOPPERS.includes(r.bot));
if (shoppers.length) {
  const kindOf = (r) => `${r.bot}|${r.bag}|${r.difficulty}`;
  const known = new Map();
  const expected = (r, n) => {
    const key = `${kindOf(r)}|${n}`;
    if (!known.has(key)) known.set(key, average(shoppers.filter((o) => kindOf(o) === kindOf(r) && o.round >= n).map((o) => o.won)));
    return known.get(key);
  };
  const items = new Map();
  const names = { tile: TILES, unique: SPECIALS, recipe: RECIPES, combo: COMBOS, tool: { chisel: {}, turn: {} } };
  for (const [kind, ids] of Object.entries(names)) for (const id of Object.keys(ids)) items.set(`${kind}:${id}`, { kind, id, offered: 0, buys: 0, gains: [], rounds: [], won: [], expected: [] });
  for (const r of shoppers) {
    const seen = new Set();
    for (const [, kind, id, payable] of r.offers) if (payable) items.get(`${kind}:${id}`).offered++;
    for (const [, kind, id, gain] of r.gains) items.get(`${kind}:${id}`).gains.push(gain);
    for (const [n, kind, id] of r.buys) {
      const item = items.get(`${kind}:${id}`);
      item.buys++;
      item.rounds.push(n);
      if (seen.has(item)) continue;
      seen.add(item);
      item.won.push(r.won);
      item.expected.push(expected(r, n));
    }
  }
  for (const kind of Object.keys(names)) {
    title(`${kind}: ${shoppers.length} runs of the bots that buy. gain: points it adds to a rehearsed round when offered. win against runs that reached the same shop`);
    row('', ['offered', 'bought', 'rate', 'gain', 'round', 'runs', 'win', 'expect', 'diff', '±'], 9);
    for (const item of [...items.values()].filter((i) => i.kind === kind).sort((a, b) => average(b.gains) - average(a.gains))) {
      const win = average(item.won);
      const wait = average(item.expected);
      row(item.id, [
        item.offered, item.buys, item.offered ? percent(item.buys / item.offered) : '-', item.gains.length ? percent(average(item.gains), 1) : '-',
        ...(item.buys ? [average(item.rounds).toFixed(1), item.won.length, percent(win), percent(wait), percent(win - wait, 1), percent(margin(win, item.won.length), 1)] : ['-', '-', '-', '-', '-', '-']),
      ], 9);
    }
  }
  title('Combos scored per run, and level they end with');
  row('', ['per run', 'level'], 9);
  for (const id of Object.keys(COMBOS)) row(id, [average(shoppers.map((r) => r.uses[id])).toFixed(1), average(shoppers.map((r) => r.levels[id])).toFixed(2)], 9);
}
