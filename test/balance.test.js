import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FINAL_ROUND, TILE_SLOTS, SPECIAL_SLOTS } from '../src/core/catalog.js';
import { BOTS, playRun, playTurn } from '../src/sim/play.js';
import { QUICK, newMemory } from '../src/sim/placement.js';
import { createRun } from '../src/core/run.js';

function checkInvariants(run) {
  assert.ok(Number.isInteger(run.gold) && run.gold >= 0, `oro ${run.gold}`);
  const placed = run.board.cells.filter(Boolean).map((c) => c.uid);
  assert.equal(new Set(placed).size, placed.length, 'dado repetido en el tablero');
  const hand = run.hand.map((d) => d.uid);
  assert.equal(new Set(hand).size, hand.length, 'dado repetido en la mano');
  assert.ok(run.board.broken.every((i) => !run.board.cells[i]), 'dado en un hueco roto');
  assert.ok(run.tiles.length <= TILE_SLOTS && run.specials.length <= SPECIAL_SLOTS);
  assert.ok(Number.isFinite(run.score) && run.score >= 0);
}

describe('partidas completas con bots', () => {
  for (const bot of ['balanced', 'colour', 'kiln', 'tiles', 'none', 'weak', 'weakSmart', 'goodNaive']) {
    test(`${bot} termina sus partidas sin romper ninguna regla`, () => {
      for (const seed of BOTS[bot].skill === 'weak' ? [1, 2, 3] : [2]) {
        const stats = playRun(seed, bot, { settings: QUICK, check: checkInvariants });
        assert.equal(stats.round, stats.won ? FINAL_ROUND : stats.last - 1);
      }
    });
  }
  test('sin objetivo que cumplir se recorren las 16 rondas', () => {
    const stats = playRun(3, 'weak', { measure: true, check: checkInvariants });
    assert.equal(stats.totals.length, FINAL_ROUND);
  });
  test('la misma semilla repite la misma partida', () => {
    const again = () => playRun(2, 'kiln', { settings: QUICK });
    assert.deepEqual(again(), again());
  });
});

describe('guardar y recuperar', () => {
  test('una partida recuperada en cada turno sigue igual que la original', () => {
    const plain = playRun(7, 'weak', { measure: true });
    const restored = playRun(7, 'weak', { measure: true, reload: true });
    assert.deepEqual(restored, plain);
  });
  test('una partida guardada a medio turno puntúa igual', () => {
    const run = createRun(9);
    run.target = 9999;
    playTurn(run, BOTS.balanced, newMemory(), { rng: 1 });
    const copy = JSON.parse(JSON.stringify(run));
    playTurn(run, BOTS.balanced, newMemory(), { rng: 2 });
    playTurn(copy, BOTS.balanced, newMemory(), { rng: 2 });
    assert.deepEqual(copy, run);
  });
});
