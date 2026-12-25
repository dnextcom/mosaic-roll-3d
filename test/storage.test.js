import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/core/run.js';

const box = new Map();
globalThis.localStorage = {
  getItem: (key) => box.get(key) ?? null,
  setItem: (key, value) => box.set(key, String(value)),
  removeItem: (key) => box.delete(key),
};
const storage = await import('../src/storage.js');

describe('guardado', () => {
  beforeEach(() => box.clear());

  test('la partida se guarda y se recupera igual', () => {
    const run = game.createRun(3);
    storage.saveRun(run);
    assert.deepEqual(storage.loadRun(), JSON.parse(JSON.stringify(run)));
  });
  test('una partida perdida no se guarda', () => {
    const run = game.createRun(3);
    storage.saveRun(run);
    storage.saveRun({ ...run, phase: 'lost' });
    assert.equal(storage.loadRun(), null);
  });
  test('las partidas de cuando el juego se llamaba de otra forma se pueden seguir jugando', () => {
    const { marks, pastBosses, asleep, special, bossColor, nextColor, ...old } = game.createRun(3);
    old.nextBoss = 'short';
    box.set('biscuit.run.3', JSON.stringify(old));
    const run = storage.loadRun();
    run.target = 0;
    for (let i = 0; i < 9; i++) {
      game.endTurn(run);
      assert.equal(run.phase, 'shop');
      game.nextRound(run);
      run.target = 0;
    }
    assert.equal(run.round, 10);
  });
  test('la partida antigua desaparece en cuanto se guarda la nueva', () => {
    box.set('biscuit.run.3', JSON.stringify(game.createRun(3)));
    storage.saveRun({ ...game.createRun(4), phase: 'lost' });
    assert.equal(storage.loadRun(), null);
  });
  test('los niveles ganados con el nombre antiguo se conservan', () => {
    box.set('biscuit.progress', JSON.stringify({ won: { classic: 2 } }));
    assert.deepEqual(storage.loadProgress().won, { classic: 2 });
  });
  test('lo ya explicado no se vuelve a explicar', () => {
    assert.equal(storage.isSeen('shop'), false);
    storage.markSeen('shop');
    assert.equal(storage.isSeen('shop'), true);
    assert.equal(storage.isSeen('kiln'), false);
  });
});
