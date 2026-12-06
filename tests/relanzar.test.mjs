// Rules for rerolling the hand with gold (reglas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, place, advance, restoreRun, rerollPrice, canReroll, reroll } from '../reglas.js';

// Deterministic random source that always lands on the same value.
const always = value => () => value;
const freshRun = gold => {
  const run = newRun('classic', 1, always(0.3));
  run.gold = gold;
  return run;
};
const handDice = run => run.hand.filter(Boolean);

test('el precio del relanzamiento sigue 3, 5, 8, 13, 21', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(rerollPrice), [3, 5, 8, 13, 21]);
});

test('relanzar vuelve a tirar los dados de la mano y cobra el precio', () => {
  const run = freshRun(10);
  const result = reroll(run, always(0.99));
  assert.ok(result, 'the reroll should go through');
  assert.equal(result.price, 3);
  assert.equal(run.gold, 7);
  assert.equal(run.rerolls, 1);
  for (const die of handDice(run)) {
    assert.equal(die.face, 5);
    assert.equal(die.value, run.bag[die.id].faces[5]);
  }
});

test('el segundo relanzamiento del mosaico cuesta 5', () => {
  const run = freshRun(10);
  reroll(run, always(0.5));
  assert.equal(reroll(run, always(0.5)).price, 5);
  assert.equal(run.gold, 2);
});

test('no se puede relanzar sin oro suficiente', () => {
  const run = freshRun(2);
  assert.equal(canReroll(run), false);
  assert.equal(reroll(run, always(0.5)), false);
  assert.equal(run.gold, 2);
  assert.equal(run.rerolls ?? 0, 0);
});

test('los dados ya colocados en el mosaico no se relanzan', () => {
  const run = freshRun(10);
  const slot = run.hand.findIndex(Boolean);
  assert.ok(place(run, slot, 0));
  const placed = { ...run.board[0] };
  reroll(run, always(0.99));
  assert.equal(run.board[0].face, placed.face);
  assert.equal(run.board[0].value, placed.value);
  assert.equal(run.hand[slot], null);
});

test('el precio vuelve a 3 en el siguiente mosaico', () => {
  const run = freshRun(30);
  reroll(run, always(0.5));
  reroll(run, always(0.5));
  run.phase = 'shop';
  run.results.push(run.points);
  advance(run, always(0.3));
  assert.equal(run.rerolls, 0);
  assert.equal(reroll(run, always(0.5)).price, 3);
});

test('la partida se recupera con los relanzamientos usados', () => {
  const run = freshRun(10);
  reroll(run, always(0.5));
  const restored = restoreRun(JSON.parse(JSON.stringify(run)));
  assert.notEqual(restored, null);
  assert.equal(restored.rerolls, 1);
});

test('una partida guardada antes de esta mecánica se recupera y empieza en 3', () => {
  const run = freshRun(10);
  delete run.rerolls;
  const restored = restoreRun(JSON.parse(JSON.stringify(run)));
  assert.notEqual(restored, null);
  assert.equal(reroll(restored, always(0.5)).price, 3);
});
