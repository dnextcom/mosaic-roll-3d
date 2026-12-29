import './ui/style.css';
import * as THREE from 'three';
import * as game from './core/run.js';
import { BAGS, BOSSES, CELLS, COLOR_NAMES, COMBOS, LEVELS as STEPS, RECIPES, ROUNDS_PER_STAGE, SPECIALS, TILES, bossText, comboGain, comboText, comboValue, levelChanges, levelRules, percent } from './core/catalog.js';
import { replacedAll } from './core/kiln.js';
import { allows, createLesson, dealLesson, endLesson, lessonStep } from './core/lesson.js';
import { bagBefore, hasEarnedBag, isBagOpen, isPaidOnly, openLevel, readProgress, recordWin } from './core/progress.js';
import { buyFullGame, fullPrice, initBilling, isFullOwned, isNativeBilling, isPurchasePending, onBillingChange, restoreFullGame } from './billing.js';
import { updates } from './update.js';
import { LANGUAGES, detect, language, missing, msg, speak, t } from './i18n.js';
import { audioState, setSoundVolume, sound, soundVolume, unlock } from './audio.js';
import { musicState, musicVolume, setMood, setMusicVolume, syncMusic, windDown } from './music.js';
import { allModels, loadRest, loadTitle } from './scene/assets.js';
import { Feast } from './scene/feast.js';
import { Kiln } from './scene/kiln.js';
import { Menu } from './scene/menu.js';
import { still } from './scene/painter.js';
import { Pointer } from './scene/pointer.js';
import { clampLevel } from './scene/quality.js';
import { Shop } from './scene/shop.js';
import { Stage } from './scene/stage.js';
import { Table } from './scene/table.js';
import { Die } from './scene/dice.js';
import { Plaque, buildFloor, buildHourglass, buildPatio, haloOf, shard } from './scene/props.js';
import { vineShade } from './scene/terrace.js';
import { clock, wait } from './scene/tween.js';
import { isSeen, loadLanguage, loadProgress, loadQuality, loadRun, markSeen, saveLanguage, saveProgress, saveQuality, saveRun } from './storage.js';
import { openCatalogue } from './ui/catalogue.js';
import { Coach } from './ui/coach.js';
import { h, icon, num } from './ui/dom.js';
import { Hud } from './ui/hud.js';
import { colorsFor, kilnPanel } from './ui/kilnPanel.js';
import { Labels } from './ui/labels.js';
import { dieTip } from './ui/dieTip.js';
import { effectPicture, rarity } from './ui/pictures.js';
import { bossUrl } from './scene/assets.js';
import { portrait } from './scene/portrait.js';

const at = (x, y, z) => new THREE.Vector3(x, y, z);
// The patio, with the kiln burning
const TITLE_VIEW = { whole: true, corners: [at(0.5, 0, -6.6), at(5.9, 0, -6.6), at(1.2, 4.4, -11), at(5.2, 4.4, -11)], pitch: 0.24, top: 230, bottom: 150 };
const params = new URLSearchParams(location.search);

const stage = new Stage(document.getElementById('scene'), params.has('quality') ? clampLevel(params.get('quality')) : loadQuality());
const hud = new Hud(document.getElementById('ui'));
const coach = new Coach(document.getElementById('ui'));
const labels = new Labels(stage);
const pointer = new Pointer(stage);
// With ?todo every bag and level is open, to try them. Nothing won that way is kept
const trying = params.has('todo');
const fullGame = () => trying || isFullOwned();
let progress = trying ? readProgress(JSON.stringify({ won: Object.fromEntries(Object.keys(BAGS).map((id) => [id, STEPS.length - 1])) })) : loadProgress();
let run = null;
let table;
let shop;
let kiln;
let bags;
let feast;
let place = 'title';
// The run that waits while its player repeats the tutorial
let waiting = null;

const save = () => { if (!waiting) saveRun(run); };

// The dice, the bags and the board may still be on their way when the title is already there
let models = null;
let rest = null;
let complete = false;
async function everything() {
  if (complete) return;
  hud.hint('Cargando');
  await rest;
  hud.hint(null);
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

// ---- Title, bags and levels ----

function leave(next) {
  place = next;
  labels.tags([]);
  hud.clear();
  hud.close();
  if (next !== 'table') { table.select(null); table.clear(true); }
  if (next !== 'shop') shop.clear(true);
  if (next !== 'kiln') kiln.bag.visible = false;
  if (next !== 'bags') bags.hide();
  if (next !== 'feast') feast.hide();
  coach.hide();
  setMood({ title: 'title', bags: 'title', table: run?.boss ? 'boss' : 'play', feast: 'title' }[next] ?? 'shop');
}

const isNew = () => !explained('lesson') && !Object.keys(progress.won).length;

async function title(seconds = 1) {
  if (waiting) { run = waiting; waiting = null; }
  leave('title');
  const saved = run && run.phase !== 'lost';
  hud.screen({
    title: 'Bescuit', big: true,
    actions: [
      saved && { label: msg`Continuar, ronda ${run.round}`, run: resume },
      { label: saved ? 'Partida nueva' : 'Jugar', quiet: Boolean(saved), run: saved || !isNew() ? openBags : learn },
      [{ label: 'Tutorial', quiet: true, run: learn }, { label: 'Catálogo', quiet: true, stay: true, run: catalogue }, { label: 'Ajustes', quiet: true, stay: true, run: titleSettings }],
    ].filter(Boolean),
  });
  showUpdate();
  await stage.show(TITLE_VIEW, seconds);
}

// Only in the title, so that it never gets in the way of a run
function showUpdate() {
  document.querySelector('.update')?.remove();
  const text = { available: 'Hay una versión nueva. Actualizar', loading: 'Descargando la versión nueva', ready: 'Versión nueva lista. Reiniciar' }[updates.step];
  if (!text || place !== 'title') return;
  document.querySelector('.screen.big .stack')?.prepend(h('button.update', { disabled: updates.step === 'loading', onclick: () => updates.go() }, text));
}

async function catalogue() {
  if (!complete) hud.hint('Cargando');
  await models;
  hud.hint(null);
  openCatalogue(document.getElementById('ui'));
}

async function openBags() {
  await everything();
  leave('bags');
  bags.showBags(progress, fullGame());
  const buttons = [
    isNativeBilling() && !fullGame() && h('button.main', { onclick: () => openUnlock(openBags) }, fullPrice() ? msg`Versión completa (${fullPrice()})` : 'Versión completa'),
    h('button.quiet', { onclick: () => title() }, 'Volver'),
  ].filter(Boolean);
  hud.station(null, 'Elige tu bolsa', buttons, null);
  await busy(() => stage.show(bags.view, 1));
  labels.tags(bags.tags().map(({ point, name, text, level, open }) => ({
    point, hang: true, kind: open ? 'bag' : 'bag.shut',
    text: [h('b', {}, name), h('small', {}, text), level && h('small.won', {}, msg`Nivel ${level} superado`)],
  })));
}

let chosen = { bag: 'classic', level: 0 };

function unlockArt() {
  const glass = portrait({ die: { special: 'glass', face: 3, colors: [] } });
  const kilnDie = portrait({ die: { special: 'kiln', face: 3, colors: [] } });
  const bag = portrait({ model: 'bag_relics' });
  const medals = [3, 4, 5].map((i) => portrait({ model: `level_${i}` })).filter(Boolean);
  if (glass) glass.className = 'unlock-die left';
  if (kilnDie) kilnDie.className = 'unlock-die right';
  if (bag) bag.className = 'unlock-bag';
  if (!bag && !glass && !medals.length) return null;
  return h('div.unlock-art', { 'aria-hidden': 'true' },
    h('div.unlock-hero', {}, glass, bag, kilnDie),
    medals.length > 0 && h('div.unlock-medals', {}, medals),
  );
}

async function openUnlock(after = () => title(0), extraNote = null) {
  await everything();
  const pending = isPurchasePending();
  const price = fullPrice();
  hud.sheet({
    title: 'Versión completa',
    art: unlockArt(),
    text: 'Desbloquea los niveles 4, 5 y 6 de la Bolsa del alfarero, los niveles 2 a 6 de las demás bolsas y la bolsa Tres reliquias.',
    note: pending ? 'Hay una compra pendiente de confirmación en Google Play.' : extraNote,
    column: true,
    actions: [
      {
        label: price ? msg`Desbloquear por ${price}` : 'Desbloquear',
        stay: true,
        disabled: pending,
        run: async () => {
          const res = await buyFullGame();
          if (res.ok) {
            sound.win();
            hud.close();
            hud.hint('Versión completa desbloqueada');
            after?.();
          } else if (res.pending) {
            hud.hint('Compra pendiente de confirmación');
            openUnlock(after, extraNote);
          } else if (res.unavailable) {
            hud.hint('Google Play no está disponible ahora');
          }
        },
      },
      {
        label: 'Restaurar compra',
        quiet: true,
        stay: true,
        run: async () => {
          const res = await restoreFullGame();
          if (res.ok) {
            sound.win();
            hud.close();
            hud.hint('Compra restaurada');
            after?.();
          } else {
            hud.hint(res.verified ? 'No hay ninguna compra previa en esta cuenta' : 'Comprueba la conexión con Google Play');
          }
        },
      },
      { label: 'Más tarde', quiet: true, run: () => {} },
    ],
  });
}

async function pickBag(bag) {
  if (locked()) return;
  if (!isBagOpen(progress, bag, fullGame())) {
    if (!fullGame() && isPaidOnly(bag, 0)) {
      sound.lift();
      openUnlock(openBags, hasEarnedBag(progress, bag) ? null : 'Para abrir esta bolsa también hace falta ganar con la Bolsa par.');
      return;
    }
    sound.no();
    hud.hint(msg`Gana con: ${t(BAGS[bagBefore(bag)].name)}`);
    return;
  }
  sound.place();
  chosen = { bag, level: openLevel(progress, bag, fullGame()) };
  labels.tags([]);
  bags.showLevels(bag, chosen.level, fullGame());
  levelHud();
  await busy(() => stage.show(bags.view, 0.8));
}

function pickLevel(level, open) {
  if (!open) {
    if (!fullGame() && isPaidOnly(chosen.bag, level)) {
      sound.lift();
      const needPrior = (progress.won[chosen.bag] ?? -1) + 1 < level;
      openUnlock(
        () => { bags.showLevels(chosen.bag, chosen.level, fullGame()); levelHud(); },
        needPrior ? msg`Además hace falta ganar el nivel ${level}.` : null,
      );
      return;
    }
    sound.no();
    return hud.hint(msg`Gana el nivel ${level} para abrirlo`);
  }
  hud.hint(null);
  sound.lift();
  chosen.level = level;
  bags.pick(level);
  return levelHud();
}

function levelHud() {
  const { bag, level } = chosen;
  hud.station(null, BAGS[bag].name, [
    h('button.round-button', { onclick: openBags, 'aria-label': 'Volver a las bolsas' }, icon('left')),
    h('button.main', { onclick: askStart }, 'Empezar'),
  ], null, h('div.levels', {}, h('h2', {}, msg`Nivel ${level + 1}. ${t(STEPS[level].name)}`), h('ul', {}, levelChanges(bag, level).map((text) => h('li', {}, text)))));
}

function askStart() {
  if (locked()) return;
  if (!run || run.phase === 'lost') { newGame(); return; }
  hud.sheet({ title: '¿Empezar otra partida?', text: msg`Perderás la que tienes en la ronda ${run.round}.`, actions: [{ label: 'Empezar', run: newGame }] });
}

function newGame() {
  run = game.createRun(Number(params.get('seed')) || (Date.now() & 0x7fffffff), { bag: chosen.bag, difficulty: chosen.level });
  Object.assign(hud.shown, { turns: undefined, turn: undefined, score: 0, gold: run.gold });
  save();
  startTable();
}

async function resume() {
  await everything();
  chosen = { bag: run.bagId, level: run.difficulty };
  Object.assign(hud.shown, { turns: undefined, turn: undefined, score: run.score, gold: run.gold });
  // Saved in a dead end, before the game could tell them
  if (run.phase === 'play' && game.isBlocked(run)) Object.assign(run, { phase: 'lost', blocked: true });
  if (run.phase === 'lost') { await startTable(); return lost(); }
  if (run.phase === 'shop') return openShop();
  if (run.phase === 'won') return roundWon();
  return startTable();
}

// ---- Tutorial ----

// Things that are explained only once, the first time they are seen
const explained = (what) => params.has('notips') || isSeen(what);
async function explain(what, marks) {
  if (explained(what)) return;
  await coach.marks(marks());
  markSeen(what);
}

async function learn() {
  await everything();
  waiting = run && run.phase !== 'lost' ? run : null;
  run = createLesson(Date.now() & 0x7fffffff);
  Object.assign(hud.shown, { turns: undefined, turn: undefined, score: 0, gold: 0 });
  save();
  startTable();
}

// Shows the step of the tutorial that comes now, if there is one
function guide() {
  const step = run && place === 'table' ? lessonStep(run) : null;
  const die = step && (step.uid ?? run.board.cells[step.cell]?.uid);
  table.guide = step?.cell === undefined ? null : { uid: die, cell: step.cell };
  table.markCells();
  if (!step) { coach.hide(); return; }
  hud.lock(!allows(run, 'score'));
  hud.lookAtGoal(step.id === 'goal');
  const screen = (point) => stage.toScreen(point);
  const cell = step.cell === undefined ? null : screen(table.cellPoint(step.cell));
  const hand = step.uid === undefined ? null : screen(table.handPoint(run.hand.findIndex((d) => d.uid === step.uid), run.hand.length));
  coach.show({
    text: step.text, from: hand ?? cell ?? hud.buttonPoint(), to: hand ? cell : undefined, taps: step.id === 'chisel' ? 2 : 1,
    onSkip: () => {
      if (locked()) return;
      markSeen('lesson');
      if (waiting) { title(); return; }
      endLesson(run);
      save();
      hud.lock(false);
      guide();
    },
  });
}

// ---- Table ----

function refreshSum() {
  const result = game.preview(run);
  table.counted = result.view;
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
  guide();
}

function showTable() {
  hud.play(run, { onEnd: endTurn, onCombos: () => hud.combos(run), onMenu: menu });
  refreshSum();
}

// before: board and hand of the round before, if they were smaller
async function startTable(before = null) {
  leave('table');
  table.counted = null;
  await table.enter(run, before);
  showTable();
  await busy(async () => {
    const travel = stage.show(table.view, 1);
    if (run.boss) {
      await travel;
      if (run.turn === 1 && !run.score && !run.board.cells.some(Boolean)) {
        sound.boss();
        await hud.boss(run);
      }
    }
    if (before) {
      await travel;
      labels.float('El tablero crece', at(0, 0.6, table.layout.boardZ), 'total');
      await table.grow();
      if (run.handSize > before.hand) labels.float(msg`+${run.handSize - before.hand} dado por turno`, at(0, 0.5, table.layout.handZ), '');
    }
    await wait(0.35);
    const placed = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
    table.settle({ ...run, hand: [] }, 0.3);
    await table.deal({ ...run, hand: run.hand.filter((d) => !placed.has(d.uid)) });
    await table.settle(run);
    await travel;
  });
  if (run.lesson) guide();
  else if (run.round === 1 && run.turn === 1) hud.hint('Arrastra los dados al tablero');
  else if (!explained('hold') && (run.specials.length || run.hand.some((d) => Object.keys(d.baked).length))) hud.hint('Mantén el dedo en un dado para ver qué hace');
}

function pointOver(cells) {
  const points = cells.map((c) => table.cellPoint(c));
  return points.reduce((a, b) => a.add(b), at(0, 0, 0)).divideScalar(points.length).add(at(0, 0.7, 0));
}

const gain = ({ points, mult, times, gold }) => [points && `+${num(points)}`, mult && `+${percent(mult)}`, times && msg`+${percent(times - 1)} al total`, gold && msg`+${num(gold)} de oro`].filter(Boolean).join('  ');

// Combos of the same line are told together
function moments(steps) {
  const list = [];
  for (const step of steps) {
    const last = list[list.length - 1]?.[0];
    if (step.type === 'combo' && last?.type === 'combo' && last.line === step.line) list[list.length - 1].push(step);
    else list.push([step]);
  }
  return list;
}

async function tellResult(result) {
  let points = 0;
  let mult = 1;
  let note = 0;
  const middle = at(0, 0.8, table.layout.boardZ);
  // Long turns pick up speed as they go
  const pace = (seconds) => seconds * Math.max(0.5, 1 - note * 0.035);
  const count = (step) => {
    points += step.points ?? 0;
    mult = (mult + (step.mult ?? 0)) * (step.times ?? 1);
    hud.setSum(points, mult);
  };
  hud.setSum(0, 1);
  for (const group of moments(result.steps)) {
    const [step] = group;
    if (step.type === 'dice') {
      for (const { cell, points: own } of step.dice) {
        points += own;
        hud.setSum(points, mult);
        sound.lift();
        labels.float(`+${num(own)}`, pointOver([cell]), 'small');
        table.liftDice([cell], 0.3, 0.2);
        await wait(0.1);
      }
      await wait(0.2);
      continue;
    }
    group.forEach(count);
    if (step.type === 'tile') {
      const plaque = table.plaques.get(step.uid);
      sound.combo(note++);
      labels.float(gain(step), plaque.position.clone().add(at(0, 0.5, 0.75)), step.points ? '' : 'mult');
      await plaque.pulse(pace(0.34));
      continue;
    }
    const cells = group.flatMap((s) => s.cells);
    if (step.line === 'panel') sound.chime(); else sound.combo(note++);
    const named = group.filter((s) => s.id !== 'line' || group.length === 1);
    named.forEach((s, i) => {
      const name = step.type === 'special' ? t(SPECIALS[s.id].name) : s.echo ? msg`${t(COMBOS[s.id].name)}, eco` : t(COMBOS[s.id].name);
      labels.float(`${name} ${gain(s)}`, pointOver(s.cells).add(at(0, 0, i * 0.5 - 0.2)), s.mult && !s.points ? 'mult' : '');
    });
    await table.liftDice(cells, pace(0.5));
  }
  if (result.gold) {
    sound.coin();
    labels.float(msg`+${num(result.gold)} de oro`, middle.clone().add(at(0, 0, 0.8)), 'mult');
    hud.setGold(run);
  }
  if (result.total) {
    labels.float(num(result.total), middle.clone(), 'total');
    await wait(0.25);
  }
}

// Some plays fill the board for good. Nobody should find out afterwards
function askEnd() {
  const short = run.target - run.score - game.preview(run).total;
  hud.sheet({
    title: '¿Puntuar ya?', text: 'Con esta jugada el tablero se queda lleno y no podrás romper ningún dado: se acaba la partida.', note: msg`Te faltarían ${num(short)} puntos`,
    actions: [{ label: 'Puntuar', quiet: true, run: () => endTurn(true) }, { label: 'Pensarlo', run: () => {} }],
  });
}

async function endTurn(sure = false) {
  if (locked() || !allows(run, 'score')) return undefined;
  if (sure !== true && game.endsHere(run)) return askEnd();
  hud.hint(null);
  coach.hide();
  table.select(null);
  const result = game.endTurn(run);
  dealLesson(run);
  // Winning a run opens bags and levels at once, even if the game is closed on this screen
  if (run.phase === 'won') {
    run.opened = recordWin(progress, run.bagId, run.difficulty, fullGame());
    if (!trying) saveProgress(progress);
  }
  save();
  await busy(async () => {
    await tellResult(result);
    hud.setScore(run);
    await table.crush(result.broken);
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
  if (run.lesson) return guide();
  if (run.board.cells.every((c, i) => c || run.board.broken.includes(i))) hud.hint('Tablero lleno: toca un dado gris para romperlo');
  else if (run.turn === 2 && run.round === 1 && run.board.cells.some((c) => c?.used)) hud.hint('Toca un dado gris para romperlo');
  return undefined;
}

async function useChisel(cell) {
  if (!allows(run, 'chisel', cell)) return afterMove(false);
  if (run.boss === 'stuck' || !run.chiselLeft) {
    table.select(null);
    sound.no();
    return hud.hint(run.boss === 'stuck' ? 'Esta ronda no hay cincel' : 'Ya has usado el cincel');
  }
  if (table.armed !== cell) {
    table.arm(cell);
    return run.lesson ? undefined : hud.hint('Toca otra vez para romperlo');
  }
  if (!game.chisel(run, cell)) return afterMove(false);
  save();
  hud.hint(null);
  await busy(() => table.strike(run, cell));
  hud.setGold(run);
  refreshSum();
  guide();
  return table.settle(run);
}

function lost() {
  sound.lose();
  windDown();
  chosen = { bag: run.bagId, level: run.difficulty };
  hud.ending({
    title: 'Fin de la partida', text: `${run.blocked ? `${t('El tablero se ha llenado y no podías romper ningún dado.')} ` : ''}${msg`Te has quedado a ${num(run.target - run.score)} puntos de superar la ronda`}`,
    figures: summary(),
    actions: [{ label: 'Otra partida', run: newGame }, { label: 'Cambiar de bolsa', quiet: true, run: openBags }],
  });
  save();
}

const summary = () => [[num(run.round), 'última ronda'], [num(run.best), 'mejor jugada'], [num(run.bag.reduce((n, d) => n + Object.keys(d.baked).length, 0)), 'mejoras del horno']];

async function runWon() {
  leave('feast');
  feast.enter(run);
  await busy(async () => {
    await stage.show(feast.view, 1.1);
    const { bag, level } = run.opened ?? {};
    hud.ending({
      won: true, title: '¡Has ganado!', text: msg`${t(BAGS[run.bagId].name)}, nivel ${run.difficulty + 1}`,
      figures: summary(),
      news: [
        bag && { picture: portrait({ model: `bag_${bag}` }), what: 'Bolsa nueva', name: BAGS[bag].name },
        level && { picture: portrait({ model: `level_${level}` }), what: 'Nivel nuevo', name: `${level + 1}. ${t(STEPS[level].name)}` },
      ].filter(Boolean).map(({ what, ...rest }) => ({ ...rest, text: what })),
      actions: [
        { label: 'Seguir jugando', run: () => { game.keepPlaying(run); save(); openShop(); } },
        { label: 'Otra partida', quiet: true, run: openBags },
        isNativeBilling() && !fullGame() && { label: 'Versión completa', quiet: true, run: () => openUnlock(openBags) },
      ].filter(Boolean),
    });
    await feast.play(sound);
  });
}

function roundWon() {
  if (run.phase === 'won') return runWon();
  sound.win();
  const { base, turns, boss, total } = run.income;
  if (run.lesson) {
    markSeen('lesson');
    endLesson(run);
    save();
    return hud.sheet({
      title: 'Ronda superada',
      text: `${msg`Eso es todo: llegar al objetivo en ${run.maxTurns} turnos.`} ${waiting ? t('Tu partida te espera.') : msg`Has ganado ${num(total)} de oro.`}`,
      actions: [waiting ? { label: 'Volver', run: () => title() } : { label: 'Ir a la tienda', run: openShop }],
      onClose: waiting ? () => title() : openShop,
    });
  }
  return hud.sheet({
    title: 'Ronda superada',
    text: msg`+${num(total)} de oro`,
    note: turns || boss ? [msg`Ronda: ${base}`, turns && msg`turnos sin usar: ${turns}`, boss && msg`jefe: ${boss}`].filter(Boolean).join(', ') : null,
    actions: [{ label: 'Ir a la tienda', run: openShop }],
    onClose: openShop,
  });
}

// ---- Shop ----

const price = (n) => h('span.price', {}, num(n));
const missingGold = (cost) => msg`Te falta oro: ${num(cost - run.gold)}`;

function shopHud() {
  hud.station(run, 'Tienda', [
    h('button.quiet', { onclick: refresh, disabled: run.gold < run.shop.refreshPrice }, 'Cambiar ', price(run.shop.refreshPrice)),
    h('button.main', { onclick: openKiln }, 'Siguiente'),
  ], menu, nextNotice());
  // Named tags hang below their card, so that a long name does not hide it
  labels.tags(shop.tags(run).map((t) => ({ point: t.point, text: [t.name && h('b', {}, t.name), t.rarity && rarity(t.rarity), price(t.price)], kind: t.poor ? 'dim' : '', hang: Boolean(t.name) })));
}

function nextNotice() {
  const next = run.round + 1;
  const special = next % ROUNDS_PER_STAGE === 0;
  if (!special) return h('p', {}, msg`Siguiente objetivo: ${num(game.nextTarget(run))}`);
  return h('div.warning', {}, h('img', { src: bossUrl(run.nextBoss), alt: '' }), h('p', {}, h('b', {}, msg`Siguiente jefe: ${t(BOSSES[run.nextBoss].name)}`), `${bossText(run.nextBoss, run.nextColor)}. ${msg`Objetivo: ${num(game.nextTarget(run))}`}`));
}

async function openShop() {
  // The table stays in sight while the camera leaves it
  const fromTable = place === 'table';
  leave('shop');
  if (fromTable) { table.clear(false); table.terrace.makeRoom(); }
  shop.stock(run);
  await busy(async () => {
    await stage.show(shop.view, 1.1);
    table.clear(true);
    shopHud();
    await shop.reveal();
  });
  await explain('shop', () => shop.places().map(({ point, text }) => ({ ...stage.toScreen(point), text })));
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
    chisel: () => game.buyTool(run),
    turn: () => game.buyTool(run),
  }[offer.kind]();
  if (!done) return sound.no();
  sound.coin();
  save();
  shop.take(offer.spot);
  shop.syncOwned(run);
  shop.reveal();
  return shopHud();
}

const near = (point) => stage.toScreen(point);

function showOffer(offer, point) {
  const room = levelRules(run.difficulty);
  const info = {
    tile: () => ({ title: TILES[offer.id].name, label: rarity(TILES[offer.id].rarity), text: TILES[offer.id].text, full: run.tiles.length >= room.tiles }),
    combo: () => {
      const level = run.levels[offer.id];
      return { title: COMBOS[offer.id].name, text: COMBOS[offer.id].text, note: msg`Ahora da ${comboGain(offer.id, comboValue(offer.id, level))}. Con la mejora, ${comboGain(offer.id, comboValue(offer.id, level + 1))}` };
    },
    special: () => ({ title: SPECIALS[offer.id].name, text: SPECIALS[offer.id].text, body: effectPicture(offer.id), note: 'Se usa una vez por ronda', full: run.specials.length >= room.specials }),
    chisel: () => ({ title: 'Cincel', text: 'Un golpe más en cada ronda. Rompe un dado gris y deja libre su hueco' }),
    turn: () => ({ title: 'Reloj de arena', text: 'Un turno más en cada ronda, para toda la partida' }),
  }[offer.kind]();
  hud.tip(near(point), {
    title: info.title, label: info.label, text: info.text, body: info.body,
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
  const { name, text } = TILES[tile.id];
  hud.tip(near(point), { title: name, label: rarity(TILES[tile.id].rarity), text, note: run.asleep?.includes(uid) ? 'En este turno no funciona' : null, action: sale(game.tileResale(tile), () => game.sellTile(run, uid)) });
}

function showSpecial(uid, point) {
  const special = run.specials.find((s) => s.uid === uid);
  const { id } = special;
  hud.tip(near(point), { title: SPECIALS[id].name, text: SPECIALS[id].text, body: effectPicture(id), note: 'Se usa una vez por ronda', action: sale(game.specialResale(special), () => game.sellSpecial(run, uid)) });
}

// What any die is and does. Touching one is for playing, so this waits for the finger to stay on it
function showDie(die, point) {
  if (run.lesson) return;
  markSeen('hold');
  table.select(null);
  hud.hint(null);
  hud.tip(near(point), dieTip(die, game.isGrey(die)));
}

function showCell({ id, color }, point) {
  hud.tip(near(point), { title: CELLS[id].name, text: color ? msg`El dado que pongas aquí pasa a ser ${t(COLOR_NAMES[color])}` : CELLS[id].text });
}

function moveTile(uid, to) {
  game.moveTile(run, uid, to);
  save();
  if (place === 'shop') shop.syncOwned(run);
  else { table.syncPlaques(run); refreshSum(); }
}

async function startNext() {
  if (locked()) return;
  const { cols, rows } = run.board;
  const before = { cols, rows, hand: run.handSize + (run.boss === 'few' ? 1 : 0) };
  game.nextRound(run);
  hud.shown.score = 0;
  save();
  await startTable(run.grew ? before : null);
}

// ---- Kiln ----

let recipe = null;
let color = null;

function kilnHud() {
  const die = run.bag.find((d) => d.uid === kiln.inside) ?? null;
  if (!run.shop.recipes.includes(recipe)) [recipe] = run.shop.recipes;
  if (die && !colorsFor(die).includes(color)) [color] = colorsFor(die);
  const result = die && !run.shop.baked ? game.tryBake(run, die.uid, recipe, color) : null;
  const cost = game.bakePrice(run);
  const poor = run.gold < cost;
  const panel = kilnPanel({
    run, die, recipe, color, result,
    onRecipe: (id) => { recipe = id; kilnHud(); },
    onColor: (c) => { color = c; kilnHud(); },
  });
  // Baking is what lights up. Going on is only the main thing once the kiln has done its work
  const back = h('button.round-button', { onclick: openShop, 'aria-label': 'Volver a la tienda' }, icon('left'));
  hud.station(run, 'Horno', run.shop.baked
    ? [back, h('button.main', { onclick: startNext }, 'Siguiente')]
    : [back, h('button.quiet.small', { onclick: startNext }, 'Saltar'),
      h('button.main.fire', { disabled: !result || poor, onclick: bake }, icon('fire'), ...(poor ? [missingGold(cost)] : cost ? ['Hornear ', price(cost)] : ['Hornear']))],
  menu, panel);
}

async function openKiln() {
  if (locked()) return;
  leave('kiln');
  kiln.enter(run);
  await busy(() => stage.show(kiln.view, 1));
  kilnHud();
  if (!run.shop.baked) await explain('kiln', () => [
    { ...stage.toScreen(kiln.dicePoint(2.5)), text: 'Elige un dado. Mantén el dedo en cualquiera para ver qué lleva' },
    { ...hud.middleOf('.recipes'), text: 'Elige una mejora' },
    { ...hud.middleOf('.fire'), text: 'Y hornea. Dura toda la partida, y solo hay una por ronda' },
  ]);
}

async function bake(sure = false) {
  if (locked()) return;
  const target = run.bag.find((d) => d.uid === kiln.inside);
  const lost = target ? replacedAll(target, recipe) : [];
  if (sure !== true && lost.length) {
    sound.no();
    hud.sheet({
      title: '¿Sustituir mejora?',
      text: msg`${t(RECIPES[recipe].name)} sustituirá a ${lost.map((id) => t(RECIPES[id].name)).join(', ')}.`,
      actions: [
        { label: 'Cancelar', quiet: true, run: () => {} },
        { label: 'Hornear', run: () => bake(true) },
      ],
    });
    return;
  }
  hud.clear();
  await busy(async () => {
    await kiln.bake(run, () => {
      const die = game.bake(run, kiln.inside, recipe, color);
      save();
      return die;
    });
  });
  kilnHud();
}

// ---- Pause ----

function batterySaver() {
  const toggle = h('button.toggle', { type: 'button' });
  const show = () => {
    const on = stage.level === 0;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.classList.toggle('on', on);
    toggle.textContent = t(on ? 'Activado' : 'Desactivado');
  };
  toggle.addEventListener('click', () => {
    const next = stage.level === 0 ? 1 : 0;
    saveQuality(next);
    stage.chooseLevel(next);
    show();
  });
  show();
  return h('div.choice.saver', {}, h('span', {}, 'Ahorro de batería'), toggle);
}

const volume = (name, value, change, after) => h('label', {}, h('span', {}, name),
  h('input', { type: 'range', min: 0, max: 100, value: Math.round(value * 100), oninput: (e) => change(e.target.value / 100), onchange: after }));

const deviceLanguage = () => detect(navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean));

function languageChoice(reopen) {
  const options = [null, ...Object.keys(LANGUAGES)];
  const saved = loadLanguage();
  const move = (step) => async () => {
    const id = options[(options.indexOf(saved) + step + options.length) % options.length];
    saveLanguage(id);
    await speak(id ?? deviceLanguage());
    document.documentElement.lang = language();
    redraw();
    reopen();
  };
  return h('div.choice', {}, h('span', {}, 'Idioma'), h('button', { 'aria-label': 'Anterior', onclick: move(-1) }, icon('left')),
    h('b', {}, saved ? LANGUAGES[saved] : msg`Automático (${LANGUAGES[deviceLanguage()]})`), h('button', { 'aria-label': 'Siguiente', onclick: move(1) }, icon('right')));
}

const settings = (reopen) => h('div.volumes', {}, volume('Música', musicVolume(), setMusicVolume), volume('Efectos', soundVolume(), setSoundVolume, () => sound.combo(2)), batterySaver(), languageChoice(reopen),
  h('p.note', {}, msg`Suena «The vale path», de Umbría`));

// Writes again what is on the screen, in another language
function redraw() {
  ({ title: () => title(0), table: showTable, shop: shopHud, kiln: kilnHud })[place]?.();
}

function menu() {
  if (locked()) return;
  hud.sheet({
    title: 'Pausa', text: BAGS[run.bagId].name, note: msg`Nivel ${run.difficulty + 1}. ${t(STEPS[run.difficulty].name)}`, column: true, body: settings(menu),
    actions: [
      { label: 'Catálogo', quiet: true, stay: true, run: catalogue },
      { label: waiting ? 'Salir' : 'Guardar y salir', quiet: true, run: () => title() },
    ],
  });
}

function titleSettings() {
  const actions = isNativeBilling() && !fullGame()
    ? [
      { label: fullPrice() ? msg`Versión completa (${fullPrice()})` : 'Versión completa', stay: true, run: () => openUnlock(() => title(0)) },
      { label: 'Hecho', quiet: true, run: () => title(0) },
    ]
    : [{ label: 'Hecho', run: () => title(0) }];
  hud.sheet({ title: 'Ajustes', body: settings(titleSettings), actions, onClose: () => title(0) });
}

// Without a connection there is nothing to wait for
function failed() {
  document.querySelectorAll('.hint').forEach((hint) => hint.remove());
  const again = () => location.reload();
  hud.sheet({ title: 'No se ha podido cargar', text: 'Comprueba la conexión y vuelve a intentarlo.', actions: [{ label: 'Reintentar', run: again }], onClose: again });
}

async function boot() {
  await speak(params.get('lang') ?? loadLanguage() ?? deviceLanguage());
  document.documentElement.lang = language();
  const ui = document.getElementById('ui');
  const loading = h('div.hint', {}, 'Cargando');
  ui.append(loading);
  // The figures of the unique dice are painted with this font
  await Promise.all([loadTitle(), document.fonts.load('600 100px "Source Serif 4"', '123456').catch(() => {})]);
  loading.remove();

  stage.scene.add(still(buildPatio()), still(buildFloor()));
  table = new Table(stage);
  shop = new Shop(stage);
  kiln = new Kiln(stage);
  bags = new Menu(stage);
  feast = new Feast(stage);
  table.sound = shop.sound = kiln.sound = sound;
  table.actions = {
    run: () => run,
    place: (uid, cell) => afterMove(allows(run, 'place', uid, cell) && game.place(run, uid, cell)),
    pickUp: (uid) => afterMove(allows(run, 'pickUp') && game.pickUp(run, uid)),
    chisel: useChisel,
    explain: () => !run.lesson && hud.hint('Toca un dado gris para romperlo'),
    showCell, showTile, showDie, moveTile,
  };
  shop.actions = { run: () => run, showOffer, showTile, showSpecial, moveTile, showNiche: () => hud.hint('El próximo dado único llega tras el jefe'), comboGain: (id) => comboText(id, COMBOS[id].step), toolOffer: game.toolOffer };
  kiln.actions = { run: () => run, changed: kilnHud, showDie };
  bags.actions = { pickBag, pickLevel };
  pointer.targets = () => ({ table, shop, kiln, bags }[place]?.targets() ?? []);
  pointer.onDown = () => hud.closeTip();
  pointer.onIdleTap = () => { if (locked()) clock.speed = 3.5; else if (place === 'table') { table.select(null); hud.hint(null); } };
  // Phones only allow sound from the end of a touch, and may cut it when the app goes to the background
  for (const type of ['pointerup', 'click']) addEventListener(type, () => { unlock(); syncMusic(); });
  // The kiln burns in the title as well
  stage.glows.push(() => place === 'title' || place === 'kiln');
  addEventListener('resize', guide);

  run = loadRun();
  // A game saved before a change of balance keeps up with it
  if (run?.phase === 'play') game.setTarget(run);
  if (params.has('debug')) {
    window.bescuit = {
      get run() { return run; }, set run(r) { run = r; }, get place() { return place; }, get progress() { return progress; }, set progress(p) { progress = p; },
      game, stage, table, shop, kiln, bags, feast, pointer, clock, hud, labels, resume, title, openBags, learn, lessonStep: () => lessonStep(run), audioState, musicState, missing, updates,
    };
  }
  onBillingChange(() => {
    if (place !== 'bags') return;
    if (bags.bag) {
      chosen.level = openLevel(progress, chosen.bag, fullGame());
      bags.showLevels(chosen.bag, chosen.level, fullGame());
      levelHud();
    } else {
      openBags();
    }
  });
  initBilling();
  updates.onChange = showUpdate;
  updates.check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updates.check(); });
  models = loadRest();
  rest = models.then(getReady).then(() => { complete = true; });
  rest.catch(failed);
  title(0);
}

// One of each kind of thing the game can put on the table
async function getReady() {
  const source = (more) => ({ uid: 0, colors: ['cobalt'], faces: [1, 2, 3, 4, 5, 6], baked: {}, wild: [], face: 0, ...more });
  const dice = [source(), ...Object.keys(SPECIALS).map((special) => ({ uid: 0, special, face: 0, colors: [] }))].map((d) => new Die(d));
  const [ghost, fired] = [0, 1].map(() => new Die({ uid: 0, special: 'bud', face: 0, colors: [] }));
  for (const die of [ghost, fired]) die.wear({ colors: [] }, { grey: true });
  ghost.setGhost();
  const plaques = [...Object.keys(TILES).map((id) => new Plaque({ uid: 0, id })), ...Object.keys(COMBOS).map((id) => new Plaque({ uid: 0, id, gain: comboText(id, COMBOS[id].step) }))];
  await stage.painter.prepare([...allModels().map((m) => m.clone()), ...dice, ghost, fired, ...plaques, haloOf(1, 1), shard('#8d8880'), table.marker(), vineShade(), buildHourglass()]);
  [...dice, ghost, fired].forEach((die) => die.remove());
}

boot().catch(failed);

if (import.meta.env.PROD && 'serviceWorker' in navigator && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => {});
