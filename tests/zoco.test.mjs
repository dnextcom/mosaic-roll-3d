// Gold earned on entering the market, shown in its header (reglas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, place, commit, shopGold } from '../reglas.js';

let seed = 3;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

function winFirstMosaic(difficulty) {
  seed = 3;
  const run = newRun('classic', difficulty, random);
  run.goal = 1;
  const before = run.gold;
  for (let i = 0; i < 4; i++) {
    const slot = run.hand.findIndex(Boolean), cell = run.board.indexOf(null);
    if (slot < 0 || cell < 0) break;
    place(run, slot, cell);
  }
  const score = commit(run, random);
  return { run, earned: run.gold - before - score.gold };
}

test('el desglose del oro del zoco suma lo que se gana al entrar', () => {
  for (const difficulty of [0, 2]) {
    const { run, earned } = winFirstMosaic(difficulty);
    assert.equal(run.phase, 'shop');
    const gold = shopGold(run);
    assert.equal(gold.stage + gold.turns + gold.boss, earned);
    assert.equal(gold.total, earned);
  }
});

test('el desglose da oro por los turnos que sobran', () => {
  const { run } = winFirstMosaic(0);
  assert.equal(shopGold(run).turns, run.turns);
});
