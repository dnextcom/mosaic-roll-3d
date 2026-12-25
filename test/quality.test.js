import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, Watch, hasteFor, levelFor, ratioFor } from '../src/scene/quality.js';

const tablet = { width: 800, height: 1280, ratio: 1.5 };
const phone = { width: 390, height: 844, ratio: 3 };

describe('calidad automática', () => {
  test('un aparato rápido dibuja al máximo y uno muy lento en lo más bajo', () => {
    for (const screen of [tablet, phone]) {
      assert.equal(levelFor(0.1, screen), LEVELS.length - 1);
      assert.equal(levelFor(50, screen), 0);
    }
  });
  test('cuanto más lento, nunca más calidad', () => {
    let last = LEVELS.length;
    for (let speed = 0.1; speed < 20; speed *= 1.2) {
      const level = levelFor(speed, tablet);
      assert.ok(level <= last);
      last = level;
    }
  });
  test('una pantalla grande no pasa de los puntos de su nivel, ni de los que tiene', () => {
    LEVELS.forEach(({ pixels }, level) => {
      for (const screen of [tablet, phone]) {
        const ratio = ratioFor(level, screen);
        assert.ok(ratio <= screen.ratio && ratio <= 2);
        assert.ok(screen.width * screen.height * ratio ** 2 <= pixels * 1.001);
      }
    });
  });
  test('la cámara viaja nítida si da tiempo, y si no, con menos detalle pero reconocible', () => {
    assert.equal(hasteFor(0.1, 1, tablet), 1);
    assert.ok(hasteFor(6, 1, tablet) < 1);
    assert.ok(hasteFor(500, 4, tablet) >= 0.4);
  });
  test('solo baja si va lento un buen rato', () => {
    const watch = new Watch();
    const run = (gap, times) => Array.from({ length: times }, () => watch.add(gap)).some(Boolean);
    assert.equal(run(16, 400), false);
    assert.equal(run(60, 1) || run(16, 60), false);
    assert.equal(run(40, 100), true);
    // A pause between two moments is not slowness
    assert.equal(new Watch().add(4000), false);
  });
});
