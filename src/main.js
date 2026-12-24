import './ui/style.css';
import * as THREE from 'three';
import * as game from './core/run.js';
import { BOSSES, COMBOS, ROUNDS_PER_STAGE, SPECIALS, STOKE, TILES, comboValue } from './core/catalog.js';
import { audioState, isMuted, setMuted, sound, unlock } from './audio.js';
import { loadModels } from './scene/assets.js';
import { paintFace } from './scene/glaze.js';
import { Kiln } from './scene/kiln.js';
import { Pointer } from './scene/pointer.js';
import { Shop } from './scene/shop.js';
import { Stage } from './scene/stage.js';
import { Table } from './scene/table.js';
import { buildPatio } from './scene/props.js';
import { clock, wait } from './scene/tween.js';
import { h, icon, num } from './ui/dom.js';
import { Hud, comboText } from './ui/hud.js';
import { Labels } from './ui/labels.js';

// The number changes when older saved games no longer fit the rules
const SAVE = 'biscuit.run.2';
const corner = (x, y, z) => new THREE.Vector3(x, y, z);
// The patio, with the kiln burning
const TITLE_VIEW = { corners: [corner(0.5, 0, -6.6), corner(5.9, 0, -6.6), corner(1.2, 4.4, -11), corner(5.2, 4.4, -11)], pitch: 0.24, top: 230, bottom: 150 };
const params = new URLSearchParams(location.search);

const stage = new Stage(document.getElementById('scene'));
const hud = new Hud(document.getElementById('ui'));
const labels = new Labels(stage);
const pointer = new Pointer(stage);
let run = null;
let table;
let shop;
let kiln;
let place = 'title';

const save = () => (run && run.phase !== 'lost' ? localStorage.setItem(SAVE, JSON.stringify(run)) : localStorage.removeItem(SAVE));
function load() {
  try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; }
}

// Nothing can be touched while the scene is telling something. A tap speeds it up
async function busy(work) {
  pointer.enabled = false;
  hud.lock(true);
  try { await work(); } finally {
    clock.speed = 1;
    pointer.enabled = true;
    hud.lock(false);
  }
}
const locked = () => !pointer.enabled;

// ---- Table ----

function refreshSum() {
  const result = game.preview(run);
  table.previewValues = result.values;
  table.revived = new Set(result.revived);
  hud.setSum(result.points, result.mult);
}

function afterMove(ok) {
  table.select(null);
  if (ok) {
    sound.place();
    hud.hint(null);
    save();
  }
  refreshSum();
  table.settle(run);
}

function showTable() {
  place = 'table';
  hud.play(run, { onEnd: endTurn, onCombos: () => hud.combos(run), onMenu: menu, onReroll: rerollHand });
  refreshSum();
}

async function rerollHand() {
  if (locked() || !game.reroll(run)) return;
  save();
  await busy(async () => {
    showTable();
    hud.lock(true);
    const placed = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
    await table.deal({ ...run, hand: run.hand.filter((d) => !placed.has(d.uid)) });
    await table.settle(run);
  });
}

async function startTable({ animate = true } = {}) {
  kiln.bag.visible = false;
  shop.clear(true);
  await table.enter(run);
  labels.tags([]);
  showTable();
  await busy(async () => {
    const travel = stage.show(table.view, animate ? 1 : 0);
    if (run.boss) {
      await travel;
      labels.float(BOSSES[run.boss].name, new THREE.Vector3(0, 0.4, table.layout.boardZ), 'total');
      await wait(0.7);
    }
    await wait(0.35);
    const placed = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
    table.settle({ ...run, hand: [] }, 0.3);
    await table.deal({ ...run, hand: run.hand.filter((d) => !placed.has(d.uid)) });
    await table.settle(run);
    await travel;
  });
  if (run.round === 1 && run.turn === 1) hud.hint('Arrastra los dados al tablero');
}

function pointOver(cells) {
  const points = cells.map((c) => table.cellPoint(c));
  return points.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(points.length).add(new THREE.Vector3(0, 0.7, 0));
}

async function tellResult(result) {
  let points = 0;
  let mult = 1;
  let step = 0;
  const middle = new THREE.Vector3(0, 0.8, table.layout.boardZ);
  hud.setSum(0, 1);
  for (const line of result.lines) {
    points += line.points;
    mult += line.mult;
    sound.combo(step++);
    const names = line.combos.filter((c) => c.id !== 'line' || line.combos.length === 1);
    for (const [i, c] of names.entries()) {
      labels.float(`${COMBOS[c.id].name} ${comboText(c.id, c.value)}`, pointOver(line.cells).add(new THREE.Vector3(0, 0, i * 0.55 - 0.2)), COMBOS[c.id].kind === 'mult' ? 'mult' : '');
    }
    hud.setSum(points, mult);
    await table.liftDice(line.cells, 0.5);
  }
  if (result.panel) {
    points += result.panelValue;
    sound.chime();
    labels.float(`Panel completo +${num(result.panelValue)}`, middle.clone());
    hud.setSum(points, mult);
    await table.liftDice(run.board.cells.map((_, i) => i), 0.55);
  }
  if (result.destroyed.length) {
    points += result.eruption;
    labels.float(`Volcán +${num(result.eruption)}`, middle.clone());
    hud.setSum(points, mult);
    await table.erupt(result.destroyed);
  }
  for (const effect of result.tileEvents) {
    const plaque = table.plaques.get(effect.uid);
    points += effect.points ?? 0;
    mult = (mult + (effect.mult ?? 0)) * (effect.times ?? 1);
    sound.combo(step++);
    const text = effect.times ? `×${num(effect.times)}` : effect.mult ? `+${num(effect.mult)}×` : `+${num(effect.points)}`;
    labels.float(text, plaque.position.clone().add(new THREE.Vector3(0, 0.5, 0.75)), effect.points ? '' : 'mult');
    hud.setSum(points, mult);
    await plaque.pulse();
  }
  if (result.total) {
    labels.float(num(result.total), middle.clone(), 'total');
    await wait(0.25);
  }
}

async function endTurn() {
  if (locked()) return;
  hud.hint(null);
  table.select(null);
  const result = game.endTurn(run);
  save();
  await busy(async () => {
    await tellResult(result);
    hud.setScore(run);
    table.fire(run);
    await wait(0.45);
    if (run.phase === 'play') {
      const next = run.hand;
      // Leftover dice go back to the bag before the new ones roll in
      await table.settle({ ...run, hand: [], specials: [] }, 0.15);
      showTable();
      hud.lock(true);
      await table.deal({ ...run, hand: next });
    }
  });
  if (run.phase === 'lost') return lost();
  if (run.phase === 'shop' || run.phase === 'won') return roundWon();
  if (run.turn === 2 && run.round === 1 && run.board.cells.some((c) => c?.used)) hud.hint('Toca un dado gris para romperlo');
  return undefined;
}

async function useChisel(cell) {
  if (run.boss === 'stuck' || !run.chiselLeft) {
    table.select(null);
    sound.no();
    return hud.hint(run.boss === 'stuck' ? 'Esta ronda no hay cincel' : 'Ya has usado el cincel');
  }
  if (table.armed !== cell) {
    table.arm(cell);
    return hud.hint('Toca otra vez para romperlo');
  }
  if (!game.chisel(run, cell)) return afterMove(false);
  save();
  hud.hint(null);
  await busy(() => table.strike(run, cell));
  refreshSum();
  return table.settle(run);
}

function lost() {
  sound.lose();
  hud.screen({
    title: 'Fin de la partida',
    lines: [`Ronda ${run.round}. ${num(run.score)} de ${num(run.target)}`, `Mejor turno: ${num(run.best)}`],
    actions: [{ label: 'Otra partida', run: newGame }],
  });
  save();
}

function roundWon() {
  sound.win();
  const { base, extra } = run.income;
  const gained = base + extra.reduce((n, e) => n + e.gold, 0);
  if (run.phase === 'won') {
    return hud.screen({
      title: 'Has completado Biscuit',
      lines: [`Mejor turno: ${num(run.best)}`],
      actions: [
        { label: 'Seguir jugando', run: () => { game.keepPlaying(run); save(); openShop(); } },
        { label: 'Otra partida', quiet: true, run: newGame },
      ],
    });
  }
  return hud.sheet({
    title: 'Ronda superada',
    text: `+${num(gained)} de oro`,
    note: extra.length ? `${extra.map((e) => `${TILES[run.tiles.find((t) => t.uid === e.uid).id].name} +${e.gold}`).join(', ')}` : null,
    actions: [{ label: 'Ir a la tienda', run: openShop }],
    onClose: openShop,
  });
}

// ---- Shop ----

const price = (n) => h('span.price', {}, num(n));

function shopHud() {
  hud.station(run, 'Tienda', [
    h('button.quiet', { onclick: refresh, disabled: run.gold < run.shop.refreshPrice }, 'Cambiar ', price(run.shop.refreshPrice)),
    h('button.main', { onclick: openKiln }, 'Siguiente'),
  ], menu, nextNotice());
  // Named tags hang below their card, so that a long name does not hide it
  labels.tags(shop.tags(run).map((t) => ({ point: t.point, text: [t.name && h('b', {}, t.name), price(t.price)], dim: t.poor, hang: Boolean(t.name) })));
}

function nextNotice() {
  const next = run.round + 1;
  const special = next % ROUNDS_PER_STAGE === 0;
  return h('p', {}, `Siguiente objetivo: ${num(game.nextTarget(run))}${special ? `. ${BOSSES[run.nextBoss].text}` : ''}`);
}

async function openShop() {
  place = 'shop';
  table.select(null);
  shop.stock(run);
  labels.tags([]);
  hud.clear();
  await busy(() => stage.show(shop.view, 1.1));
  table.clear(true);
  shopHud();
  if (run.round === 1) hud.hint('Toca algo para ver qué hace');
}

function refresh() {
  if (locked() || !game.refreshShop(run)) return sound.no();
  sound.clack(6);
  save();
  shop.stock(run);
  return shopHud();
}

function buy(offer) {
  const done = {
    tile: () => game.buyTile(run, offer.index),
    combo: () => game.buyCombo(run, offer.index),
    special: () => game.buySpecial(run),
    chisel: () => game.buyChisel(run),
  }[offer.kind]();
  if (!done) return sound.no();
  sound.coin();
  save();
  shop.take(offer.spot);
  shop.syncOwned(run);
  return shopHud();
}

const near = (point) => stage.toScreen(point);

function showOffer(offer, point) {
  const info = {
    tile: () => ({ title: TILES[offer.id].name, text: TILES[offer.id].text, full: run.tiles.length >= 5 }),
    combo: () => {
      const level = run.levels[offer.id];
      return { title: COMBOS[offer.id].name, text: `${comboText(offer.id, comboValue(offer.id, level))} pasa a ${comboText(offer.id, comboValue(offer.id, level + 1))}` };
    },
    special: () => ({ title: SPECIALS[offer.id].name, text: SPECIALS[offer.id].text, note: 'Un uso por ronda', full: run.specials.length >= 3 }),
    chisel: () => ({ title: 'Cincel', text: 'Un uso más por ronda' }),
  }[offer.kind]();
  hud.tip(near(point), {
    title: info.title, text: info.text,
    note: info.full ? 'No te queda sitio. Vende algo antes.' : info.note,
    action: { label: !info.full && run.gold < offer.price ? missingGold(offer.price) : h('span', {}, 'Comprar ', price(offer.price)), disabled: info.full || run.gold < offer.price, run: () => buy(offer) },
  });
}

function sale(amount, sell) {
  if (place !== 'shop') return null;
  return { label: h('span', {}, 'Vender ', price(amount)), run: () => { sell(); sound.coin(); save(); shop.syncOwned(run); shopHud(); } };
}

function showTile(uid, point) {
  const tile = run.tiles.find((t) => t.uid === uid);
  const def = TILES[tile.id];
  hud.tip(near(point), {
    title: def.name, text: def.text,
    note: def.grows && `Ahora: +${num(tile.n)}${def.grows === 'mult' ? '×' : ''}`,
    action: sale(game.tileResale(tile), () => game.sellTile(run, uid)),
  });
}

function showSpecial(uid, point) {
  const def = SPECIALS[run.specials.find((s) => s.uid === uid).id];
  hud.tip(near(point), { title: def.name, text: def.text, note: 'Un uso por ronda', action: sale(Math.floor(def.price / 2), () => game.sellSpecial(run, uid)) });
}

function moveTile(uid, to) {
  game.moveTile(run, uid, to);
  save();
  if (place === 'shop') shop.syncOwned(run);
  else { table.syncPlaques(run); refreshSum(); }
}

async function startNext() {
  if (locked()) return;
  game.nextRound(run);
  hud.shown.score = 0;
  save();
  await startTable();
  if (run.grew) labels.float('El tablero crece', new THREE.Vector3(0, 0.6, table.layout.boardZ), 'total');
}

// ---- Kiln ----

function faceCanvas(value, colors, size, marked = false) {
  const canvas = h(`canvas${marked ? '.marked' : ''}`, { width: 72, height: 72, style: `width:${size}px;height:${size}px` });
  paintFace(canvas.getContext('2d'), 0, 0, 72, value, colors);
  return canvas;
}

const RECIPES = {
  stoke: { name: 'Subir', text: `Todas las caras suben +${STOKE}, hasta 6`, act: (r) => game.stoke(r, kiln.inside) },
  stamp: { name: 'Repetir', text: 'La cara más baja copia a la que elijas', act: (r) => game.stamp(r, kiln.inside, copied) },
};

const missingGold = (cost) => `Te ${cost - run.gold === 1 ? 'falta' : 'faltan'} ${num(cost - run.gold)} de oro`;

let recipe = 'stoke';
let copied = 6;
function kilnHud() {
  const die = run.bag.find((d) => d.uid === kiln.inside);
  const faces = die && [...die.faces].sort((a, b) => a - b);
  const stamping = recipe === 'stamp';
  if (die && !faces.includes(copied)) copied = faces[5];

  // Recipes are tried on a copy, so what you see is exactly what you get
  const trial = structuredClone(run);
  trial.gold = 9999;
  const result = die && RECIPES[recipe].act(trial);
  const cost = game.kilnPrice(run, recipe);

  let change;
  if (!die) change = h('p.ask', {}, 'Toca un dado');
  else if (!result) change = h('p.ask', {}, 'Este dado ya no puede cambiar más');
  else {
    const before = stamping
      ? faces.map((f) => h('button', { 'aria-label': `Copiar el ${f}`, onclick: () => { copied = f; kilnHud(); } }, faceCanvas(f, die.colors, 36, f === copied)))
      : faces.map((f) => faceCanvas(f, die.colors, 36));
    change = h('div.change', {},
      h('span', {}, stamping ? 'Elige' : 'Antes'), h('div.faces', {}, before),
      h('span', {}, 'Después'), h('div.faces', {}, result.faces.map((f) => faceCanvas(f, die.colors, 36))));
  }

  const panel = h('div.kiln', {},
    h('div.tabs', {}, Object.keys(RECIPES).map((id) => h(`button${id === recipe ? '.on' : ''}`, {
      'aria-pressed': String(id === recipe), onclick: () => { recipe = id; kilnHud(); },
    }, RECIPES[id].name, ' ', price(game.kilnPrice(run, id))))),
    h('p', {}, RECIPES[recipe].text),
    h('div.stagebox', {}, change));
  const poor = run.gold < cost;
  hud.station(run, 'Horno', [
    h('button.round-button', { onclick: openShop, 'aria-label': 'Volver a la tienda' }, icon('left')),
    h('button.quiet', { disabled: !result || poor, onclick: bake }, ...(poor ? [missingGold(cost)] : ['Hornear ', price(cost)])),
    h('button.main', { onclick: startNext }, 'Siguiente'),
  ], menu, panel);
}

async function openKiln() {
  if (locked()) return;
  place = 'kiln';
  labels.tags([]);
  kiln.enter(run);
  hud.clear();
  await busy(() => stage.show(kiln.view, 1));
  kilnHud();
}

async function bake() {
  if (locked()) return;
  hud.clear();
  await busy(async () => {
    await kiln.bake(run, () => {
      const die = RECIPES[recipe].act(run);
      save();
      return die;
    });
  });
  kilnHud();
}

// ---- Menu ----

function menu() {
  if (locked()) return;
  const rows = [
    { label: isMuted() ? 'Activar sonido' : 'Quitar sonido', quiet: true, run: () => { setMuted(!isMuted()); } },
    { label: 'Empezar de nuevo', quiet: true, run: () => hud.sheet({ title: '¿Empezar de nuevo?', text: 'Perderás esta partida.', actions: [{ label: 'Empezar', run: newGame }] }) },
  ];
  hud.sheet({ title: 'Pausa', actions: rows.map((r) => ({ ...r, stay: r.label.startsWith('Empezar') })) });
}

function newGame() {
  hud.close();
  run = game.createRun(Number(params.get('seed')) || (Date.now() & 0x7fffffff));
  Object.assign(hud.shown, { score: 0, gold: run.gold });
  save();
  startTable();
}

function resume() {
  Object.assign(hud.shown, { score: run.score, gold: run.gold });
  if (run.phase === 'shop') return openShop();
  if (run.phase === 'won') return roundWon();
  return startTable();
}

async function boot() {
  const ui = document.getElementById('ui');
  const progress = h('div.hint', {}, 'Cargando');
  ui.append(progress);
  // The figures of the special dice are painted with this font
  await Promise.all([loadModels(), document.fonts.load('600 100px "Source Serif 4"', '123456')]);
  progress.remove();

  buildPatio(stage.scene);
  table = new Table(stage);
  shop = new Shop(stage);
  kiln = new Kiln(stage);
  table.sound = kiln.sound = sound;
  table.actions = {
    run: () => run,
    place: (uid, cell) => afterMove(game.place(run, uid, cell)),
    pickUp: (uid) => afterMove(game.pickUp(run, uid)),
    mirror: (cell) => { const ok = game.turnMirror(run, cell); if (ok) afterMove(true); return ok; },
    chisel: useChisel, explainChisel: () => hud.hint('Toca un dado gris para romperlo'), showTile, showSpecial, moveTile,
  };
  shop.actions = { run: () => run, showOffer, showTile, showSpecial, moveTile, comboGain: (id) => comboText(id, COMBOS[id].step), chiselPrice: (r) => (r.chisel >= game.CHISEL_MAX ? null : game.chiselPrice(r)) };
  kiln.actions = { run: () => run, changed: kilnHud };
  pointer.targets = () => ({ table, shop, kiln }[place]?.targets() ?? []);
  pointer.onDown = () => hud.closeTip();
  pointer.onIdleTap = () => { if (locked()) clock.speed = 3.5; else if (place === 'table') { table.select(null); hud.hint(null); } };
  // Phones only allow sound from the end of a touch, and may cut it when the app goes to the background
  for (const type of ['pointerup', 'click']) addEventListener(type, unlock);

  run = load();
  const saved = run && run.phase !== 'lost';
  // A game saved before a change of balance keeps up with it
  if (run?.phase === 'play') game.setTarget(run);
  if (!run) run = game.createRun(5);
  await table.enter(run);
  await table.settle(run, 0);
  kiln.bag.visible = false;
  table.clear(true);
  stage.show(TITLE_VIEW, 0);
  if (params.has('debug')) window.biscuit = { get run() { return run; }, set run(r) { run = r; }, game, stage, table, shop, kiln, pointer, clock, hud, resume, audioState, get place() { return place; } };
  hud.screen({
    title: 'Biscuit', big: true,
    actions: [
      saved && { label: 'Continuar', run: resume },
      { label: saved ? 'Partida nueva' : 'Jugar', quiet: Boolean(saved), run: newGame },
    ].filter(Boolean),
  });
}

boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => {});
