// Regression tests for saving and restoring runs (reglas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, buy, restoreRun, validSave } from '../reglas.js';
import { uniqueDie, upgrades } from '../catalogo.js';
import { uniqueDice } from '../unicos.js';

// Deterministic random source so every run starts the same way.
const fixedRandom = () => 0.42;

// Builds a run waiting in the zoco with a single unique die for sale.
function runInShopWith(uniqueKey) {
  const run = newRun('classic', 0, fixedRandom);
  run.phase = 'shop';
  run.results = [run.points];
  run.gold = 99;
  run.market = { dice: [uniqueDie(uniqueKey)], tiles: [], oven: Object.keys(upgrades).slice(0, 2), forged: false, purchased: [] };
  return run;
}

// Same round trip the game does through localStorage and cloud saves.
const reload = run => restoreRun(JSON.parse(JSON.stringify(run)), fixedRandom);

test('una partida en el zoco se recupera tras recargar', () => {
  assert.notEqual(reload(runInShopWith('bud')), null);
});

for (const [key, die] of Object.entries(uniqueDice)) {
  test(`la partida se recupera tras comprar el dado único ${die.name}`, () => {
    const run = runInShopWith(key);
    assert.ok(buy(run, 'die', 0), 'the purchase should go through');
    const restored = reload(run);
    assert.notEqual(restored, null, 'the saved run was discarded on reload');
    assert.equal(restored.uniques.at(-1).unique, key);
  });
}

test('rechaza un historial con caras que no existen en ningún dado', () => {
  const run = runInShopWith('pick');
  buy(run, 'die', 0);
  const saved = JSON.parse(JSON.stringify(run));
  saved.history.at(-1).faces = ['inventada', 99, 3, 4, 5, 6];
  assert.equal(validSave(saved), false);
});
