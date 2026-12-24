import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { BOSSES, COLORS, COMBOS, FINAL_ROUND, STAGES, TILES, TILE_SLOTS, SPECIAL_SLOTS } from '../src/core/catalog.js';
import { BOTS, playRun, playTurn } from '../src/sim/play.js';
import { QUICK, newMemory } from '../src/sim/placement.js';
import { createRun } from '../src/core/run.js';
import { pick, random, shuffle } from '../src/core/rng.js';
import { scoreBoard } from '../src/core/scoring.js';
import { Scorer, pieceOf } from '../src/sim/fast.js';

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

describe('marcador de los bots', () => {
  test('puntúa lo mismo que el juego en tableros al azar', () => {
    const rng = { rng: 11 };
    const chance = (p) => random(rng) < p;
    const upTo = (n) => 1 + Math.floor(random(rng) * n);
    for (let i = 0; i < 6000; i++) {
      const { cols, rows } = pick(rng, STAGES);
      const size = cols * rows;
      // Few different numbers make many combos
      const top = pick(rng, [3, 6]);
      const cells = Array.from({ length: size }, (_, uid) => (chance(0.25) ? null
        : { uid, value: upTo(top), colors: [pick(rng, COLORS)], used: chance(0.4), special: null }));
      const broken = chance(0.3) ? [upTo(size) - 1] : [];
      for (const c of broken) cells[c] = null;
      for (const id of ['sun', 'tide', 'volcano', 'glass', 'wild']) {
        const die = chance(0.1) && pick(rng, cells);
        if (die && !die.used) die.special = id;
      }
      const options = {
        levels: Object.fromEntries(Object.keys(COMBOS).map((id) => [id, upTo(3)])),
        tiles: shuffle(rng, Object.keys(TILES)).slice(0, upTo(6) - 1).map((id, uid) => ({ uid, id, n: 0.5 })),
        boss: chance(0.3) ? pick(rng, Object.keys(BOSSES)) : null,
        turn: upTo(3), maxTurns: 3, gold: upTo(20),
      };
      const board = { cols, rows, cells, broken };
      const fast = new Scorer({ board, ...options }).score(cells.map((c) => c && pieceOf(c, !c.used)));
      assert.equal(fast, scoreBoard(board, options).total, JSON.stringify({ board, options }));
    }
  });
});
