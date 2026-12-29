import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/core/run.js';
import { replaced, replacedAll } from '../src/core/kiln.js';
import { ALL_COLORS, BAGS, BOSSES, CELLS, CHISEL, RECIPES, SPECIALS, STAGES, TILES, bossText, comboPrice, comboRound, comboValue, levelChanges, levelRules } from '../src/core/catalog.js';

const start = (seed = 1, options) => game.createRun(seed, options);
const own = (run, ...ids) => ids.forEach((id) => run.tiles.push({ uid: 900 + run.tiles.length, id }));
const unique = (run, id, value = SPECIALS[id].faces[0]) => run.specials.push({ uid: 500 + run.specials.length, id, face: 0, value, used: false });
function fillHand(run) {
  run.hand.forEach((die) => {
    const cell = run.board.cells.findIndex((c, i) => !c && !run.board.broken.includes(i));
    if (cell >= 0) game.place(run, die.uid, cell);
  });
}
function toShop(run) { run.target = 1; fillHand(run); game.endTurn(run); }

describe('inicio', () => {
  test('empieza con un tablero de 3×2 y 4 dados en la mano', () => {
    const run = start();
    assert.equal(run.board.cols, 3);
    assert.equal(run.board.rows, 2);
    assert.equal(run.hand.length, 4);
    assert.ok(run.hand.every((d) => d.value === d.faces[d.face]));
  });
  test('la misma semilla da la misma partida', () => assert.deepEqual(start(7), start(7)));
  test('la partida se puede guardar y recuperar', () => {
    const run = start(3, { bag: 'relics', difficulty: 4 });
    const copy = JSON.parse(JSON.stringify(run));
    fillHand(run); fillHand(copy);
    game.endTurn(run); game.endTurn(copy);
    assert.deepEqual(copy, JSON.parse(JSON.stringify(run)));
  });
});

describe('bolsas', () => {
  const colors = (run) => run.bag.map((d) => d.colors[0]);
  test('la del alfarero lleva tres dados de cada color, cada uno con sus caras', () => {
    const run = start();
    assert.equal(run.bag.length, 12);
    for (const c of ['cobalt', 'saffron', 'emerald', 'clay']) assert.equal(colors(run).filter((x) => x === c).length, 3);
    assert.deepEqual(run.bag.find((d) => d.colors[0] === 'cobalt').faces, [1, 2, 2, 4, 6, 6]);
  });
  test('la de azafrán es toda amarilla y la par solo tiene 2, 4 y 6', () => {
    assert.ok(colors(start(1, { bag: 'saffron' })).every((c) => c === 'saffron'));
    assert.ok(start(1, { bag: 'even' }).bag.every((d) => d.faces.join() === '2,2,4,4,6,6'));
  });
  test('Tres reliquias empieza con tres dados únicos y dados de mármol del 1 al 6', () => {
    const run = start(1, { bag: 'relics' });
    assert.equal(new Set(run.specials.map((s) => s.id)).size, 3);
    assert.ok(run.bag.every((d) => d.colors[0] === 'marble' && d.faces.join() === '1,2,3,4,5,6'));
  });
  test('las bolsas que se abren después piden algo más', () => {
    for (const bag of ['saffron', 'even', 'relics']) assert.ok(start(1, { bag }).target > start(1).target * 1.02);
  });
  test('cada ronda llega un dado más de la misma bolsa', () => {
    for (const bag of Object.keys(BAGS)) {
      const run = start(1, { bag });
      toShop(run); game.nextRound(run);
      assert.equal(run.bag.length, 13);
      assert.ok(BAGS[bag].colors.includes(run.bag[12].colors[0]));
    }
  });
});

describe('niveles de dificultad', () => {
  test('los objetivos suben un 20% desde el segundo y un 32% desde el quinto', () => {
    const target = (difficulty) => start(1, { difficulty }).target;
    assert.ok(Math.abs(target(1) - target(0) * 1.2) <= 2.5);
    assert.ok(Math.abs(target(4) - target(0) * 1.32) <= 2.5);
  });
  test('el último nivel de la bolsa del alfarero sube menos los objetivos, y lo dice', () => {
    const target = (bag, difficulty) => start(1, { bag, difficulty }).target;
    assert.ok(Math.abs(target('classic', 5) - target('classic', 0) * 1.2) <= 2.5);
    for (const bag of ['saffron', 'even', 'relics']) assert.equal(target(bag, 5), target(bag, 4));
    assert.ok(levelChanges('classic', 5).some((text) => text.startsWith('Los objetivos piden un 20% más')));
    assert.ok(levelChanges('classic', 4).some((text) => text.startsWith('Los objetivos piden un 32% más')));
    assert.ok(levelChanges('even', 5).some((text) => text.startsWith('Los objetivos piden un 32% más')));
  });
  test('los cambios de un nivel incluyen los anteriores, con un solo aumento de objetivos', () => {
    assert.deepEqual(levelChanges('classic', 0), ['Reglas normales']);
    assert.equal(levelChanges('classic', 3).length, 3);
    for (let level = 1; level < 6; level++) assert.equal(levelChanges('relics', level).filter((text) => text.startsWith('Los objetivos')).length, 1);
  });
  test('desde el segundo hay casillas especiales y nunca en un hueco roto', () => {
    const count = (run) => run.board.mods.filter(Boolean).length;
    assert.equal(count(start()), 0);
    for (let seed = 1; seed < 40; seed++) {
      assert.equal(count(start(seed, { difficulty: 1 })), 1);
      const run = start(seed, { difficulty: 5 });
      assert.ok([1, 2].includes(count(run)));
      assert.ok(run.board.mods.filter(Boolean).every((m) => CELLS[m.id] && (m.id !== 'glaze' || ALL_COLORS.includes(m.color))));
      assert.ok(run.board.broken.every((i) => !run.board.mods[i]));
    }
  });
  test('desde el tercero se gana menos oro', () => {
    const gold = (difficulty) => { const run = start(1, { difficulty }); toShop(run); return run.income.total; };
    assert.ok(gold(2) < gold(1));
  });
  test('desde el cuarto el horno cuesta 3', () => {
    assert.equal(game.bakePrice(start(1, { difficulty: 2 })), 0);
    assert.equal(game.bakePrice(start(1, { difficulty: 3 })), 3);
  });
  test('en el sexto solo caben 4 azulejos y 2 dados únicos, y el horno ofrece una receta', () => {
    assert.deepEqual([levelRules(5).tiles, levelRules(5).specials], [4, 2]);
    const run = start(1, { difficulty: 5, bag: 'relics' });
    assert.equal(run.specials.length, 2);
    toShop(run);
    assert.equal(run.shop.recipes.length, 1);
    run.gold = 500;
    own(run, 'aces', 'sixes', 'acanthus', 'corners');
    assert.equal(game.buyTile(run, 0), false);
    assert.equal(game.buySpecial(run), false);
  });
});

describe('colocar', () => {
  test('un dado se puede mover y recoger mientras dura el turno', () => {
    const run = start();
    const { uid } = run.hand[0];
    assert.ok(game.place(run, uid, 0));
    assert.ok(game.place(run, uid, 3));
    assert.equal(run.board.cells[0], null);
    assert.ok(game.pickUp(run, uid));
    assert.equal(run.board.cells[3], null);
  });
  test('dos dados del turno se intercambian', () => {
    const run = start();
    const [a, b] = run.hand;
    game.place(run, a.uid, 0); game.place(run, b.uid, 1); game.place(run, a.uid, 1);
    assert.equal(run.board.cells[1].uid, a.uid);
    assert.equal(run.board.cells[0].uid, b.uid);
  });
  test('no se puede colocar sobre un gris ni sobre un hueco roto', () => {
    const run = start();
    run.target = 9999;
    game.place(run, run.hand[0].uid, 0);
    game.endTurn(run);
    assert.equal(game.place(run, run.hand[0].uid, 0), false);
    run.board.broken = [1];
    assert.equal(game.place(run, run.hand[0].uid, 1), false);
  });
});

describe('turnos', () => {
  test('al cerrar el turno los dados se quedan en gris y llegan otros 4', () => {
    const run = start();
    run.target = 9999;
    fillHand(run);
    game.endTurn(run);
    assert.equal(run.board.cells.filter((c) => c?.used).length, 4);
    assert.equal(run.hand.length, 4);
    assert.equal(run.turn, 2);
    assert.equal(game.pickUp(run, run.board.cells[0].uid), false);
  });
  test('llegar al objetivo gana la ronda y paga oro, con uno más por turno sin usar', () => {
    const run = start();
    toShop(run);
    assert.equal(run.phase, 'shop');
    assert.equal(run.income.turns, 2);
    assert.equal(run.gold, run.income.total);
  });
  test('gastar los tres turnos sin llegar pierde la partida', () => {
    const run = start();
    run.target = 9999;
    game.endTurn(run); game.endTurn(run);
    assert.equal(run.phase, 'play');
    game.endTurn(run);
    assert.equal(run.phase, 'lost');
  });
  test('la previsión coincide con lo que se puntúa y cuenta los usos', () => {
    const run = start();
    fillHand(run);
    const expected = game.preview(run);
    assert.equal(game.endTurn(run).total, expected.total);
    assert.equal(Object.values(run.uses).reduce((a, b) => a + b, 0), expected.combos.length);
  });
  test('el Esmalte eterno no se vuelve gris y sigue puntuando', () => {
    const run = start();
    run.target = 9999;
    const { uid, value } = run.hand[0];
    run.hand[0].baked.eternal = 1;
    game.place(run, uid, 0);
    game.endTurn(run);
    assert.equal(game.isGrey(run.board.cells[0]), false);
    assert.equal(game.chisel(run, 0), false);
    game.place(run, run.hand[0].uid, 5);
    assert.ok(game.preview(run).points >= value + run.hand[0].value);
  });
});

describe('casillas especiales', () => {
  test('en Arena blanda el dado desaparece al puntuar', () => {
    const run = start();
    run.target = 9999;
    run.board.mods[0] = { id: 'fragile' };
    fillHand(run);
    game.endTurn(run);
    assert.equal(run.board.cells[0], null);
    assert.ok(run.board.cells[1].used);
  });
});

describe('cincel', () => {
  test('quita un gris una vez por ronda', () => {
    const run = start();
    run.target = 9999;
    fillHand(run);
    assert.equal(game.chisel(run, 0), false);
    game.endTurn(run);
    assert.ok(game.chisel(run, 0));
    assert.equal(run.board.cells[0], null);
    assert.equal(game.chisel(run, 1), false);
  });
  test('se puede mejorar dos veces, y la segunda cuesta el triple', () => {
    const run = start();
    toShop(run);
    run.gold = 100;
    const prices = [];
    while (game.toolOffer(run)) { prices.push(game.toolOffer(run).price); game.buyTool(run); }
    assert.equal(prices.length, 2);
    assert.equal(prices[1], prices[0] * 3);
  });
  test('se puede mejorar en la tienda y con el azulejo Segundo cincel', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    own(run, 'chisel');
    assert.ok(game.buyTool(run));
    game.nextRound(run);
    assert.equal(run.chiselLeft, 3);
  });
  test('el Cincel de Midas da 2 de oro por golpe', () => {
    const run = start();
    run.target = 9999;
    own(run, 'midas');
    fillHand(run); game.endTurn(run);
    const before = run.gold;
    game.chisel(run, 0);
    assert.equal(run.gold, before + 2);
    assert.equal(game.preview(run).total, 0);
    game.place(run, run.hand[0].uid, 0);
    assert.ok(game.preview(run).steps.some((s) => s.type === 'tile' && s.points === 8));
  });
  test('en la ronda sin cincel no se puede usar', () => {
    const run = start();
    run.target = 9999;
    fillHand(run); game.endTurn(run);
    run.boss = 'stuck';
    assert.equal(game.chisel(run, 0), false);
  });
});

describe('dados únicos', () => {
  test('se usan una sola vez por ronda y vuelven en la siguiente', () => {
    const run = start();
    unique(run, 'glass');
    run.target = 9999;
    assert.ok(game.place(run, 500, 0));
    game.endTurn(run);
    assert.equal(run.specials[0].used, true);
    assert.equal(game.place(run, 500, 1), false);
    run.target = 1; fillHand(run); game.endTurn(run);
    game.nextRound(run);
    assert.equal(run.specials[0].used, false);
  });
  test('Pico rompe los grises que señala y deja en paz a los dados nuevos', () => {
    const run = start();
    run.target = 9999;
    game.place(run, run.hand[0].uid, 0);
    game.endTurn(run);
    unique(run, 'pick', 'cross');
    game.place(run, 500, 1);
    game.place(run, run.hand[0].uid, 2);
    game.endTurn(run);
    assert.equal(run.board.cells[0], null);
    assert.ok(run.board.cells[2].used);
  });
  test('la marca de Impronta dura hasta que crece el tablero', () => {
    const run = start();
    unique(run, 'imprint', 'gold');
    run.target = 1;
    game.place(run, 500, 2);
    fillHand(run);
    game.endTurn(run);
    game.nextRound(run);
    assert.deepEqual(run.board.mods[2], { id: 'gold' });
    for (let i = 0; i < 3; i++) { toShop(run); game.nextRound(run); }
    assert.equal(run.round, 5);
    assert.ok(run.board.mods.every((m) => !m));
  });
  test('Impronta desaparece y graba su casilla', () => {
    const run = start();
    run.target = 9999;
    unique(run, 'imprint', 'glaze:cobalt');
    game.place(run, 500, 2);
    game.endTurn(run);
    assert.equal(run.board.cells[2], null);
    assert.deepEqual(run.board.mods[2], { id: 'glaze', color: 'cobalt' });
  });
  test('el número que pone Matriz se queda en los grises', () => {
    const run = start();
    run.target = 9999;
    run.hand[0].value = 6;
    game.place(run, run.hand[0].uid, 0);
    unique(run, 'matrix', 3);
    game.place(run, 500, 1);
    game.endTurn(run);
    assert.equal(run.board.cells[0].value, 3);
  });
});

describe('progresión', () => {
  test('el tablero crece cada cuatro rondas', () => {
    const run = start();
    for (let i = 0; i < 4; i++) { toShop(run); game.nextRound(run); }
    assert.equal(run.round, 5);
    assert.equal(run.board.rows, STAGES[1].rows);
  });
  test('la cuarta ronda es especial, se conoce desde el principio y se avisa del objetivo real', () => {
    const run = start();
    run.nextBoss = 'short';
    for (let i = 0; i < 2; i++) { toShop(run); game.nextRound(run); }
    const announced = game.nextTarget(run);
    assert.ok(announced < game.targetFor(4));
    toShop(run); game.nextRound(run);
    assert.equal(run.boss, 'short');
    assert.equal(run.target, announced);
  });
  test('una partida guardada con objetivos antiguos toma los actuales', () => {
    const run = start();
    const { target } = run;
    run.target = 9999;
    game.setTarget(run);
    assert.equal(run.target, target);
  });
  test('superar la ronda 16 gana la partida y permite seguir', () => {
    const run = start();
    run.round = 16;
    toShop(run);
    assert.equal(run.phase, 'won');
    game.keepPlaying(run);
    assert.equal(run.phase, 'shop');
    game.nextRound(run);
    assert.equal(run.round, 17);
    assert.ok(run.target > 0);
  });
});

describe('callejones sin salida', () => {
  // A turn that fills the board without reaching the target
  const full = (change = () => {}) => {
    const run = start();
    Object.assign(run, { target: 9999, chiselLeft: 1 });
    run.board.cells = run.board.cells.map((_, i) => (i < 5 ? { uid: 90 + i, face: 0, value: 1, faces: [1, 1, 1, 1, 1, 1], colors: ['clay'], baked: {}, wild: [], used: true } : null));
    change(run);
    game.place(run, run.hand[0].uid, 5);
    return run;
  };
  test('con el tablero lleno y sin cincel se acaba la partida, sin turnos vacíos', () => {
    for (const change of [(run) => { run.boss = 'stuck'; }, (run) => { run.chiselLeft = 0; }]) {
      const run = full(change);
      assert.equal(game.isBlocked(run), false);
      game.endTurn(run);
      assert.equal(run.phase, 'lost');
      assert.ok(run.turn < run.maxTurns);
      assert.equal(game.isBlocked(run), true);
      assert.equal(run.blocked, true);
    }
  });
  test('perder en el último turno no es quedarse sin salida', () => {
    const run = full((r) => { r.chiselLeft = 0; r.turn = r.maxTurns; });
    game.endTurn(run);
    assert.equal(run.phase, 'lost');
    assert.ok(!run.blocked);
  });
  test('los dados que no se vuelven grises no se pueden romper, así que también cierran el tablero', () => {
    const run = full((r) => { r.board.cells.forEach((c) => { if (c) c.baked = { eternal: 1 }; }); r.hand[0].baked = { eternal: 1 }; });
    game.endTurn(run);
    assert.equal(run.phase, 'lost');
  });
  test('si queda un golpe de cincel y algo que romper, se sigue', () => {
    const run = full();
    game.endTurn(run);
    assert.equal(run.phase, 'play');
    assert.equal(game.isBlocked(run), false);
    assert.ok(game.chisel(run, 0));
    assert.ok(game.place(run, run.hand[0].uid, 0));
  });
  test('si esa jugada llega al objetivo, se gana', () => {
    const run = full((r) => { r.boss = 'stuck'; r.target = 1; });
    game.endTurn(run);
    assert.equal(run.phase, 'shop');
  });
  test('se sabe antes de puntuar que esa jugada cierra la partida, y mirarlo no cambia nada', () => {
    const run = full((r) => { r.chiselLeft = 0; });
    const before = structuredClone(run);
    assert.equal(game.endsHere(run), true);
    assert.deepEqual(run, before);
    assert.equal(game.endsHere(full()), false);
    // In the last turn there is nothing to warn about: it is over anyway
    assert.equal(game.endsHere(full((r) => { r.chiselLeft = 0; r.turn = r.maxTurns; })), false);
    assert.equal(game.endsHere(full((r) => { r.chiselLeft = 0; r.target = 1; })), false);
  });
  test('La grieta nunca rompe el último hueco libre', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = start(seed);
      Object.assign(run, { boss: 'broken', target: 9999, chiselLeft: 0 });
      run.hand.forEach((d, i) => game.place(run, d.uid, i));
      game.pickUp(run, run.hand[3].uid);
      run.board.broken = [5, 3];
      run.board.cells[4] = null;
      game.endTurn(run);
      assert.equal(run.phase, 'play');
      assert.equal(run.board.broken.length, 2);
      assert.ok(game.place(run, run.hand[0].uid, 4));
    }
  });
  test('una partida guardada en un callejón se da por perdida al volver', () => {
    const run = full((r) => { r.chiselLeft = 0; });
    run.board.cells.forEach((c) => { c.used = true; });
    assert.equal(game.isBlocked(run), true);
  });
});

describe('turno extra', () => {
  // In the shop after that round, with gold to spare
  const inShop = (round, options) => {
    const run = start(1, options);
    run.round = round;
    toShop(run);
    run.gold = 200;
    return run;
  };
  const fullChisel = (run) => { while (game.toolOffer(run)?.id === 'chisel') assert.ok(game.buyTool(run)); };
  test('la tienda ofrece primero el cincel, hasta tenerlo al máximo', () => {
    const run = inShop(8);
    assert.equal(game.toolOffer(run).id, 'chisel');
    fullChisel(run);
    assert.equal(run.chisel, CHISEL.most);
    assert.equal(game.toolOffer(run).id, 'turn');
  });
  test('sale en la tienda de antes de la ronda 9, no antes', () => {
    const run = inShop(7);
    fullChisel(run);
    assert.equal(game.toolOffer(run), null);
    assert.equal(game.buyTool(run), false);
    toShop(Object.assign(run, { phase: 'play' }));
    game.nextRound(run);
    toShop(run);
    assert.equal(run.round, 8);
    assert.equal(game.toolOffer(run).id, 'turn');
  });
  test('se compra una vez, cuesta oro y da un turno más en cada ronda', () => {
    const run = inShop(8);
    fullChisel(run);
    const { price } = game.toolOffer(run);
    const before = run.gold;
    assert.ok(game.buyTool(run));
    assert.equal(run.gold, before - price);
    assert.equal(game.toolOffer(run), null);
    for (let round = 9; round < 12; round++) {
      game.nextRound(run);
      assert.equal(run.maxTurns, 4);
      toShop(run);
    }
  });
  test('sin oro no se compra', () => {
    const run = inShop(8);
    fullChisel(run);
    run.gold = 0;
    assert.equal(game.buyTool(run), false);
  });
  test('El reloj de arena quita uno también con él', () => {
    const run = inShop(8);
    fullChisel(run);
    game.buyTool(run);
    Object.assign(run, { round: 11, nextBoss: 'short' });
    game.nextRound(run);
    assert.equal(run.maxTurns, 3);
  });
  test('las partidas guardadas de antes siguen con tres turnos', () => {
    const run = inShop(8);
    delete run.extraTurns;
    game.nextRound(run);
    assert.equal(run.maxTurns, 3);
  });
});

describe('tablero', () => {
  test('crece hasta 4×4 y ahí se queda, también al seguir después de ganar', () => {
    const run = start();
    for (const [round, size, hand] of [[1, 6, 4], [5, 9, 4], [9, 12, 5], [13, 16, 6], [17, 16, 6], [25, 16, 6]]) {
      Object.assign(run, { round: round - 1, phase: 'shop', nextBoss: 'dull' });
      game.nextRound(run);
      assert.equal(run.board.cells.length, size, `ronda ${round}`);
      assert.equal(run.hand.length, hand, `ronda ${round}`);
    }
  });
  test('solo avisa de que crece cuando crece', () => {
    const run = start();
    Object.assign(run, { round: 16, phase: 'shop' });
    game.nextRound(run);
    assert.equal(run.grew, false);
  });
});

describe('jefes', () => {
  // A run standing in a special round of the given kind
  const against = (boss, { seed = 1, bag, round = 8, tiles = [], color = 'cobalt' } = {}) => {
    const run = start(seed, { bag });
    own(run, ...tiles);
    Object.assign(run, { round: round - 1, phase: 'shop', nextBoss: boss, nextColor: color });
    game.nextRound(run);
    run.target = 9999;
    return run;
  };
  test('no se repite ninguno de los dos últimos, y cada bolsa evita los que no van con ella', () => {
    for (const bag of Object.keys(BAGS)) {
      for (let seed = 1; seed <= 25; seed++) {
        const run = start(seed, { bag });
        const faced = [];
        for (let i = 0; i < 15; i++) { if (run.boss) faced.push(run.boss); toShop(run); game.nextRound(run); }
        assert.equal(new Set(faced.slice(0, 3)).size, faced.slice(0, 3).length);
        for (const id of faced) assert.ok(!(BOSSES[id].avoid ?? []).includes(bag), `${id} en ${bag}`);
        assert.notEqual(faced[0], 'slumber');
      }
    }
  });
  test('El eclipse anuncia su color', () => {
    const run = against('eclipse', { color: 'clay' });
    assert.equal(run.bossColor, 'clay');
    assert.equal(bossText('eclipse', 'clay'), 'Los dados rojos no suman, como si fueran grises');
    assert.equal(bossText('eclipse'), 'Los dados de un color no suman, como si fueran grises');
  });
  test('La mano corta reparte un dado menos', () => {
    assert.equal(against('few').hand.length, STAGES[1].hand - 1);
  });
  test('La grieta rompe un hueco vacío al empezar y otro en cada turno', () => {
    const run = against('broken');
    assert.equal(run.board.broken.length, 1);
    fillHand(run);
    game.endTurn(run);
    assert.equal(run.board.broken.length, 2);
    assert.ok(run.board.broken.every((i) => !run.board.cells[i]));
  });
  test('El sueño del sultán duerme dos azulejos distintos cada turno', () => {
    const run = against('slumber', { tiles: ['aces', 'sixes', 'corners', 'midas'] });
    assert.equal(run.asleep.length, 2);
    assert.equal(game.awake(run).length, 2);
    const slept = new Set();
    for (let seed = 1; seed < 12; seed++) against('slumber', { seed, tiles: ['aces', 'sixes', 'corners', 'midas'] }).asleep.forEach((uid) => slept.add(uid));
    assert.equal(slept.size, 4);
  });
  test('un azulejo dormido no hace nada', () => {
    const run = against('slumber', { tiles: ['corners'] });
    game.place(run, run.hand[0].uid, 0);
    assert.ok(!game.preview(run).steps.some((s) => s.type === 'tile'));
  });
  test('El peaje cobra, pero nunca deja el oro en negativo', () => {
    const run = against('toll');
    run.gold = 2;
    fillHand(run);
    game.endTurn(run);
    assert.equal(run.gold, 0);
  });
});

describe('tienda', () => {
  test('comprar gasta oro y ocupa un hueco', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    const { id, price } = run.shop.tiles[0];
    assert.equal(price, TILES[id].price);
    assert.ok(game.buyTile(run, 0));
    assert.equal(run.tiles.length, 1);
    assert.equal(run.gold, 50 - price);
    assert.equal(game.buyTile(run, 0), false);
  });
  test('no se puede comprar sin oro ni con los huecos llenos', () => {
    const run = start();
    toShop(run);
    run.gold = 0;
    assert.equal(game.buyTile(run, 0), false);
    run.gold = 50;
    own(run, 'aces', 'sixes', 'chisel', 'midas', 'corners');
    assert.equal(game.buyTile(run, 0), false);
  });
  test('vender devuelve la mitad y ordenar cambia el orden', () => {
    const run = start();
    toShop(run);
    own(run, 'aces', 'alhambra');
    game.moveTile(run, run.tiles[1].uid, 0);
    assert.equal(run.tiles[0].id, 'alhambra');
    const before = run.gold;
    assert.ok(game.sellTile(run, run.tiles[0].uid));
    assert.equal(run.gold, before + 5);
  });
  test('no ofrece lo que ya tienes, y lo legendario no llega hasta la ronda 8', () => {
    const run = start();
    toShop(run);
    own(run, 'aces', 'sixes', 'chisel');
    for (let i = 0; i < 60; i++) {
      run.gold = 500;
      game.refreshShop(run);
      assert.ok(run.shop.tiles.every((o) => !['aces', 'sixes', 'chisel'].includes(o.id)));
      assert.ok(run.shop.tiles.every((o) => TILES[o.id].rarity !== 'legendary'));
    }
  });
  test('ofrece tres mejoras de combo distintas que ya sirven en la ronda siguiente', () => {
    const run = start();
    toShop(run);
    for (let i = 0; i < 20; i++) {
      const ids = run.shop.combos.map((o) => o.id);
      assert.equal(new Set(ids).size, 3);
      assert.ok(ids.every((id) => comboRound(id) <= run.round + 1));
      run.gold = 500;
      game.refreshShop(run);
    }
    assert.equal(comboRound('quartet'), 9);
  });
  test('subir un combo aumenta su nivel', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    const { id } = run.shop.combos[0];
    assert.ok(game.buyCombo(run, 0));
    assert.equal(run.levels[id], 2);
  });
  test('subir un combo difícil da más por el mismo oro que subir la pareja', () => {
    const worth = (id) => (comboValue(id, 2) - comboValue(id, 1)) / comboPrice(id, 1);
    for (const id of ['trio', 'quartet', 'straight', 'longStraight', 'panel']) assert.ok(worth(id) > worth('pair') * 1.2, id);
    assert.ok(worth('mono') > worth('rainbow'));
  });
  test('el dado único llega al superar a un jefe y espera hasta el siguiente', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const run = start(seed);
      const seen = [];
      for (let round = 1; round <= 13; round++) {
        toShop(run);
        seen.push(run.shop.special?.id ?? null);
        run.gold = 50;
        const before = structuredClone(run.shop.special);
        game.refreshShop(run);
        assert.deepEqual(run.shop.special, before);
        game.nextRound(run);
      }
      assert.deepEqual(seen.slice(0, 3), [null, null, null]);
      assert.ok(seen[3] && seen[7] && seen[11]);
      for (const [from, to] of [[3, 7], [7, 11], [11, 13]]) assert.equal(new Set(seen.slice(from, to)).size, 1);
      assert.notEqual(seen[3], seen[7]);
      assert.notEqual(seen[7], seen[11]);
    }
  });
  test('al comprarlo no hay otro hasta el siguiente jefe', () => {
    const run = start();
    for (let round = 1; round <= 8; round++) {
      toShop(run);
      run.gold = 50;
      if (round === 4) assert.ok(game.buySpecial(run));
      if (round >= 4 && round < 8) assert.equal(game.buySpecial(run), false);
      if (round > 4 && round < 8) assert.equal(run.shop.special, null);
      if (round === 8) assert.ok(run.shop.special);
      else game.nextRound(run);
    }
  });
  test('cada dado único tiene su precio, según lo que vale, y se vende por la mitad', () => {
    assert.ok(new Set(Object.values(SPECIALS).map((s) => s.price)).size > 1);
    for (const id of ['twin', 'imprint']) {
      const run = start();
      toShop(run);
      run.shop.special = { id, price: SPECIALS[id].price, sold: false };
      run.gold = SPECIALS[id].price;
      assert.ok(game.buySpecial(run));
      assert.equal(run.gold, 0);
      assert.ok(game.sellSpecial(run, run.specials[0].uid));
      assert.equal(run.gold, Math.floor(SPECIALS[id].price / 2));
    }
    for (let seed = 1; seed <= 20; seed++) {
      const run = start(seed);
      run.round = 4;
      toShop(run);
      assert.equal(run.shop.special.price, SPECIALS[run.shop.special.id].price);
    }
  });
  test('un dado único comprado va a la bandeja y no se vuelve a ofrecer', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    run.shop.special = null;
    assert.equal(game.buySpecial(run), false);
    run.shop.special = { id: 'bud', price: 12, sold: false };
    assert.ok(game.buySpecial(run));
    assert.equal(run.specials[0].id, 'bud');
    for (let i = 0; i < 12; i++) { game.nextRound(run); toShop(run); assert.notEqual(run.shop.special?.id, 'bud'); }
  });
});

describe('horno', () => {
  const ready = (seed = 1, options) => { const run = start(seed, options); toShop(run); return run; };
  const withRecipe = (recipe, options) => { const run = ready(1, options); run.shop.recipes = [recipe, 'gild']; return run; };
  const first = (run) => run.bag[0];

  test('cada visita ofrece dos recetas distintas, para cualquier dado de la bolsa', () => {
    const run = ready();
    assert.equal(new Set(run.shop.recipes).size, 2);
    assert.ok(run.shop.recipes.every((id) => RECIPES[id]));
    run.shop.recipes = ['double'];
    for (const { uid } of run.bag) assert.ok(game.tryBake(run, uid, 'double'));
  });
  test('la bolsa se enseña ordenada: primero los más mejorados y luego por colores', () => {
    const run = ready();
    run.bag[7].baked = { gild: 1, double: 1 };
    run.bag[2].baked = { gild: 1 };
    const shown = game.sortedBag(run);
    assert.equal(shown.length, run.bag.length);
    assert.deepEqual(shown.slice(0, 2).map((d) => d.uid), [run.bag[7].uid, run.bag[2].uid]);
    const colors = shown.slice(2).map((d) => d.colors[0]);
    assert.equal(colors.filter((c, i) => c !== colors[i - 1]).length, new Set(colors).size);
  });
  test('solo se hornea una vez por visita, y lo que enseña la prueba es lo que sale', () => {
    const run = withRecipe('wild');
    const { uid } = first(run);
    const shown = game.tryBake(run, uid, 'wild');
    assert.equal(first(run).wild.length, 0);
    assert.deepEqual(game.bake(run, uid, 'wild'), shown);
    assert.equal(shown.wild.length, 3);
    assert.equal(game.bake(run, run.bag[1].uid, 'gild'), null);
  });
  test('no vale una receta que no se ofrece ni un dado que no es tuyo', () => {
    const run = withRecipe('double');
    const other = Object.keys(RECIPES).find((id) => !run.shop.recipes.includes(id));
    assert.equal(game.bake(run, first(run).uid, other), null);
    assert.equal(game.bake(run, 9999, 'double'), null);
  });
  test('un dado solo puede llevar un eco: el nuevo sustituye al otro, y se puede volver atrás', () => {
    const run = withRecipe('colorEcho');
    const die = first(run);
    die.baked = { numberEcho: 1, gild: 1 };
    assert.equal(replaced(die, 'colorEcho'), 'numberEcho');
    assert.deepEqual(game.bake(run, die.uid, 'colorEcho').baked, { gild: 1, colorEcho: 1 });
    assert.equal(replaced(die, 'numberEcho'), 'colorEcho');
    assert.equal(game.tryBake(run, die.uid, 'colorEcho'), null);
    run.shop.recipes = ['numberEcho'];
    assert.deepEqual(game.tryBake(run, die.uid, 'numberEcho').baked, { gild: 1, numberEcho: 1 });
  });
  test('Puntos dobles es exclusivo con Comodín y con Siempre vivo', () => {
    const run = withRecipe('double');
    const die = first(run);
    die.baked = { wild: 1, eternal: 1, gild: 1 };
    die.wild = [0, 2, 4];
    assert.deepEqual(replacedAll(die, 'double'), ['wild', 'eternal']);
    const baked = game.bake(run, die.uid, 'double');
    assert.deepEqual(baked.baked, { gild: 1, double: 1 });
    assert.deepEqual(baked.wild, []);
    assert.equal(replaced(die, 'wild'), 'double');
    assert.equal(replaced(die, 'eternal'), 'double');
    run.shop.recipes = ['wild', 'eternal'];
    run.shop.baked = false;
    assert.deepEqual(game.tryBake(run, die.uid, 'wild').baked, { gild: 1, wild: 1 });
    assert.deepEqual(game.tryBake(run, die.uid, 'eternal').baked, { gild: 1, eternal: 1 });
  });
  test('Comodín y Siempre vivo pueden ir juntos', () => {
    const run = withRecipe('eternal');
    const die = first(run);
    die.baked = { wild: 1 };
    die.wild = [0, 1, 2];
    assert.deepEqual(replacedAll(die, 'eternal'), []);
    const baked = game.bake(run, die.uid, 'eternal');
    assert.deepEqual(baked.baked, { wild: 1, eternal: 1 });
    assert.deepEqual(baked.wild, [0, 1, 2]);
  });
  test('ninguna otra receta quita nada', () => {
    const run = ready();
    const die = first(run);
    die.baked = { gild: 1, numberEcho: 1 };
    for (const id of Object.keys(RECIPES)) if (id !== 'colorEcho') assert.equal(replaced(die, id), null, id);
    run.shop.recipes = ['double'];
    assert.deepEqual(game.tryBake(run, die.uid, 'double').baked, { gild: 1, numberEcho: 1, double: 1 });
  });
  test('Talla sube o baja 3 todas las caras, entre 1 y 6, una sola vez', () => {
    const run = withRecipe('raise');
    first(run).faces = [1, 2, 3, 4, 5, 6];
    assert.deepEqual(game.bake(run, first(run).uid, 'raise').faces, [4, 5, 6, 6, 6, 6]);
    run.shop.baked = false;
    assert.equal(game.bake(run, first(run).uid, 'raise'), null);
    const low = withRecipe('lower');
    first(low).faces = [1, 2, 3, 4, 5, 6];
    assert.deepEqual(game.bake(low, first(low).uid, 'lower').faces, [1, 1, 1, 1, 2, 3]);
  });
  test('Añadir esmalte suma el color elegido y la segunda vez todos', () => {
    const run = withRecipe('dye');
    const die = first(run);
    const [own1] = die.colors;
    const other = own1 === 'clay' ? 'cobalt' : 'clay';
    assert.equal(game.bake(run, die.uid, 'dye', own1), null);
    assert.deepEqual(game.bake(run, die.uid, 'dye', other).colors, [own1, other]);
    run.shop.baked = false;
    assert.deepEqual(game.bake(run, die.uid, 'dye').colors, ALL_COLORS);
  });
  test('Cara comodín llega a las seis caras la segunda vez', () => {
    const run = withRecipe('wild');
    game.bake(run, first(run).uid, 'wild');
    run.shop.baked = false;
    assert.deepEqual(game.bake(run, first(run).uid, 'wild').wild, [0, 1, 2, 3, 4, 5]);
  });
  test('cuando es de pago, sin oro no se hornea', () => {
    const run = withRecipe('double', { difficulty: 3 });
    run.gold = 2;
    assert.equal(game.bake(run, first(run).uid, 'double'), null);
    run.gold = 3;
    assert.ok(game.bake(run, first(run).uid, 'double'));
    assert.equal(run.gold, 0);
  });
});
