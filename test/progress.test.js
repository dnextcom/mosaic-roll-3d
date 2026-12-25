import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isBagOpen, openLevel, recordWin, readProgress } from '../src/core/progress.js';

describe('desbloqueos', () => {
  test('al empezar solo está abierta la bolsa del alfarero en su primer nivel', () => {
    const progress = readProgress(null);
    assert.deepEqual(['classic', 'saffron', 'even', 'relics'].map((b) => isBagOpen(progress, b)), [true, false, false, false]);
    assert.equal(openLevel(progress, 'classic'), 0);
  });
  test('ganar abre la bolsa siguiente y el nivel siguiente de esa bolsa', () => {
    const progress = readProgress(null);
    assert.deepEqual(recordWin(progress, 'classic', 0), { bag: 'saffron', level: 1 });
    assert.ok(isBagOpen(progress, 'saffron'));
    assert.equal(isBagOpen(progress, 'even'), false);
    assert.equal(openLevel(progress, 'classic'), 1);
    assert.equal(openLevel(progress, 'saffron'), 0);
  });
  test('repetir una victoria no abre nada nuevo', () => {
    const progress = readProgress(null);
    recordWin(progress, 'classic', 0);
    assert.deepEqual(recordWin(progress, 'classic', 0), { bag: null, level: null });
  });
  test('después del sexto nivel y de la última bolsa no hay más', () => {
    const progress = readProgress(null);
    for (let level = 0; level < 6; level++) recordWin(progress, 'relics', level);
    assert.equal(openLevel(progress, 'relics'), 5);
    assert.deepEqual(recordWin(readProgress(null), 'relics', 5), { bag: null, level: null });
  });
  test('un guardado ilegible empieza de cero', () => {
    assert.deepEqual(readProgress('{oops'), readProgress(null));
    assert.deepEqual(readProgress('{"won":{"classic":99,"nada":2}}').won, {});
  });
});
