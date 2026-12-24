import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBoard } from '../src/core/scoring.js';

const COLORS = { b: 'cobalt', c: 'clay', o: 'olive', s: 'saffron' };

// '3b' is a fresh cobalt three, '3b*' an already fired (grey) one, '.' an empty cell
function board(...rows) {
  const parsed = rows.map((row) => row.trim().split(/\s+/));
  const cells = parsed.flat().map((t) =>
    t === '.' ? null : { value: Number(t[0]), colors: [COLORS[t[1]]], used: t.endsWith('*') });
  return { cols: parsed[0].length, rows: parsed.length, cells, broken: [] };
}
const special = (id, extra = {}) => ({ value: 1, colors: ['cobalt'], used: false, special: id, ...extra });
const ids = (r) => r.lines.flatMap((l) => l.combos.map((c) => `${l.id}:${c.id}`)).sort();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

describe('combos de números', () => {
  test('un tablero vacío no puntúa', () => {
    assert.equal(scoreBoard(board('. . .', '. . .')).total, 0);
  });
  test('una pareja suma 6 más el valor de sus caras', () => {
    const r = scoreBoard(board('4b 4c .', '. . .'));
    assert.deepEqual(ids(r), ['r0:pair']);
    assert.equal(r.total, 14);
  });
  test('un trío sustituye a la pareja y suma la línea llena', () => {
    const r = scoreBoard(board('2b 2c 2b', '. . .'));
    assert.deepEqual(ids(r), ['r0:line', 'r0:trio']);
    assert.equal(r.total, 12 + 3 + 6);
  });
  test('los dados iguales tienen que estar pegados', () => {
    assert.deepEqual(ids(scoreBoard(board('4b . 4c', '. . .'))), []);
    assert.deepEqual(ids(scoreBoard(board('4b 1c 4b', '. . .'))), ['r0:line']);
    assert.deepEqual(ids(scoreBoard(board('4b . .', '1c . .', '4b . .'))), ['c0:line']);
    assert.deepEqual(ids(scoreBoard(board('4b 4c 1b 4c'))), ['r0:line', 'r0:pair']);
  });
  test('la escalera va en orden, hacia un lado o hacia el otro', () => {
    const up = scoreBoard(board('1b 2c 3b', '. . .'));
    assert.deepEqual(ids(up), ['r0:line', 'r0:straight']);
    assert.equal(up.total, 10 + 3 + 6);
    assert.equal(scoreBoard(board('3b 2c 1b', '. . .')).total, up.total);
    assert.deepEqual(ids(scoreBoard(board('3b 1c 2b', '. . .'))), ['r0:line']);
    assert.deepEqual(ids(scoreBoard(board('1b 2c . 3b'))), []);
  });
  test('las columnas también puntúan', () => {
    assert.deepEqual(ids(scoreBoard(board('5b . .', '5c . .'))), ['c0:line', 'c0:pair']);
  });
  test('en líneas largas hay doble pareja, full, cuarteto, quinteto y escalera larga', () => {
    const kinds = (row) => ids(scoreBoard(board(row))).filter((i) => i.startsWith('r0')).map((i) => i.slice(3));
    assert.ok(kinds('2b 2c 5b 5c').includes('twoPair'));
    assert.ok(kinds('2b 2c 2b 5b 5c').includes('full'));
    assert.ok(kinds('6b 6c 6b 6c').includes('poker'));
    assert.ok(kinds('6b 6c 6b 6c 6b').includes('five'));
    assert.ok(kinds('3b 4c 5b 6c').includes('longStraight'));
    assert.ok(kinds('6b 5c 4b 3c').includes('longStraight'));
  });
  test('doble pareja y full también piden sus dados pegados', () => {
    const kinds = (row) => ids(scoreBoard(board(row))).filter((i) => i.startsWith('r0')).map((i) => i.slice(3));
    assert.deepEqual(kinds('2b 5c 2b 5c'), ['line']);
    assert.deepEqual(kinds('2b 5c 2b 5c 2b'), ['line']);
    assert.ok(kinds('5b 5c 1b 2c 2b').includes('twoPair'));
  });
});

describe('dados grises', () => {
  test('un combo solo de grises no se vuelve a cobrar', () => {
    assert.deepEqual(ids(scoreBoard(board('4b* 4c* .', '. . 1b'))), []);
  });
  test('un gris ayuda a formar un combo nuevo', () => {
    assert.deepEqual(ids(scoreBoard(board('4b* 4c .', '. . .'))), ['r0:pair']);
    assert.deepEqual(ids(scoreBoard(board('1b* 2c 3b*', '. . .'))), ['r0:line', 'r0:straight']);
    assert.deepEqual(ids(scoreBoard(board('4b* . 4c', '. . .'))), []);
  });
});

describe('colores y panel', () => {
  test('monocolor multiplica por 1,4', () => {
    const r = scoreBoard(board('1b 3b 6b', '. . .'));
    assert.deepEqual(ids(r), ['r0:line', 'r0:mono']);
    near(r.mult, 1.4);
    assert.equal(r.total, Math.round(13 * 1.4));
  });
  test('colores distintos multiplica por 1,25', () => {
    near(scoreBoard(board('1b 3c 6o', '. . .')).mult, 1.25);
  });
  test('una línea de dos no tiene combo de color', () => {
    near(scoreBoard(board('1b . .', '3b . .')).mult, 1);
  });
  test('llenar el tablero da el panel completo', () => {
    assert.equal(scoreBoard(board('1b* 3b* 6c*', '2c 4c 6b')).panel, true);
    assert.equal(scoreBoard(board('1b* 3b* 6c*', '2c 4c .')).panel, false);
  });
  test('un hueco roto no impide ni la línea ni el panel, pero no cuenta', () => {
    const b = board('1b 3c .', '2c 4c 6b');
    b.broken = [2];
    const r = scoreBoard(b);
    assert.equal(r.panel, true);
    assert.ok(ids(r).includes('r0:line'));
  });
  test('un hueco roto separa los dados de sus lados', () => {
    const b = board('4b . 4c', '. . .');
    b.broken = [1];
    assert.deepEqual(ids(scoreBoard(b)), ['r0:line']);
  });
});

describe('niveles', () => {
  test('subir de nivel la pareja aumenta su valor', () => {
    const b = board('4b 4c .', '. . .');
    assert.ok(scoreBoard(b, { levels: { pair: 2 } }).total > scoreBoard(b).total);
  });
});

describe('dados especiales', () => {
  test('vidriera cuenta como todos los colores', () => {
    const b = board('1b 3b .', '. . .');
    b.cells[2] = special('glass', { value: 6, colors: [] });
    assert.ok(ids(scoreBoard(b)).includes('r0:mono'));
  });
  test('comodín toma el número que más conviene', () => {
    const b = board('6b 6c .', '. . .');
    b.cells[2] = special('wild');
    const r = scoreBoard(b);
    assert.ok(ids(r).includes('r0:trio'));
    assert.equal(r.values[2], 6);
  });
  test('espejo copia número y color del vecino elegido', () => {
    const b = board('5c . 2b', '. . .');
    b.cells[1] = special('mirror', { aim: 0 });
    assert.equal(scoreBoard(b).values[1], 5);
    b.cells[1].aim = 2;
    assert.equal(scoreBoard(b).values[1], 2);
  });
  test('marea reactiva los grises de su fila', () => {
    const b = board('4b* 4c* .', '. . .');
    b.cells[2] = special('tide', { value: 1 });
    const r = scoreBoard(b);
    assert.ok(ids(r).includes('r0:pair'));
    assert.deepEqual(r.revived, [0, 1]);
  });
  test('sol duplica los combos de su fila y columna', () => {
    const b = board('4b 4c .', '. . .');
    const plain = board('4b 4c 1b', '. . .');
    b.cells[2] = special('sun', { value: 1 });
    assert.equal(scoreBoard(b).total, scoreBoard(plain).total * 2);
  });
  test('volcán rompe a sus vecinos y suma tres veces su valor', () => {
    const b = board('4b* . 5c*', '. 2b* .');
    b.cells[1] = special('volcano', { value: 1 });
    const r = scoreBoard(b);
    assert.deepEqual([...r.destroyed].sort(), [0, 2, 4]);
    assert.equal(r.eruption, 33);
  });
});

describe('azulejos', () => {
  test('Gemelas sube el multiplicador por cada pareja', () => {
    const r = scoreBoard(board('4b 4c .', '. . .'), { tiles: [{ uid: 1, id: 'twins', n: 0 }] });
    assert.ok(r.mult > 1);
    assert.equal(r.tileEvents[0].uid, 1);
  });
  test('Salto permite escaleras con un hueco', () => {
    const b = board('1b 2c 4b', '. . .');
    assert.ok(!ids(scoreBoard(b)).includes('r0:straight'));
    const leap = { tiles: [{ uid: 1, id: 'leap', n: 0 }] };
    assert.ok(ids(scoreBoard(b, leap)).includes('r0:straight'));
    assert.ok(ids(scoreBoard(board('6b 4c 3b', '. . .'), leap)).includes('r0:straight'));
    assert.ok(!ids(scoreBoard(board('4b 1c 2b', '. . .'), leap)).includes('r0:straight'));
    assert.ok(!ids(scoreBoard(board('1b 3c 5b', '. . .'), leap)).includes('r0:straight'));
  });
  test('Noria une el 6 y el 1', () => {
    const wheel = { tiles: [{ uid: 1, id: 'wheel', n: 0 }] };
    assert.ok(ids(scoreBoard(board('5b 6c 1b 3c'), wheel)).includes('r0:straight'));
    assert.ok(ids(scoreBoard(board('2b 1c 6b', '. . .'), wheel)).includes('r0:straight'));
    assert.ok(!ids(scoreBoard(board('6b 5c 1b', '. . .'), wheel)).includes('r0:straight'));
  });
  test('el orden de los azulejos importa', () => {
    const b = board('4b 4c .', '. . .');
    const twins = { uid: 1, id: 'twins', n: 0 };
    const dusk = { uid: 2, id: 'dusk', n: 0 };
    const o = { turn: 3, maxTurns: 3 };
    assert.ok(scoreBoard(b, { ...o, tiles: [twins, dusk] }).mult > scoreBoard(b, { ...o, tiles: [dusk, twins] }).mult);
  });
  test('Eco repite el azulejo de su izquierda', () => {
    const b = board('4b 4c .', '. . .');
    const one = scoreBoard(b, { tiles: [{ uid: 1, id: 'twins', n: 0 }] });
    const two = scoreBoard(b, { tiles: [{ uid: 1, id: 'twins', n: 0 }, { uid: 2, id: 'echo', n: 0 }] });
    near(two.mult - 1, (one.mult - 1) * 2);
  });
});

describe('rondas especiales', () => {
  test('sin color no hay monocolor', () => {
    near(scoreBoard(board('1b 3b 6b', '. . .'), { boss: 'dull' }).mult, 1);
  });
  test('sin parejas la pareja no puntúa', () => {
    assert.ok(!ids(scoreBoard(board('4b 4c .', '. . .'), { boss: 'noPairs' })).includes('r0:pair'));
  });
});
