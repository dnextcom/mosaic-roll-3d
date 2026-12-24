// npm run sim -- [--runs 100] [--bots balanced,weak] [--seed 1] [--workers 2] [--json file]
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { COMBOS, FINAL_ROUND, SPECIALS, TARGETS, TILES } from '../core/catalog.js';
import { ALL_ARCHETYPES, BOTS } from './play.js';
import { runJobs } from './pool.js';

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '100' },
    bots: { type: 'string', default: Object.keys(BOTS).join() },
    seed: { type: 'string', default: '1' },
    workers: { type: 'string', default: '2' },
    json: { type: 'string' },
  },
});
const runs = Number(args.runs);
const bots = args.bots.split(',');
const rounds = Array.from({ length: FINAL_ROUND }, (_, i) => i + 1);

const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const percent = (x, digits = 0) => `${(100 * x).toFixed(digits)}%`;
const error = (p, n) => 1.96 * Math.sqrt(Math.max(p * (1 - p), 1 / (4 * n)) / n);
const row = (name, cells, width = 7) => console.log(name.padEnd(22) + cells.map((c) => String(c).padStart(width)).join(''));
const title = (text) => console.log(`\n== ${text}`);

const jobs = bots.flatMap((bot) => Array.from({ length: runs }, (_, i) => ({ bot, seed: Number(args.seed) + i })));
const started = Date.now();
const results = await runJobs(jobs, {
  workers: Number(args.workers),
  onProgress: (done, all) => { if (process.stderr.isTTY && done % 10 === 0) process.stderr.write(`\r${done}/${all}`); },
});
if (args.json) writeFileSync(args.json, JSON.stringify(results));
const of = (bot) => results.filter((r) => r.bot === bot);

console.log(`${runs} runs per bot, seeds ${args.seed}-${Number(args.seed) + runs - 1}, ${Math.round((Date.now() - started) / 1000)} s`);

title('Win rate (95% interval) and share of runs that beat a round');
row('bot', ['win', '+-', 'R1', 'R4', 'R8', 'R12', 'buys', 'idle', '>15', 'rolls']);
for (const bot of bots) {
  const list = of(bot);
  const win = average(list.map((r) => r.won));
  const beat = (n) => percent(average(list.map((r) => r.round >= n)));
  const idle = list.flatMap((r) => r.idle);
  row(bot, [
    percent(win), percent(error(win, runs)), beat(1), beat(4), beat(8), beat(12),
    average(list.flatMap((r) => r.perShop)).toFixed(2), average(idle).toFixed(1), percent(average(idle.map((g) => g > 15))),
    average(list.map((r) => r.refreshes)).toFixed(1),
  ]);
}

title('Runs lost in each round, % of all runs');
row('bot', rounds, 5);
for (const bot of bots) row(bot, rounds.map((n) => Math.round(100 * average(of(bot).map((r) => !r.won && r.last === n)))), 5);

title('Average score over target when a round ends (1 = just enough)');
row('target', TARGETS, 6);
for (const bot of bots) {
  row(bot, rounds.map((n) => {
    const list = of(bot).filter((r) => r.totals.length >= n);
    return list.length ? average(list.map((r) => r.totals[n - 1] / TARGETS[n - 1])).toFixed(2) : '-';
  }), 6);
}

title('Average turns used per round');
for (const bot of bots) {
  row(bot, rounds.map((n) => {
    const list = of(bot).filter((r) => r.turns.length >= n);
    return list.length ? average(list.map((r) => r.turns[n - 1])).toFixed(1) : '-';
  }), 6);
}

// Late purchases belong to runs that were going well, so each one is compared with the runs of the same bot
// that also got as far as that shop
const shoppers = results.filter((r) => ALL_ARCHETYPES.includes(r.bot));
const expected = new Map();
for (const bot of ALL_ARCHETYPES) {
  for (const n of rounds) expected.set(`${bot}${n}`, average(shoppers.filter((r) => r.bot === bot && r.round >= n).map((r) => r.won)));
}
const items = new Map();
const item = (kind, id) => {
  const key = `${kind}:${id}`;
  if (!items.has(key)) items.set(key, { offered: 0, buys: 0, runs: new Set(), won: [], expected: [], round: [] });
  return items.get(key);
};
for (const id of Object.keys(TILES)) item('tile', id);
for (const id of Object.keys(SPECIALS)) item('special', id);
for (const id of Object.keys(COMBOS)) item('combo', id);
shoppers.forEach((r, index) => {
  for (const [, kind, id, payable] of r.offered) if (payable) item(kind, id).offered++;
  for (const [n, kind, id] of r.buys) {
    const it = item(kind, id);
    it.buys++;
    it.round.push(n);
    if (it.runs.has(index)) continue;
    it.runs.add(index);
    it.won.push(r.won);
    it.expected.push(expected.get(`${r.bot}${n}`));
  }
});

if (shoppers.length) {
  title(`Purchases by the ${shoppers.length} runs of the buying bots (win rate against runs that reached the same shop)`);
  row('item', ['offered', 'buys', 'rate', 'runs', 'round', 'win', 'expect', 'diff', '+-'], 8);
  for (const [key, it] of [...items].sort((a, b) => a[0].split(':')[0].localeCompare(b[0].split(':')[0]) || b[1].buys / (b[1].offered || 1) - a[1].buys / (a[1].offered || 1))) {
    const win = average(it.won); const expect = average(it.expected);
    row(key, [
      it.offered, it.buys, it.offered ? percent(it.buys / it.offered) : '-', percent(it.runs.size / shoppers.length),
      it.buys ? average(it.round).toFixed(1) : '-', ...(it.buys ? [percent(win), percent(expect), percent(win - expect), percent(error(win, it.runs.size))] : ['-', '-', '-', '-']),
    ], 8);
  }
  title('Combos scored per run and win rate of the runs that used them most (top third) and least (bottom third)');
  row('combo', ['per run', 'top', 'bottom'], 9);
  for (const id of Object.keys(COMBOS)) {
    const perRound = shoppers.map((r) => ({ won: r.won, n: r.uses[id] / r.totals.length })).sort((a, b) => b.n - a.n);
    const third = Math.ceil(perRound.length / 3);
    row(id, [average(shoppers.map((r) => r.uses[id])).toFixed(1), percent(average(perRound.slice(0, third).map((r) => r.won))), percent(average(perRound.slice(-third).map((r) => r.won)))], 9);
  }
}
