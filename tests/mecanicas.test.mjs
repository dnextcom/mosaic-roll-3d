// Golden runs: the visual redesign must never change a score, a draw or a price.
// Regenerate on purpose with: node tests/mecanicas.test.mjs --record
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { newRun, place, canPlace, chip, preview, commit, advance, buy, canBuy, forge, canForge, decks, difficulties } from '../reglas.js';

const fixture = new URL('./mecanicas.json', import.meta.url);
const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

// Places each die where the preview pays most, so runs reach the shop, the kiln and the bosses.
function placeBest(run, slot, fromUnique) {
  let best = null;
  for (let cell = 0; cell < run.board.length; cell++) {
    if (!canPlace(run, slot, cell, fromUnique)) continue;
    const trial = structuredClone(run);
    place(trial, slot, cell, fromUnique);
    const { total } = preview(trial);
    if (!best || total > best.total) best = { cell, total };
  }
  if (best) place(run, slot, best.cell, fromUnique);
}

function playTurn(run, random) {
  // Stones are chipped as soon as the board gets tight.
  for (let cell = 0; cell < run.board.length && run.chisels; cell++) {
    if (run.board.filter(die => !die).length < 4 && run.board[cell]?.stone) chip(run, cell, random);
  }
  for (let slot = 0; slot < 3; slot++) if (run.uniqueRack[slot]) placeBest(run, slot, true);
  for (let slot = 0; slot < run.hand.length; slot++) if (run.hand[slot]) placeBest(run, slot, false);
  return commit(run, random);
}

function shop(run, random) {
  for (const key of [...run.market.tiles]) if (canBuy(run, 'tile', key)) buy(run, 'tile', key);
  run.market.dice.forEach((_, index) => { if (canBuy(run, 'die', index)) buy(run, 'die', index); });
  for (const recipe of run.market.oven) {
    const id = run.forgeHand.find(die => canForge(run, recipe, [die], 0));
    if (id != null) { forge(run, recipe, [id], 0, random); break; }
  }
}

function playRun(deck, difficulty, seed) {
  const random = seeded(seed);
  const run = newRun(deck, difficulty, random);
  const log = [];
  for (let turn = 0; turn < 120; turn++) {
    const score = playTurn(run, random);
    if (!score) break;
    log.push([run.stage, score.base, score.multiplier, score.total, run.points, run.gold]);
    if (run.phase === 'lost') break;
    if (run.phase !== 'shop') continue;
    shop(run, random);
    log.push(['shop', run.gold, run.powers.join()]);
    advance(run, random);
  }
  const digest = createHash('sha256').update(JSON.stringify([log, run])).digest('hex').slice(0, 24);
  return { stage: run.stage, phase: run.phase, turns: log.length, digest };
}

const runs = Object.keys(decks).flatMap(deck => difficulties.flatMap(({ level }) => [7, 4211, 90001, 5150, 77].map(seed => [deck, level, seed])));
const key = parts => parts.join('/');

if (process.argv.includes('--record')) {
  writeFileSync(fixture, `${JSON.stringify(Object.fromEntries(runs.map(parts => [key(parts), playRun(...parts)])), null, 1)}\n`);
} else {
  const expected = JSON.parse(readFileSync(fixture, 'utf8'));
  for (const deck of Object.keys(decks)) {
    test(`las partidas con la bolsa «${deck}» dan exactamente los mismos resultados`, () => {
      for (const parts of runs.filter(([name]) => name === deck)) assert.deepEqual(playRun(...parts), expected[key(parts)], key(parts));
    });
  }
}
