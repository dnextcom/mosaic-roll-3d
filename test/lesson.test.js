import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/core/run.js';
import { allows, createLesson, dealLesson, endLesson, lessonStep } from '../src/core/lesson.js';

// Does what the step asks for, with the rules of the game
function follow(run) {
  const step = lessonStep(run);
  if (step.uid !== undefined) assert.ok(game.place(run, step.uid, step.cell), step.id);
  else if (step.cell !== undefined) assert.ok(game.chisel(run, step.cell), step.id);
  else {
    const result = game.endTurn(run);
    dealLesson(run);
    return { step, combos: result.combos.map((c) => c.id) };
  }
  return { step };
}

describe('tutorial', () => {
  test('es la primera ronda de una partida normal, con la misma bolsa y el mismo objetivo', () => {
    const run = createLesson(5);
    const normal = game.createRun(5);
    assert.equal(run.target, normal.target);
    assert.deepEqual(run.bag, normal.bag);
    assert.equal(run.hand.length, normal.hand.length);
  });
  test('los dados preparados salen de la bolsa y enseñan una de sus caras', () => {
    const run = createLesson(5);
    for (const die of run.hand) {
      assert.ok(run.bag.some((d) => d.uid === die.uid));
      assert.equal(die.faces[die.face], die.value);
    }
    assert.equal(new Set([...run.hand.map((d) => d.uid), ...run.pile]).size, run.bag.length);
  });
  test('siguiendo los pasos salen la pareja, el monocolor y el trío, y se gana la ronda', () => {
    const run = createLesson(5);
    const seen = [];
    const combos = [];
    for (let guard = 0; guard < 20 && lessonStep(run); guard++) {
      const { step, combos: made = [] } = follow(run);
      seen.push(step.id);
      combos.push(made);
    }
    assert.deepEqual(seen, ['drag', 'pair', 'colour', 'score', 'chisel', 'trio', 'goal']);
    assert.deepEqual(combos[3].sort(), ['line', 'mono', 'pair']);
    assert.deepEqual(combos[6].sort(), ['line', 'trio']);
    assert.equal(run.phase, 'shop');
  });
  test('solo deja hacer lo que toca', () => {
    const run = createLesson(5);
    const { uid, cell } = lessonStep(run);
    assert.ok(allows(run, 'place', uid, cell));
    assert.ok(!allows(run, 'place', uid, cell - 1));
    assert.ok(!allows(run, 'place', run.hand.find((d) => d.uid !== uid).uid, cell));
    assert.ok(!allows(run, 'chisel', cell));
    assert.ok(!allows(run, 'score'));
    for (let i = 0; i < 3; i++) follow(run);
    assert.ok(allows(run, 'score'));
    follow(run);
    assert.ok(allows(run, 'chisel', lessonStep(run).cell));
  });
  test('se puede cerrar el juego a mitad y seguir donde estaba', () => {
    const run = createLesson(5);
    follow(run); follow(run);
    const again = JSON.parse(JSON.stringify(run));
    assert.deepEqual(lessonStep(again), lessonStep(run));
  });
  test('al saltarlo la partida sigue como cualquier otra', () => {
    const run = createLesson(5);
    follow(run);
    endLesson(run);
    assert.equal(lessonStep(run), null);
    assert.ok(allows(run, 'score') && allows(run, 'place', run.hand[3].uid, 0));
    game.endTurn(run);
    dealLesson(run);
    assert.equal(run.turn, 2);
    assert.equal(run.hand.length, 4);
  });
});
