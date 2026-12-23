// Regression tests for saving and restoring runs (reglas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, buy, restoreRun, validSave, preview, commit, advance, BOSS_EVERY } from '../reglas.js';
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

test('los portales intercambian los dados antes de puntuar', () => {
  const run = newRun('classic', 0, fixedRandom);
  run.stage = BOSS_EVERY - 1;
  run.bosses = [{ key: 'portal' }];
  run.bossData = { portals: [0, 3] };
  run.board = Array(6).fill(null);
  run.board[3] = { id: 0, value: 4, color: 0, face: 3, fresh: true };
  run.board[1] = { id: 1, value: 4, color: 1, face: 3, fresh: true };
  run.board[2] = { id: 2, value: 4, color: 2, face: 3, fresh: true };

  const pre = preview(run);
  assert.ok(pre.numberSteps.some(s => s.combo === 'trio' && s.cells.join(',') === '0,1,2'));

  const committed = commit(run, fixedRandom);
  assert.ok(committed.numberSteps.some(s => s.combo === 'trio' && s.cells.join(',') === '0,1,2'));
  assert.equal(run.board[0]?.value, 4);
  assert.equal(run.board[3], null);
});

test('avanzar de mosaico repone y lanza todos los dados de la mano', () => {
  const run = runInShopWith('bud');
  const leftover = { id: 0, slot: 0, face: 2, value: run.bag[0].faces[2], stone: false, fixed: false };
  run.hand = [leftover, null, null, null];
  const rolled = advance(run, fixedRandom);
  assert.equal(run.hand.filter(Boolean).length, 4);
  assert.equal(rolled.filter(id => typeof id === 'number').length, 4);
  assert.ok(!run.hand.includes(leftover));
});
