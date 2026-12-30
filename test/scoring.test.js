import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoreBoard } from '../src/core/scoring.js';
import { ALL_COLORS, TILES } from '../src/core/catalog.js';

const COLORS = { b: 'cobalt', c: 'clay', e: 'emerald', s: 'saffron', m: 'marble' };

// '3b' is a fresh cobalt three, '3b*' an already fired (grey) one, '.' an empty cell
function board(...rows) {
  const parsed = rows.map((row) => row.trim().split(/\s+/));
  const cells = parsed.flat().map((t, uid) =>
    (t === '.' ? null : { uid, face: 0, value: Number(t[0]), colors: [COLORS[t[1]]], used: t.endsWith('*'), baked: {}, wild: [] }));
  return { cols: parsed[0].length, rows: parsed.length, cells, broken: [], mods: Array(cells.length).fill(null) };
}
const unique = (id, value, extra = {}) => ({ uid: 90, face: 0, special: id, value, colors: id === 'imprint' ? [] : ALL_COLORS, used: false, ...extra });
const put = (b, cell, die) => { b.cells[cell] = die; return b; };
const baked = (b, cell, ...recipes) => { b.cells[cell].baked = Object.fromEntries(recipes.map((r) => [r, 1])); return b; };
const tiles = (...ids) => ({ tiles: ids.map((id, i) => ({ uid: 100 + i, id })) });
const combos = (r, line) => r.combos.filter((c) => !line || c.line === line).map((c) => (line ? c.id : `${c.line}:${c.id}`)).sort();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

describe('puntos y combos de números', () => {
  test('un tablero vacío no puntúa', () => assert.equal(scoreBoard(board('. . .', '. . .')).total, 0));
  test('cada dado nuevo suma su número, forme combo o no', () => {
    const r = scoreBoard(board('4b . 1c', '. . .'));
    assert.deepEqual(r.combos, []);
    assert.equal(r.total, 5);
  });
  test('una pareja suma 6 y un trío 12', () => {
    assert.equal(scoreBoard(board('4b 4c .', '. . .')).total, 8 + 6);
    assert.equal(scoreBoard(board('2b 2c 2b', '. . .')).total, 6 + 12 + 3);
  });
  test('los dados iguales tienen que estar pegados', () => {
    assert.deepEqual(combos(scoreBoard(board('4b . 4c', '. . .'))), []);
    assert.deepEqual(combos(scoreBoard(board('4b 1c 4b', '. . .'))), ['r0:line']);
    assert.deepEqual(combos(scoreBoard(board('4b 4c 1b 4c')), 'r0'), ['line', 'pair']);
  });
  test('la escalera va en orden, hacia un lado o hacia el otro', () => {
    const up = scoreBoard(board('1b 2c 3b', '. . .'));
    assert.deepEqual(combos(up), ['r0:line', 'r0:straight']);
    assert.equal(up.total, 6 + 10 + 3);
    assert.equal(scoreBoard(board('3b 2c 1b', '. . .')).total, up.total);
    assert.deepEqual(combos(scoreBoard(board('3b 1c 2b', '. . .'))), ['r0:line']);
  });
  test('en líneas de cuatro hay cuarteto, escalera larga y dos parejas', () => {
    assert.deepEqual(combos(scoreBoard(board('6b 6c 6b 6c')), 'r0'), ['line', 'quartet']);
    assert.deepEqual(combos(scoreBoard(board('3b 4c 5b 6c')), 'r0'), ['line', 'longStraight']);
    assert.deepEqual(combos(scoreBoard(board('2b 2c 5b 5c')), 'r0'), ['line', 'pair', 'pair']);
  });
  test('un hueco roto separa los dados y no impide ni la línea ni el panel', () => {
    const b = board('4b . 4c', '2c 4c 6b');
    b.broken = [1];
    const r = scoreBoard(b);
    assert.deepEqual(combos(r, 'r0'), ['line', 'rainbow']);
    assert.equal(r.panel, true);
  });
  test('un dado solo no es una línea ni un monocolor, aunque el hueco roto le deje sin compañía', () => {
    const b = board('. . .', '5b . .');
    b.broken = [0];
    const r = scoreBoard(b);
    assert.deepEqual(combos(r), []);
    assert.equal(r.total, 5);
  });
  test('subir de nivel un combo aumenta su valor', () => {
    const b = board('4b 4c .', '. . .');
    assert.equal(scoreBoard(b, { levels: { pair: 2 } }).total, scoreBoard(b).total + 3);
  });
});

describe('dados grises', () => {
  test('ayudan a formar combos nuevos, pero no suman su número ni se cobran solos', () => {
    assert.equal(scoreBoard(board('4b* 4c .', '. . .')).total, 4 + 6);
    assert.deepEqual(combos(scoreBoard(board('4b* 4c* .', '. . 1b'))), []);
  });
  test('no cuentan para los combos de color, salvo con Esmalte vivo', () => {
    const b = board('1b* 3b 6b', '. . .');
    near(scoreBoard(b).mult, 1);
    near(scoreBoard(b, tiles('livingGlaze')).mult, 1.4);
  });
  test('Esmalte vivo admite un gris por combo de color, no dos', () => {
    near(scoreBoard(board('1b* 3b* 6b', '. . .'), tiles('livingGlaze')).mult, 1);
  });
});

describe('colores y panel', () => {
  test('monocolor +0,4× y colores distintos +0,25×', () => {
    near(scoreBoard(board('1b 3b 6b', '. . .')).mult, 1.4);
    near(scoreBoard(board('1b 3c 6e', '. . .')).mult, 1.25);
    near(scoreBoard(board('1b 3b 6e', '. . .')).mult, 1);
  });
  test('sin color no hay combos de color, y sin parejas la pareja no puntúa', () => {
    near(scoreBoard(board('1b 3b 6b', '. . .'), { boss: 'dull' }).mult, 1);
    assert.deepEqual(combos(scoreBoard(board('4b 4c .', '. . .'), { boss: 'noPairs' })), []);
  });
});

describe('recetas del horno', () => {
  test('Cristal de bismuto dobla los puntos del dado', () => {
    assert.equal(scoreBoard(baked(board('5b . .', '. . .'), 0, 'double')).total, 10);
  });
  test('Caras doradas da 3 de oro al jugarlo, no después', () => {
    assert.equal(scoreBoard(baked(board('5b . .', '. . .'), 0, 'gild')).gold, 3);
    assert.equal(scoreBoard(baked(board('5b* . .', '. . 1b'), 0, 'gild')).gold, 0);
  });
  test('Cara comodín vale el número que convenga', () => {
    const b = board('6b 6c 1b', '. . .');
    b.cells[2].wild = [0];
    assert.deepEqual(combos(scoreBoard(b)), ['r0:line', 'r0:trio']);
  });
  test('Esmalte eterno sigue puntuando después de usado', () => {
    const b = baked(board('5b* . .', '. . 1c'), 0, 'eternal');
    assert.equal(scoreBoard(b).total, 6);
  });
  test('Eco numérico repite parejas, tríos y escaleras, pero no la línea llena ni el panel', () => {
    const r = scoreBoard(baked(board('4b 4c 4s'), 0, 'numberEcho'));
    assert.deepEqual(r.combos.filter((c) => c.echo).map((c) => c.id), ['trio']);
  });
  test('los ecos repiten el combo', () => {
    assert.equal(scoreBoard(baked(board('4b 4c .', '. . .'), 0, 'numberEcho')).total, 8 + 6 + 6);
    near(scoreBoard(baked(board('1b 3b 6b', '. . .'), 0, 'colorEcho')).mult, 1.8);
  });
});

describe('dados únicos', () => {
  const view = (r) => r.view.map((v) => (v ? v.value : null));
  test('Matriz da su número a toda la fila, grises incluidos', () => {
    const r = scoreBoard(put(board('5b* . 2c', '. . .'), 1, unique('matrix', 3)));
    assert.deepEqual(view(r).slice(0, 3), [3, 3, 3]);
    assert.ok(combos(r).includes('r0:trio'));
  });
  test('Peldaño convierte su columna en escalera', () => {
    const r = scoreBoard(put(board('6b . .', '. . .', '6c . .'), 3, unique('steps', 3)));
    assert.deepEqual([0, 3, 6].map((i) => view(r)[i]), [2, 3, 4]);
    assert.ok(combos(r).includes('c0:straight'));
  });
  test('Reverso da la vuelta a sus vecinos', () => {
    const r = scoreBoard(put(board('1b . 2c', '. . .'), 1, unique('invert', 4)));
    assert.deepEqual(view(r).slice(0, 3), [6, 4, 5]);
  });
  test('Ascua despierta a los grises vecinos', () => {
    const r = scoreBoard(put(board('5b* . 4c*', '. . .'), 1, unique('kiln', 1)));
    assert.deepEqual(r.view.slice(0, 3).map((v) => v.grey), [false, false, false]);
    assert.equal(r.points >= 10, true);
  });
  test('Gemelos vale por su número y el siguiente', () => {
    const r = scoreBoard(put(board('. 4b .', '. . .'), 0, unique('twin', 2)));
    assert.ok(combos(r).includes('r0:straight'));
  });
  test('Brote deja una copia gris a cada lado, no en los huecos rotos', () => {
    const b = put(board('. . .', '. . .'), 1, unique('bud', 2));
    b.broken = [2];
    const r = scoreBoard(b);
    assert.equal(r.view[0].copy, true);
    assert.deepEqual([r.view[2], r.view[4]], [null, null]);
    assert.equal(r.steps.find((s) => s.id === 'bud').points, 3);
  });
  test('Pico rompe solo dados que ya eran grises', () => {
    const r = scoreBoard(put(board('5b* . 4c', '. 2b* .'), 1, unique('pick', 'cross')));
    assert.deepEqual([...r.broken].sort(), [0, 4]);
    assert.equal(r.steps.find((s) => s.id === 'pick').points, 50);
  });
  test('Brocha pinta y Vitral vuelve multicolor', () => {
    near(scoreBoard(put(board('1b 3c .', '. . .'), 2, unique('brush', 'row:clay'))).mult, 1.4);
    assert.deepEqual(scoreBoard(put(board('1b . .', '. . .'), 4, unique('glass', 6))).view[0].colors, ALL_COLORS);
  });
  test('Brocha pinta también los grises, que así cuentan para los combos de color pero siguen sin sumar', () => {
    const painted = scoreBoard(put(board('3b* 5e .', '. . .'), 2, unique('brush', 'row:clay')));
    assert.deepEqual(painted.view[0].colors, ['clay']);
    assert.equal(painted.view[0].grey, true);
    assert.ok(combos(painted, 'r0').includes('mono'));
    assert.equal(painted.points, 5 + 3);
    // Only the ones it paints
    assert.ok(!combos(scoreBoard(put(board('3b* 5e .', '4c* . .'), 2, unique('brush', 'row:clay'))), 'c0').includes('mono'));
    assert.ok(!combos(scoreBoard(put(board('3c* 5c .', '. . .'), 2, unique('brush', 'col:all')))).includes('r0:mono'));
  });
  test('Mercader da su oro y Áureo multiplica', () => {
    assert.equal(scoreBoard(put(board('1b . .', '. . .'), 1, unique('merchant', 4))).gold, 4);
    near(scoreBoard(put(board('1b . .', '. . .'), 1, unique('mult', 50))).mult, 1.5);
  });
});

describe('casillas especiales', () => {
  const on = (b, cell, mod) => { b.mods[cell] = mod; return b; };
  test('Bisel dorado dobla el dado nuevo, Pan de oro da 2 y la Poza lo tiñe', () => {
    assert.equal(scoreBoard(on(board('5b . .', '. . .'), 0, { id: 'double' })).total, 10);
    assert.equal(scoreBoard(on(board('5b . .', '. . .'), 0, { id: 'gold' })).gold, 2);
    near(scoreBoard(on(board('1b 3b 6c', '. . .'), 2, { id: 'glaze', color: 'cobalt' })).mult, 1.4);
  });
});

describe('azulejos', () => {
  test('actúan de izquierda a derecha, así que el orden importa', () => {
    const b = board('1b 1c 2b', '3c 4b 5c');
    const first = scoreBoard(b, tiles('alhambra', 'lowRelief'));
    const last = scoreBoard(b, tiles('lowRelief', 'alhambra'));
    assert.ok(last.mult > first.mult);
    assert.deepEqual(last.steps.filter((s) => s.type === 'tile').map((s) => s.uid), [100, 101]);
  });
  test('cada azulejo da puntos o porcentaje, no las dos cosas', () => {
    // Boards where nearly every one of them has something to say
    const boards = [
      board('1b 1c 1e', '1s 1c 3b'), board('1c 2c 3c*', '1s 2e 3e'), board('2c 2e* 3s', '2c 2e 3s', '5b 5b 1s'), board('6s 6s 6s', '3e 2e 1e', '3c 3c* 1b'),
      board('6c 6c 6c', '3e 2e 1e', '3b 3b 3b'),
    ];
    for (const id of Object.keys(TILES)) {
      const gives = new Set();
      for (const b of boards) {
        for (const step of scoreBoard(b, { ...tiles(id), chiselled: 2 }).steps.filter((s) => s.type === 'tile')) for (const what of ['points', 'mult', 'times']) if (step[what]) gives.add(what);
      }
      assert.ok(gives.size <= 1, `${id}: ${[...gives]}`);
    }
  });
  const step = (b, id, options = {}) => scoreBoard(b, { ...tiles(id), ...options }).steps.find((s) => s.type === 'tile');
  test('lo que da cada uno de los que van con una forma de jugar', () => {
    assert.equal(step(board('1b . 1c', '. . .'), 'aces').points, 20);
    near(step(board('6b . 6c', '. 1b .'), 'sixes').mult, 0.3);
    assert.equal(step(board('1b . .', '. . .'), 'midas', { chiselled: 2 }).points, 16);
    assert.equal(step(board('3s . 1s', '. . .'), 'saffron').points, 16);
    near(step(board('1b 2c 4e 6s'), 'prism').mult, 0.25);
    assert.equal(step(board('4b* 4c .', '. . .'), 'mortar').points, 12);
    near(step(board('4b 4c .', '. . .', '1b 1c .'), 'symmetry').mult, 0.4);
    near(step(board('4b 4c .', '2e 2s .', '1b 1c .'), 'symmetry').mult, 0.5);
  });
  test('Cuatro de golpe da más cuantos más dados colocas', () => {
    assert.equal(step(board('1b . 3c', '. 6e .'), 'fourfold'), undefined);
    assert.equal(step(board('1b . 3c', '4b 6e .'), 'fourfold').points, 16);
    assert.equal(step(board('1b . 3c', '4b 6e 2s'), 'fourfold').points, 20);
  });
  test('lo que repite un eco no lo vuelven a pagar', () => {
    const column = board('4b . .', '4c . .');
    const stairs = board('1b 2c 3e', '. . .');
    const blue = board('1b 3b 6b', '. . .');
    const mixed = board('1b 3c 6e', '. . .');
    for (const [b, id, recipe, what, gives] of [
      [column, 'colonnade', 'numberEcho', 'points', 15], [stairs, 'acanthus', 'numberEcho', 'points', 20],
      [blue, 'frieze', 'colorEcho', 'mult', 0.25], [mixed, 'prism', 'colorEcho', 'mult', 0.25],
    ]) {
      near(step(b, id)[what], gives);
      const again = baked(b, 0, recipe);
      assert.ok(scoreBoard(again).combos.some((c) => c.echo), `${id}: sin eco`);
      near(step(again, id)[what], gives);
    }
  });
  test('Puente da puntos al unir dos iguales', () => {
    const r = scoreBoard(put(board('4b . 4c', '. . .'), 1, unique('bridge', 1)));
    const step = r.steps.find((s) => s.id === 'bridge');
    assert.ok(step.points > 0 && !step.mult);
  });
  test('Uno, dos y tres dobla cuando en el tablero solo hay 1, 2 y 3', () => {
    near(scoreBoard(board('1b . 3c', '. . .'), tiles('filigree')).mult, 2);
    near(scoreBoard(board('1b . 4c', '. . .'), tiles('filigree')).mult, 1);
    near(scoreBoard(board('1b . 3c', '. 6e* .'), tiles('filigree')).mult, 1);
  });
  test('Estrella nazarí pide un combo de números y otro de color', () => {
    near(scoreBoard(board('1b 3b 6b', '. . .'), tiles('nasridStar')).mult, 1.4);
    near(scoreBoard(board('3b 3b 6b', '. . .'), tiles('nasridStar')).mult, 1.4 * 1.3);
  });
});

describe('jefes', () => {
  test('El eclipse vuelve grises los dados de un color, que siguen formando combos', () => {
    const b = board('4b 4b 4b', '1c . .');
    const r = scoreBoard(b, { boss: 'eclipse', bossColor: 'cobalt' });
    assert.deepEqual(r.view.slice(0, 4).map((v) => v.grey), [true, true, true, false]);
    assert.deepEqual(combos(r, 'r0'), ['line', 'trio']);
    assert.equal(r.points, 1 + 12 + 3 + 3);
    near(r.mult, 1);
  });
  test('El eclipse no toca a los multicolor, y Ascua despierta a los eclipsados', () => {
    const b = put(board('4b . .', '. . .'), 1, unique('kiln', 1));
    assert.deepEqual(scoreBoard(b, { boss: 'eclipse', bossColor: 'cobalt' }).view.slice(0, 2).map((v) => v.grey), [false, false]);
  });
  test('en La balanza los números impares no suman', () => {
    assert.equal(scoreBoard(board('4b . 5c', '. . .'), { boss: 'balance' }).points, 4);
    assert.equal(scoreBoard(put(board('. . .', '. . .'), 0, unique('twin', 2)), { boss: 'balance' }).points, 2);
  });
  test('en El peaje cada dado nuevo cuesta 1 de oro', () => {
    assert.equal(scoreBoard(board('4b* 4c 1b', '. . .'), { boss: 'toll' }).gold, -2);
  });
});

// Random plays scored by the engine of the game these pieces come from, with its unique dice, recipes, tiles
// and special cells. It leaves out what works differently here on purpose: Eco cromático now counts before the
// tiles that multiply, Estrella nazarí no longer accepts a plain full line as its number combo, a Mercader
// showing a 1 is not an ace, and Brote, Pico, Puente, Brocha, Eco numérico, the upgrades of the combos and many tiles have
// been balanced or made simpler
describe('fidelidad con el juego original', () => {
  const plays = JSON.parse(readFileSync(new URL('./fixtures/legacy-plays.json', import.meta.url)));
  test(`${plays.length} jugadas puntúan lo mismo`, () => {
    for (const { board: b, options, expected } of plays) {
      const r = scoreBoard(b, options);
      const got = { points: r.points, mult: Math.round(r.mult * 1e6) / 1e6, gold: r.gold, total: r.total };
      assert.deepEqual(got, expected, JSON.stringify({ b, options, steps: r.steps }));
    }
  });
});
