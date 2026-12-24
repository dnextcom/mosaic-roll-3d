import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/core/run.js';
import { STAGES, SPECIALS, comboRound } from '../src/core/catalog.js';

const start = (seed = 1) => game.createRun(seed);
const give = (run, id) => { run.tiles.push({ uid: 900 + run.tiles.length, id, n: 0 }); };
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
    assert.ok(run.hand.every((d) => d.value >= 1 && d.value <= 6));
  });
  test('la misma semilla da la misma partida', () => assert.deepEqual(start(7), start(7)));
  test('la partida se puede guardar y recuperar', () => {
    const run = start();
    const copy = JSON.parse(JSON.stringify(run));
    fillHand(run); fillHand(copy);
    game.endTurn(run); game.endTurn(copy);
    assert.deepEqual(copy, run);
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
  test('llegar al objetivo gana la ronda y paga oro', () => {
    const run = start();
    const before = run.gold;
    toShop(run);
    assert.equal(run.phase, 'shop');
    assert.ok(run.gold > before);
  });
  test('gastar los tres turnos sin llegar pierde la partida', () => {
    const run = start();
    run.target = 9999;
    game.endTurn(run); game.endTurn(run);
    assert.equal(run.phase, 'play');
    game.endTurn(run);
    assert.equal(run.phase, 'lost');
  });
  test('cuenta los usos de cada combo', () => {
    const run = start();
    toShop(run);
    assert.ok(Object.values(run.uses).some((n) => n > 0));
  });
  test('la previsión coincide con lo que se puntúa', () => {
    const run = start();
    fillHand(run);
    const expected = game.preview(run).total;
    assert.equal(game.endTurn(run).total, expected);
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
  test('mejorado tiene un uso más', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    assert.ok(game.buyChisel(run));
    game.nextRound(run);
    assert.equal(run.chiselLeft, 2);
  });
  test('en la ronda sin cincel no se puede usar', () => {
    const run = start();
    run.target = 9999;
    fillHand(run); game.endTurn(run);
    run.boss = 'stuck';
    assert.equal(game.chisel(run, 0), false);
  });
});

describe('dados especiales', () => {
  test('se usan una sola vez por ronda y vuelven en la siguiente', () => {
    const run = start();
    run.specials.push({ uid: 500, id: 'glass', value: 3, used: false });
    run.target = 9999;
    assert.ok(game.place(run, 500, 0));
    game.endTurn(run);
    assert.equal(run.specials[0].used, true);
    assert.equal(game.place(run, 500, 1), false);
    run.target = 1; fillHand(run); game.endTurn(run);
    game.nextRound(run);
    assert.equal(run.specials[0].used, false);
  });
  test('volcán deja vacíos los huecos de sus vecinos', () => {
    const run = start();
    run.target = 9999;
    run.specials.push({ uid: 500, id: 'volcano', value: 3, used: false });
    game.place(run, run.hand[0].uid, 0);
    game.place(run, 500, 1);
    game.endTurn(run);
    assert.equal(run.board.cells[0], null);
    assert.ok(run.board.cells[1].used);
  });
  test('un espejo gris conserva el número y el color que copió', () => {
    const run = start();
    run.target = 9999;
    run.specials.push({ uid: 500, id: 'mirror', value: 3, used: false });
    const die = run.hand.find((d) => d.colors[0] !== 'cobalt');
    game.place(run, die.uid, 0);
    game.place(run, 500, 1);
    game.endTurn(run);
    assert.equal(run.board.cells[1].value, die.value);
    assert.deepEqual(run.board.cells[1].colors, die.colors);
  });
  test('el espejo cambia de vecino al tocarlo', () => {
    const run = start();
    run.specials.push({ uid: 500, id: 'mirror', value: 3, used: false });
    game.place(run, run.hand[0].uid, 0);
    game.place(run, run.hand[1].uid, 2);
    game.place(run, 500, 1);
    const first = run.board.cells[1].aim;
    game.turnMirror(run, 1);
    assert.notEqual(run.board.cells[1].aim, first);
  });
});

describe('progresión', () => {
  test('el tablero crece cada cuatro rondas', () => {
    const run = start();
    for (let i = 0; i < 4; i++) { toShop(run); game.nextRound(run); }
    assert.equal(run.round, 5);
    assert.equal(run.board.rows, STAGES[1].rows);
  });
  test('la cuarta ronda es especial y se conoce desde el principio', () => {
    const run = start();
    const announced = run.nextBoss;
    assert.ok(announced);
    for (let i = 0; i < 3; i++) { toShop(run); game.nextRound(run); }
    assert.equal(run.boss, announced);
  });
  test('las rondas especiales más duras piden menos puntos y se avisa del objetivo real', () => {
    const run = start();
    for (let i = 0; i < 2; i++) { toShop(run); game.nextRound(run); }
    run.nextBoss = 'short';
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

describe('tienda', () => {
  test('comprar gasta oro y ocupa un hueco', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    const { price } = run.shop.tiles[0];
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
    for (let i = 0; i < 5; i++) give(run, 'dawn');
    assert.equal(game.buyTile(run, 0), false);
  });
  test('vender devuelve parte del precio y ordenar cambia el orden', () => {
    const run = start();
    toShop(run);
    give(run, 'dawn'); give(run, 'dusk');
    game.moveTile(run, run.tiles[1].uid, 0);
    assert.equal(run.tiles[0].id, 'dusk');
    const before = run.gold;
    assert.ok(game.sellTile(run, run.tiles[0].uid));
    assert.ok(run.gold > before);
  });
  test('no ofrece un azulejo que ya tienes', () => {
    const run = start();
    toShop(run);
    run.gold = 500;
    for (let i = 0; i < 30; i++) {
      game.buyTile(run, 0);
      if (run.tiles.length > 4) run.tiles.length = 4;
      game.refreshShop(run);
      const owned = run.tiles.map((t) => t.id);
      assert.ok(run.shop.tiles.every((o) => !owned.includes(o.id)));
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
  });
  test('el cuarteto y la escalera larga llegan con el tablero de cuatro y se pueden mejorar', () => {
    assert.equal(comboRound('pair'), 1);
    assert.equal(comboRound('poker'), 9);
    assert.equal(comboRound('longStraight'), 9);
    const run = start();
    run.round = 8;
    toShop(run);
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      run.gold = 500;
      game.refreshShop(run);
      run.shop.combos.forEach((o) => seen.add(o.id));
    }
    assert.ok(seen.has('poker') && seen.has('longStraight'));
  });
  test('subir un combo aumenta su nivel', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    const { id } = run.shop.combos[0];
    assert.ok(game.buyCombo(run, 0));
    assert.equal(run.levels[id], 2);
  });
  test('un dado especial va a la bandeja', () => {
    const run = start();
    toShop(run);
    run.gold = 50;
    assert.ok(game.buySpecial(run));
    assert.ok(SPECIALS[run.specials[0].id]);
  });
});

describe('oro', () => {
  test('Hucha da 1 de oro por turno sin usar', () => {
    const run = start();
    give(run, 'purse');
    toShop(run);
    assert.deepEqual(run.income.extra.map((e) => e.gold), [2]);
  });
});

describe('horno', () => {
  const ready = () => { const run = start(); toShop(run); run.gold = 100; return run; };
  test('subir aumenta todas las caras sin pasar de 6', () => {
    const run = ready();
    const { uid } = run.bag[0];
    assert.deepEqual(game.stoke(run, uid).faces, [3, 4, 5, 6, 6, 6]);
    game.stoke(run, uid); game.stoke(run, uid);
    assert.deepEqual(run.bag[0].faces, [6, 6, 6, 6, 6, 6]);
    const { gold } = run;
    assert.equal(game.stoke(run, uid), null);
    assert.equal(run.gold, gold);
  });
  test('repetir cambia la cara más baja por la que elijas', () => {
    const run = ready();
    const { uid } = run.bag[0];
    assert.deepEqual(game.stamp(run, uid, 4).faces, [2, 3, 4, 4, 5, 6]);
    assert.deepEqual(game.stamp(run, uid, 2).faces, [2, 2, 4, 4, 5, 6]);
    assert.equal(game.stamp(run, uid, 1), null);
  });
  test('cada horneado de la misma visita cuesta más', () => {
    const run = ready();
    const first = game.kilnPrice(run, 'stoke');
    game.stoke(run, run.bag[0].uid);
    assert.ok(game.kilnPrice(run, 'stoke') > first);
  });
});
