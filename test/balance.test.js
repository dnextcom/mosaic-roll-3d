import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_COLORS, BAGS, BOSSES, COLORS, COMBOS, FACES, FINAL_ROUND, LEVELS, SPECIALS, STAGES, TARGETS, TILES, levelRules } from '../src/core/catalog.js';
import { createRun, endTurn, isBlocked, targetFor } from '../src/core/run.js';
import { pick, random, shuffle } from '../src/core/rng.js';
import { scoreBoard } from '../src/core/scoring.js';
import { Scorer, pieceOf } from '../src/sim/fast.js';
import { playRun } from '../src/sim/play.js';

const upTo = (rng, n) => 1 + Math.floor(random(rng) * n);

// Boards a run can reach and some it can not: every recipe, unique die, special cell, tile, level and special round
function randomPlay(rng) {
  const chance = (p) => random(rng) < p;
  const { cols, rows } = pick(rng, STAGES);
  const size = cols * rows;
  // Few different numbers and colours make many combos
  const top = pick(rng, [2, 3, 6]);
  const palette = pick(rng, [COLORS, ALL_COLORS, ['saffron'], ['cobalt', 'clay']]);
  const holes = pick(rng, [0, 0.1, 0.3]);
  const greys = pick(rng, [0, 0.3, 0.6]);
  const recipes = pick(rng, [0, 0.1, 0.4]);
  const cells = Array.from({ length: size }, (_, uid) => {
    if (chance(holes)) return null;
    const used = chance(greys);
    const baked = {};
    for (const id of ['double', 'gild', 'eternal', 'numberEcho', 'colorEcho']) if (chance(recipes)) baked[id] = 1;
    if (baked.numberEcho) delete baked.colorEcho;
    const colors = chance(recipes) ? shuffle(rng, [...ALL_COLORS]).slice(0, pick(rng, [2, 5])) : [pick(rng, palette)];
    const wild = chance(recipes) ? shuffle(rng, [0, 1, 2, 3, 4, 5]).slice(0, pick(rng, [3, 6])).sort() : [];
    const die = { uid, face: upTo(rng, 6) - 1, value: upTo(rng, top), faces: FACES.marble, colors, used, baked, wild };
    if (used && chance(0.2)) die.changed = true;
    return die;
  });
  const specials = pick(rng, [0, 1, 2, 3, 5]);
  shuffle(rng, Object.keys(SPECIALS)).slice(0, specials).forEach((id, i) => {
    const cell = upTo(rng, size) - 1;
    const used = id !== 'imprint' && chance(greys);
    const face = upTo(rng, 6) - 1;
    const die = { uid: 500 + i, special: id, face, value: SPECIALS[id].faces[face], colors: id === 'imprint' ? [] : [...ALL_COLORS], used };
    if (used && id === 'twin') die.extra = (die.value % 6) + 1;
    cells[cell] = die;
  });
  const boss = chance(0.4) ? pick(rng, Object.keys(BOSSES)) : null;
  const broken = boss === 'broken' ? [upTo(rng, size) - 1] : [];
  for (const cell of broken) cells[cell] = null;
  const mods = Array.from({ length: size }, (_, i) => {
    if (broken.includes(i) || !chance(0.15)) return null;
    const id = pick(rng, ['fragile', 'double', 'gold', 'glaze']);
    return id === 'glaze' ? { id, color: pick(rng, COLORS) } : { id };
  });
  return {
    board: { cols, rows, cells, broken, mods },
    levels: Object.fromEntries(Object.keys(COMBOS).map((id) => [id, chance(0.5) ? 1 : upTo(rng, 8)])),
    tiles: shuffle(rng, Object.keys(TILES)).slice(0, upTo(rng, 6) - 1).map((id, uid) => ({ uid: 900 + uid, id })),
    boss,
    bossColor: boss === 'eclipse' ? pick(rng, COLORS) : null,
    chiselled: upTo(rng, 4) - 1,
  };
}

describe('marcador rápido de los bots', () => {
  test('puntúa lo mismo que el juego en miles de tableros al azar', () => {
    const rng = { rng: 11 };
    let scored = 0;
    for (let i = 0; i < 3000; i++) {
      const { board, chiselled, ...options } = randomPlay(rng);
      const expected = scoreBoard(board, { ...options, chiselled });
      const scorer = new Scorer({ board, ...options });
      const total = scorer.score(board.cells.map((c) => c && pieceOf(c)), chiselled);
      const same = total === expected.total && scorer.points === expected.points && Math.abs(scorer.mult - expected.mult) < 1e-9
        && scorer.gold === expected.gold && scorer.panel === expected.panel;
      if (!same) assert.fail(JSON.stringify({ i, board, options, chiselled, got: [total, scorer.points, scorer.mult, scorer.gold], expected }));
      if (total) scored++;
    }
    assert.ok(scored > 2400);
  });
  test('deja en el tablero lo mismo que el juego al cerrar el turno', () => {
    const rng = { rng: 23 };
    const seen = (piece) => piece && [piece.uid, piece.v, piece.x, piece.m, piece.s, piece.c, piece.sp].join();
    for (let i = 0; i < 1000; i++) {
      const { board, chiselled, ...options } = randomPlay(rng);
      // La grieta breaks a cell by chance when the turn ends, and nobody can know which one
      if (options.boss === 'broken') continue;
      const scorer = new Scorer({ board, ...options });
      const cells = board.cells.map((c) => c && pieceOf(c));
      scorer.score(cells, chiselled);
      const after = scorer.settle(cells);
      const run = Object.assign(createRun(1), structuredClone({ board, chiselled, ...options }), { target: 1e9, maxTurns: 9 });
      endTurn(run);
      const wanted = run.board.cells.map((c) => c && seen(pieceOf(c)));
      const same = after.cells.every((c, k) => seen(c) === wanted[k]) && JSON.stringify(after.mods) === JSON.stringify(run.board.mods);
      if (!same) assert.fail(JSON.stringify({ i, board, options, got: after, wanted: run.board }));
    }
  });
});

// What has to hold after every turn, shop and new round
function checkRun(run) {
  const { tiles, specials } = levelRules(run.difficulty);
  assert.ok(Number.isInteger(run.gold) && run.gold >= 0, `oro ${run.gold}`);
  assert.ok(Number.isInteger(run.score) && run.score >= 0, `puntos ${run.score}`);
  const placed = run.board.cells.filter(Boolean).map((c) => c.uid);
  assert.equal(new Set(placed).size, placed.length, 'dado repetido en el tablero');
  const hand = run.hand.map((d) => d.uid);
  assert.equal(new Set(hand).size, hand.length, 'dado repetido en la mano');
  assert.ok(run.board.broken.every((i) => !run.board.cells[i] && !run.board.mods[i]), 'algo en un hueco roto');
  // Whoever has a turn has something to do with it
  if (run.phase === 'play') assert.equal(isBlocked(run), false, 'turno sin nada que hacer');
  assert.ok(run.tiles.length <= tiles && run.specials.length <= specials, 'más piezas de las que caben');
  assert.equal(new Set(run.specials.map((s) => s.id)).size, run.specials.length, 'dado único repetido');
  assert.ok(run.bag.every((d) => d.faces.length === 6 && d.faces.every((f) => f >= 1 && f <= 6)), 'cara imposible');
}
const QUICK = { settings: { kicks: 0, hands: 2, samples: 1 }, shopping: { rounds: 1, refreshes: 1, error: 0 } };

describe('partidas completas', () => {
  for (const [i, bag] of Object.keys(BAGS).entries()) {
    test(`${BAGS[bag].name}: de principio a fin en varios niveles sin romper ninguna regla`, () => {
      // Between them, the four bags go through the six levels
      for (const [bot, difficulty] of [['weak', i], ['random', 5 - i], ['balanced', 2 + i]]) {
        const stats = playRun(10 + i, bot, { bag, difficulty, ...(bot === 'balanced' ? QUICK : {}), check: checkRun });
        assert.equal(stats.round, stats.won ? FINAL_ROUND : stats.last - 1);
        assert.ok(stats.targets.every((t) => t > 0 && t % 5 === 0));
      }
    });
  }
  test('nadie pierde si no hay objetivo, y se puede seguir después de la ronda 16', () => {
    const stats = playRun(3, 'weak', { bag: 'relics', difficulty: LEVELS.length - 1, measure: true, endless: 6, check: checkRun });
    assert.equal(stats.round, FINAL_ROUND + 6);
    assert.equal(stats.won, true);
    // This one fills the board for good with turns to spare
    assert.equal(playRun(40000, 'balanced', { difficulty: 3, measure: true, check: checkRun }).round, FINAL_ROUND);
  });
  test('la misma semilla repite la misma partida', () => {
    const again = () => playRun(2, 'kiln', QUICK);
    assert.deepEqual(again(), again());
  });
  test('una partida guardada y recuperada a cada paso sigue igual', () => {
    for (const [bag, difficulty] of [['classic', 0], ['relics', 4]]) {
      assert.deepEqual(playRun(7, 'weak', { bag, difficulty, reload: true }), playRun(7, 'weak', { bag, difficulty }));
    }
  });
});

describe('objetivos', () => {
  const upTo30 = Array.from({ length: 30 }, (_, i) => targetFor(i + 1));
  test('hay uno por ronda, son números redondos y nunca bajan', () => {
    assert.equal(TARGETS.length, FINAL_ROUND);
    assert.ok(upTo30.every((t) => t % 5 === 0));
    assert.ok(upTo30.every((t, i) => !i || t > upTo30[i - 1]));
  });
  test('crecen sin saltos', () => {
    assert.ok(upTo30.every((t, i) => !i || t / upTo30[i - 1] < 1.5), upTo30.join(' '));
  });
});
