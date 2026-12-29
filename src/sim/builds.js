// How far each build gets once its pieces have been found. Luck with the shop decides a lot of a run, so here everything
// is on sale and the same gold buys what helps most: first pieces of the build, and the last part of it anything, as any
// player would. Then all of them play the same rounds.
// npm run builds -- [--runs 40] [--builds pairs,mono] [--gold 45,105,170] [--rare]   --rare: also epic and legendary tiles
import { parseArgs } from 'node:util';
import { BOSSES, COMBOS, RECIPES, SPECIALS, TILES, comboPrice, comboRound, levelRules } from '../core/catalog.js';
import * as game from '../core/run.js';
import { newMemory } from './placement.js';
import { playTurn } from './play.js';
import { BUILDS, Rehearsal, withTile } from './shopping.js';

export const DIFFICULTY = 3;
// First round of the last three boards, played with what has been bought until then
export const STAGES_AT = [5, 9, 13];
const BOT = { player: 'good', settings: { kicks: 3, samples: 0 } };
const HARD_TO_FIND = ['epic', 'legendary'];
// Parts the gold and the bakes are spent in, and how many of them go only for the build
const PARTS = 5;
const OWN = 3;

const allowed = (build, id, kind) => build === 'any' || id in BUILDS[build] || kind in BUILDS[build];

// Everything the build could buy now, as if the shop had it
function offers(run, build, rare) {
  const rules = levelRules(DIFFICULTY);
  const list = [];
  if (run.tiles.length < rules.tiles) {
    for (const [id, { price, rarity }] of Object.entries(TILES)) {
      if (!allowed(build, id, 'tile') || run.tiles.some((t) => t.id === id) || (!rare && HARD_TO_FIND.includes(rarity))) continue;
      list.push({ id, price, change: { tiles: withTile(run.tiles, id) }, buy: () => { run.tiles = withTile(run.tiles, id).map((t, i) => ({ ...t, uid: 9000 + i })); } });
    }
  }
  for (const id of Object.keys(COMBOS)) {
    if (!allowed(build, id, 'combo') || comboRound(id) > run.round + 1) continue;
    const levels = { ...run.levels, [id]: run.levels[id] + 1 };
    list.push({ id, price: comboPrice(id, run.levels[id]), change: { levels }, buy: () => { run.levels = levels; } });
  }
  // One for each boss beaten
  if (run.specials.length < Math.min(rules.specials, Math.floor(run.round / 4))) {
    for (const id of Object.keys(SPECIALS)) {
      if (!allowed(build, id, 'unique') || run.specials.some((s) => s.id === id)) continue;
      const specials = [...run.specials, { uid: 8000 + run.specials.length, id, face: 0, value: SPECIALS[id].faces[0], used: false }];
      list.push({ id, price: SPECIALS[id].price, change: { specials }, buy: () => { run.specials = specials; } });
    }
  }
  const tool = game.toolOffer(run);
  if (tool && allowed(build, tool.id, 'tool')) {
    list.push({ id: tool.id, price: tool.price, change: tool.id === 'chisel' ? { chisel: run.chisel + 1 } : { extraTurns: 1 }, buy: () => { if (tool.id === 'chisel') run.chisel++; else run.extraTurns = 1; } });
  }
  return list;
}

// Half of the visits to the kiln offer something the build wants. One without a couple of recipes of its own takes any
function bakeAll(run, build, rng, times) {
  const own = Object.keys(RECIPES).filter((id) => allowed(build, id, 'recipe'));
  const recipes = own.length > 1 ? own : Object.keys(RECIPES);
  const colors = ['cobalt', 'saffron', 'emerald', 'clay'];
  for (let n = 0; n < times && recipes.length; n++) {
    const rehearsal = new Rehearsal(run, rng, 3);
    let best = null;
    for (const die of run.bag) {
      for (const recipe of recipes) {
        for (const color of recipe === 'dye' && !die.baked.dye ? colors : [undefined]) {
          run.shop = { recipes: [recipe] };
          const result = game.tryBake(run, die.uid, recipe, color);
          if (!result) continue;
          const gain = rehearsal.gain({ bag: run.bag.map((d) => (d === die ? result : d)) }, (points) => points, best?.gain ?? 0, die.uid);
          if (gain > (best?.gain ?? 0)) best = { gain, die, result };
        }
      }
    }
    if (!best) break;
    Object.assign(best.die, best.result);
  }
}

// The share of the target that the build scores in a round, on average, and what it is made of
export function assemble(build, { stage, gold, seed, rare = false, rounds = 3 }) {
  const rng = { rng: (seed * 7919 + stage * 31) | 0 };
  const run = game.createRun(seed, { difficulty: DIFFICULTY });
  // The bag grows by one die each round
  while (run.round < STAGES_AT[stage] - 1) { run.target = 0; game.endTurn(run); if (run.phase === 'won') game.keepPlaying(run); game.nextRound(run); }
  let left = gold;
  // It buys a bit, bakes a bit, and so on, as pieces make each other better
  const bakes = Math.floor((STAGES_AT[stage] - 1) / 2);
  for (let part = 1; part <= PARTS; part++) {
    const wanted = part <= OWN ? build : 'any';
    for (;;) {
      if (left < gold * (1 - part / PARTS)) break;
      const rehearsal = new Rehearsal(run, rng, 4);
      let best = null;
      for (const offer of offers(run, wanted, rare)) {
        if (offer.price > left) continue;
        const rate = rehearsal.gain(offer.change, (points) => points) / offer.price;
        if (!best || rate > best.rate) best = { rate, offer };
      }
      if (!best || best.rate <= 0) break;
      best.offer.buy();
      left -= best.offer.price;
    }
    bakeAll(run, wanted, rng, Math.floor((bakes * part) / PARTS) - Math.floor((bakes * (part - 1)) / PARTS));
  }
  const memory = { ...newMemory(), unused: 0.5 };
  let share = 0;
  for (let n = 0; n < rounds; n++) {
    const copy = structuredClone(run);
    Object.assign(copy, { rng: (seed * 104729 + n * 7 + stage) | 0, round: STAGES_AT[stage] - 1, phase: 'shop' });
    copy.nextBoss = Object.keys(BOSSES)[0];
    game.nextRound(copy);
    const { target } = copy;
    copy.target = 1e9;
    let score = 0;
    while (copy.phase === 'play') { playTurn(copy, BOT, memory, rng, BOT.settings); ({ score } = copy); }
    share += score / target / rounds;
  }
  return { share, tiles: run.tiles.map((t) => t.id), levels: run.levels, specials: run.specials.map((s) => s.id), chisel: run.chisel, turns: run.extraTurns, baked: run.bag.flatMap((d) => Object.keys(d.baked)), left };
}

async function main() {
  const { values: args } = parseArgs({ options: { runs: { type: 'string', default: '40' }, builds: { type: 'string' }, gold: { type: 'string', default: '45,105,170' }, rare: { type: 'boolean', default: false }, seed: { type: 'string', default: '1' } } });
  const golds = args.gold.split(',').map(Number);
  const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const most = (lists) => {
    const count = {};
    for (const id of lists.flat()) count[id] = (count[id] ?? 0) + 1;
    return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => `${id} ${Math.round((100 * n) / lists.length)}%`).join(', ');
  };
  console.log(`Points in a round over its target, from round ${STAGES_AT.join(', ')}, with ${golds.join(', ')} of gold. Level ${DIFFICULTY + 1}, ${args.runs} runs${args.rare ? ', with rare pieces' : ''}`);
  for (const build of args.builds?.split(',') ?? ['any', ...Object.keys(BUILDS)]) {
    const cells = golds.map((gold, stage) => Array.from({ length: Number(args.runs) }, (_, i) => assemble(build, { stage, gold, seed: Number(args.seed) + i, rare: args.rare })));
    const last = cells[cells.length - 1];
    console.log(build.padEnd(11) + cells.map((c) => { const v = c.map((r) => r.share); const m = average(v); const e = Math.sqrt(average(v.map((x) => (x - m) ** 2)) / v.length) * 1.96; return `${m.toFixed(2)}±${e.toFixed(2)}`.padStart(12); }).join('') + `   ${most(last.map((r) => r.tiles))} | ${most(last.map((r) => r.baked))}`);
  }
}
if (process.argv[1]?.endsWith('builds.js')) main();
