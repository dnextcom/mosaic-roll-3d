import { glazes, rarities, powers, upgrades, basicColors, plainDie, colorDie, uniqueDie, market, ovenOffers, hasFace, choose, dieCount, diceName, canEnchant, enchant, comboCatalog, getDieSpec, hasOwn } from './catalogo.js?v=esmaltes-58';
import { projectBoard, uniqueDice } from './unicos.js?v=esmaltes-58';

const names = ['Patio de cal', 'Claustro azul', 'El mirador', 'Galería del azahar', 'Sala de la fuente', 'Taller del maestro'];
const campaignGoals = [55, 88, 110, 150, 170, 185, 198, 217, 242, 275, 312, 350];

export const difficulties = [
  { level: 0, name: 'Barro cocido', title: 'Normal', text: 'Reglas estándar del alfarero.' },
  { level: 1, name: 'Esmalte de cobre', title: 'Puntos +20%', text: 'La exigencia aumenta (+20% en metas) y aparecen casillas especiales en el tablero.' },
  { level: 2, name: 'Esmalte de plata', title: 'Economía austera', text: 'Menos oro en el zoco (~30% menos de recompensa base y turnos sobrantes a la mitad).' },
  { level: 3, name: 'Esmalte de oro', title: 'Horno de pago', text: 'Cocer una mejora en el horno cuesta 3 de oro. El horno se puede saltar.' },
  { level: 4, name: 'Lapislázuli imperial', title: 'Puntos +44%', text: 'Las metas suben otro +20% acumulativo y pueden salir hasta 2 casillas especiales.' },
  { level: 5, name: 'Rubí del Sultán', title: 'Juicio del Sultán', text: 'Solo 1 cincel inicial por mosaico y los jefes exigen un +15% de puntos adicional.' },
];

export const cellMods = {
  fragile: { name: 'Arena blanda', text: 'La piedra se rompe sola tras puntuar y deja la casilla libre.' },
  double: { name: 'Bisel dorado', text: 'Duplica los puntos propios del dado nuevo colocado aquí.' },
  gold: { name: 'Pan de oro', text: 'Da +2 de oro si puntúas un dado nuevo aquí.' },
  glaze: { name: 'Poza de esmalte', text: color => `Tiñe de ${glazes[color].name.toLowerCase()} el dado nuevo colocado aquí.` },
};
export const cellModAt = (state, cell) => state?.cellMods?.[cell] ?? null;

function rollCellMods(state, random) {
  const mods = Array(state.rows * state.cols).fill(null);
  const diff = state.difficulty ?? 0;
  if (diff < 1) return mods;
  const count = diff >= 4 ? (random() < 0.75 ? 2 : 1) : 1;
  const cells = choose(Array.from({ length: mods.length }, (_, i) => i), count, random);
  const types = choose(Object.keys(cellMods), count, random);
  const eclipsedColor = bossKey(state) === 'eclipse' ? bossAt(state)?.color : -1;
  const paintColors = basicColors.filter(c => c !== eclipsedColor);
  cells.forEach((cell, i) => {
    const type = types[i];
    mods[cell] = type === 'glaze' ? { type, color: pickOrFirst(paintColors, random) } : { type };
  });
  return mods;
}
const pickOrFirst = (list, random) => list[Math.floor(random() * list.length)] ?? basicColors[0];
const orders = [
  { key: 'straight', label: 'Puntúa una escalera', combos: ['Escalera', 'Escalera larga'], gold: 2 },
  { key: 'mono', label: 'Puntúa una línea monocolor', combos: ['Monocolor'], gold: 3 },
  { key: 'quartet', label: 'Puntúa un cuarteto', combos: ['Cuarteto'], gold: 4 },
  { key: 'panel', label: 'Puntúa con el panel lleno', combos: ['Panel completo'], gold: 5 },
];
export const campaignLength = campaignGoals.length;
export const orderAt = stage => orders[Math.floor(stage / 3)];
export const handSize = 4;

// Starting bags, chosen when a run begins, like the decks of a deck-builder.
const classicGlazes = [0, 1, 2, 3, 0, 3, 0, 3, 1, 2, 1, 2];
const evenFaces = [2, 2, 4, 4, 6, 6];
const marble = 5;
const randomGlaze = random => basicColors[Math.floor(random() * basicColors.length)];
export const decks = {
  classic: { name: 'Bolsa del alfarero', text: 'Los doce dados de siempre: tres de cada color.',
    start: () => classicGlazes.map(colorDie), filler: random => colorDie(randomGlaze(random)) },
  saffron: { name: 'Bolsa de azafrán', text: 'Doce dados amarillos. Las líneas monocolor salen solas; los colores distintos tendrán que esperar al zoco.',
    start: () => classicGlazes.map(() => colorDie(1)), filler: () => colorDie(1) },
  even: { name: 'Bolsa par', text: 'Todas las caras son 2, 4 o 6. Más puntos por dado y parejas fáciles, pero ninguna escalera.',
    start: () => classicGlazes.map(glaze => plainDie(glaze, evenFaces)), filler: random => plainDie(randomGlaze(random), evenFaces) },
  relics: { name: 'Tres reliquias', text: 'Empiezas con tres dados únicos al azar en tu repisa. El resto de la bolsa se rellena con dados de mármol del 1 al 6.',
    start: random => classicGlazes.map(() => plainDie(marble, [1, 2, 3, 4, 5, 6])), filler: () => plainDie(marble, [1, 2, 3, 4, 5, 6]) },
};

// Sample dice shown on the bag picker; portraits show the first face, so it is moved to the front.
const showing = (spec, value) => ({ ...spec, faces: [value, ...spec.faces.filter((_, index) => index !== spec.faces.indexOf(value))] });
export function deckSample(key) {
  if (key === 'relics') return [showing(uniqueDie('glass'), 4), showing(uniqueDie('twin'), 2), showing(uniqueDie('compass'), 5), plainDie(marble, [5, 1, 2, 3, 4, 6])];
  if (key === 'saffron') return [6, 3, 2, 6].map(value => showing(colorDie(1), value));
  if (key === 'even') return basicColors.map((glaze, index) => showing(plainDie(glaze, evenFaces), [6, 4, 2, 4][index]));
  return basicColors.map((glaze, index) => showing(colorDie(glaze), [6, 3, 5, 4][index]));
}

// Every fourth mosaic is a boss with a rule of its own; beating it pays extra gold.
export const BOSS_EVERY = 4;
export const BOSS_GOLD = 4;
export const bosses = {
  eclipse: { name: 'El eclipse', about: 'Los dados de un color al azar no suman puntos ni cuentan para los combos de color.',
    text: boss => `Los dados de ${glazes[boss.color].name.toLowerCase()} no suman puntos ni cuentan para los combos de color.` },
  scarcity: { name: 'La mano corta', text: () => 'Solo hay tres dados en la bandeja.' },
  hourglass: { name: 'El reloj de arena', text: () => 'Tienes un turno menos para llegar a la meta.' },
  whitewash: { name: 'La cal', text: () => 'Los colores no multiplican: no hay monocolor ni colores distintos.' },
  slumber: { name: 'El sueño del sultán', text: () => 'Cada turno, hasta 2 de tus azulejos de poder al azar se duermen y no funcionan.' },
  balance: { name: 'La balanza', text: () => 'Los dados con número impar no suman sus puntos.' },
  forced: { name: 'El dado impuesto', text: () => 'Al inicio de cada turno, coloca un dado de tu mano en una casilla al azar y no puedes quitarlo.' },
  portal: { name: 'Los portales', text: () => 'Cada turno abre dos portales; antes de puntuar, intercambian los dados que estén en ellos.' },
  petrify: { name: 'La medusa', text: () => 'Cada turno marca casillas que convierten en piedra al instante cualquier dado que coloques ahí.' },
  wall: { name: 'La muralla', text: () => 'Sin regla especial, pero la meta de puntos es un 35% más alta.' },
  rift: { name: 'La grieta', text: () => 'Cada turno abre una grieta en una casilla vacía (hasta un tercio del tablero). Las líneas y colores siguen contando en su fila y columna.' },
  toll: { name: 'El peaje', text: () => 'Cada dado que puntúe cuesta 1 de oro (tu oro puede quedar en negativo).' },
};
export const isBossStage = stage => (stage + 1) % BOSS_EVERY === 0;
export const bossAt = (state, stage = state.stage) => isBossStage(stage) ? state.bosses?.[(stage + 1) / BOSS_EVERY - 1] ?? null : null;
export const bossText = boss => bosses[boss.key].text(boss);
const bossKey = state => bossAt(state)?.key;
const isRift = (state, cell) => Boolean(state?.bossData?.rifts?.includes(cell) || state?.bossData?.rift === cell);
export function bossCellAt(state, cell) {
  if (!state?.bossData || cell < 0) return null;
  if (isRift(state, cell)) return 'rift';
  if (state.bossData.nextRift === cell) return 'nextRift';
  if (state.bossData.portals?.includes(cell)) return 'portal';
  if (state.bossData.petrify?.includes(cell)) return 'petrify';
  return null;
}

function rollBoss(state, random) {
  const recent = state.bosses.slice(-2).map(boss => boss.key);
  // The even bag would never notice the balance boss.
  const keys = Object.keys(bosses).filter(key => !recent.includes(key) && !(key === 'balance' && state.deck === 'even'));
  const key = keys[Math.floor(random() * keys.length)];
  if (key !== 'eclipse') return { key };
  // A saffron bag would lose every die to a yellow eclipse.
  const colors = basicColors.filter(color => state.deck !== 'saffron' || color !== 1);
  return { key, color: colors[Math.floor(random() * colors.length)] };
}

// Bosses are drawn ahead of time so the zoco can announce the next one.
function ensureBoss(state, stage, random) {
  if (!isBossStage(stage)) return;
  const index = (stage + 1) / BOSS_EVERY - 1;
  while (state.bosses.length <= index) state.bosses.push(rollBoss(state, random));
}

// Up to two random power tiles fall asleep each turn during the slumber boss.
const has = (state, key) => state.powers.includes(key) && !(bossKey(state) === 'slumber' && state.bossData?.asleep?.includes(key));
const handLimit = state => bossKey(state) === 'scarcity' ? handSize - 1 : handSize;
export const tileLimit = 5;
export const isFresh = die => Boolean(die && !die.fixed);
export const comboPoints = { line: 3, pair: 6, trio: 12, quartet: 23, straight: 10, longStraight: 17, panel: 10, mono: .4, chromatic: .25 };

export function getComboValue(state, key) {
  const level = state?.comboLevels?.[key] ?? 1;
  const def = comboCatalog[key];
  if (!def) return comboPoints[key] ?? 0;
  if (def.baseAdd !== undefined) return def.baseAdd + (level - 1) * def.gainPerLevel;
  return def.basePoints + (level - 1) * def.gainPerLevel;
}

export function stageAt(index, difficulty = 0, boss = null) {
  const group = Math.floor(index / 3);
  const cols = group < 2 ? 3 : 4;
  const rows = group === 0 ? 2 : group < 3 ? 3 : 4;
  let goal = campaignGoals[index] ?? 385 + (index - campaignLength) * 38;
  if (difficulty >= 1) goal = Math.round(goal * 1.20);
  if (difficulty >= 4) goal = Math.round(goal * 1.20);
  if (difficulty >= 5 && isBossStage(index)) goal = Math.round(goal * 1.15);
  if (boss?.key === 'wall') goal = Math.round(goal * 1.35);
  return { name: names[index % names.length], cols, rows, goal, turns: index < 6 ? 4 : 5 };
}

function stockBag(state, gift, random) {
  const count = Math.max(gift ? 1 : 0, state.rows * state.cols + handSize - dieCount(state));
  const filler = (decks[state.deck] ?? decks.classic).filler;
  for (let index = 0; index < count; index++) state.bag.push(filler(random));
}

function replenish(state, random) {
  const occupied = new Set([...state.board, ...state.hand].filter(Boolean).map(die => die.id));
  const available = state.bag.flatMap((spec, id) => spec && !occupied.has(id) ? [id] : []);
  const drawn = [];
  for (let slot = 0; slot < handLimit(state) && available.length; slot++) {
    if (state.hand[slot]) continue;
    const [id] = available.splice(Math.floor(random() * available.length), 1);
    const face = Math.floor(random() * 6);
    state.hand[slot] = { id, slot, face, value: state.bag[id].faces[face], stone: false, fixed: false };
    drawn.push(id);
  }
  return drawn;
}

function rollBossCells(state, count, random, { emptyOnly = false } = {}) {
  const all = Array.from({ length: state.board.length }, (_, cell) => cell)
    .filter(cell => !isRift(state, cell) && (!emptyOnly || state.board[cell] === null));
  const plain = all.filter(cell => !state.cellMods?.[cell]);
  const pool = plain.length >= count ? plain : all;
  return choose(pool, Math.min(count, pool.length), random);
}

function setupBossTurn(state, random) {
  const key = bossKey(state);
  if (key === 'slumber') {
    state.bossData = { ...state.bossData, asleep: choose(state.powers, Math.min(2, state.powers.length), random) };
  } else if (key === 'rift') {
    const rifts = [...(state.bossData?.rifts ?? (state.bossData?.rift != null ? [state.bossData.rift] : []))];
    const maxRifts = Math.max(1, Math.floor(state.board.length / 3));
    const pending = state.bossData?.nextRift;
    if (pending != null && rifts.length < maxRifts && !rifts.includes(pending)) {
      rifts.push(pending);
      state.board[pending] = null;
    } else if (rifts.length === 0) {
      const [first] = rollBossCells(state, 1, random, { emptyOnly: true });
      if (first != null) rifts.push(first);
    }
    const emptyCount = state.board.filter((die, cell) => die === null && !rifts.includes(cell)).length;
    const canQueue = (state.turns ?? 0) > 1 && rifts.length < maxRifts && emptyCount >= 2;
    const [nextRift] = canQueue ? rollBossCells({ ...state, bossData: { ...state.bossData, rifts } }, 1, random, { emptyOnly: true }) : [null];
    state.bossData = { ...state.bossData, rifts, nextRift: nextRift ?? null };
  } else if (key === 'portal') {
    state.bossData = { ...state.bossData, portals: rollBossCells(state, 2, random) };
  } else if (key === 'petrify') {
    const emptyCount = state.board.filter((die, cell) => die === null && !isRift(state, cell)).length;
    const count = Math.min(2, Math.max(0, emptyCount - 1));
    state.bossData = { ...state.bossData, petrify: count ? rollBossCells(state, count, random, { emptyOnly: true }) : [] };
  } else if (key === 'forced') {
    const slots = state.hand.map((die, slot) => die ? slot : -1).filter(slot => slot >= 0);
    const empty = state.board.map((die, cell) => die === null && !isRift(state, cell) ? cell : -1).filter(cell => cell >= 0);
    if (slots.length && empty.length) {
      const slot = slots[Math.floor(random() * slots.length)];
      const cell = empty[Math.floor(random() * empty.length)];
      const die = state.hand[slot];
      die.locked = true;
      state.board[cell] = die;
      state.hand[slot] = null;
    }
  }
}

function startStage(state, random) {
  ensureBoss(state, state.stage, random);
  const stage = stageAt(state.stage, state.difficulty ?? 0, bossAt(state));
  state.phase = 'play';
  state.cols = stage.cols;
  state.rows = stage.rows;
  state.goal = stage.goal;
  state.points = state.lastScore = 0;
  state.turns = state.maxTurns = stage.turns - (bossKey(state) === 'hourglass' ? 1 : 0);
  const baseChisels = (state.difficulty ?? 0) >= 5 ? 1 : 2;
  state.chisels = baseChisels + (has(state, 'chisel') ? 1 : 0);
  state.chiselCount = 0;
  // The short-handed boss sends the fourth die of the tray back to the bag.
  if (handLimit(state) < handSize) state.hand = state.hand.map((die, slot) => slot < handLimit(state) ? die : null);
  state.board = Array(state.rows * state.cols).fill(null);
  state.cellMods = rollCellMods(state, random);
  state.bossData = bossKey(state) === 'rift' ? { rifts: [] } : null;
  state.market = null;
  state.forgeHand = [];

  // Setup unique rack from state.uniques
  if (state.uniques == null) state.uniques = [];
  state.uniqueRack = Array(3).fill(null);
  const uniqueRolls = [];
  state.uniques.forEach((spec, index) => {
    const face = Math.floor(random() * 6);
    state.uniqueRack[index] = {
      isUnique: true,
      uniqueIndex: index,
      slot: index,
      face,
      value: spec.faces[face],
      stone: false,
      fixed: false,
    };
    uniqueRolls.push(`u_${index}`);
  });

  stockBag(state, state.stage > 0, random);
  const drawn = replenish(state, random);
  setupBossTurn(state, random);
  return [...drawn, ...uniqueRolls];
}

const defaultComboLevels = () => ({ pair: 1, trio: 1, quartet: 1, straight: 1, longStraight: 1, line: 1, mono: 1, chromatic: 1, panel: 1 });
const defaultComboCounts = () => ({ pair: 0, trio: 0, quartet: 0, straight: 0, longStraight: 0, line: 0, mono: 0, chromatic: 0, panel: 0 });

export function newRun(deck = 'classic', difficulty = 0, random = Math.random) {
  if (typeof difficulty === 'function') {
    random = difficulty;
    difficulty = 0;
  }
  if (!hasOwn(decks, deck)) deck = 'classic';
  difficulty = Math.max(0, Math.min(5, Number(difficulty) || 0));
  let uniques = [];
  let bag;
  if (deck === 'relics') {
    uniques = choose(Object.keys(uniqueDice), 3, random).map(uniqueDie);
    bag = classicGlazes.map(() => plainDie(marble, [1, 2, 3, 4, 5, 6]));
  } else {
    bag = decks[deck].start(random);
  }
  const die = (id, face, slot) => ({ id, slot, face, value: bag[id].faces[face], stone: false, fixed: false });
  const hand = deck === 'classic' && difficulty === 0
    ? [[0, 2], [1, 3], [4, 4], [2, 5]].map(([id, value], slot) => die(id, bag[id].faces.indexOf(value), slot))
    : Array(handSize).fill(null);
  const comboLevels = defaultComboLevels();
  const comboCounts = defaultComboCounts();
  const state = { version: 7, deck, difficulty, stage: 0, gold: 0, powers: [], results: [], orders: [], history: [], endless: false, bag, hand, bosses: [], comboLevels, comboCounts, uniques, uniqueRack: [null, null, null] };
  for (let stage = BOSS_EVERY - 1; stage < campaignLength; stage += BOSS_EVERY) ensureBoss(state, stage, random);
  startStage(state, random);
  return state;
}

export function canPlace(state, slot, cell, fromUnique = false) {
  if (isRift(state, cell)) return false;
  const target = state.board[cell];
  const source = fromUnique ? state.uniqueRack?.[slot] : state.hand[slot];
  return state.phase === 'play' && Boolean(source) &&
    (target === null || (isFresh(target) && !target.locked && (target.isUnique ? !state.uniqueRack?.[target.uniqueIndex] : !state.hand[target.slot])));
}

function maybePetrify(state, cell) {
  const die = state.board[cell];
  if (!die || !state.bossData?.petrify?.includes(cell)) return;
  const spec = getDieSpec(state, die);
  die.fixed = true;
  die.stone = !spec?.eternal;
  delete die.locked;
}

export function place(state, slot, cell, fromUnique = false) {
  if (!canPlace(state, slot, cell, fromUnique)) return false;
  if (state.board[cell]) recall(state, cell);
  if (fromUnique) {
    const die = state.uniqueRack[slot];
    state.board[cell] = die;
    state.uniqueRack[slot] = null;
  } else {
    state.board[cell] = state.hand[slot];
    state.hand[slot] = null;
  }
  maybePetrify(state, cell);
  return true;
}

export function canMove(state, from, to) {
  if (isRift(state, from) || isRift(state, to)) return false;
  const target = state.board[to];
  return state.phase === 'play' && from !== to && isFresh(state.board[from]) && !state.board[from].locked &&
    (target === null || (isFresh(target) && !target.locked));
}

export function move(state, from, to) {
  if (!canMove(state, from, to)) return false;
  [state.board[from], state.board[to]] = [state.board[to], state.board[from]];
  maybePetrify(state, from);
  maybePetrify(state, to);
  return true;
}

export function recall(state, cell) {
  const die = state.board[cell];
  if (state.phase !== 'play' || !isFresh(die) || die.locked) return false;
  delete die.extra;
  delete die.numberChanged;
  if (die.isUnique) {
    if (state.uniqueRack[die.uniqueIndex]) return false;
    const spec = state.uniques?.[die.uniqueIndex];
    if (spec && die.face != null) die.value = spec.faces[die.face];
    state.uniqueRack[die.uniqueIndex] = die;
    state.board[cell] = null;
    return true;
  }
  if (state.hand[die.slot]) return false;
  const spec = state.bag?.[die.id];
  if (spec && die.face != null) die.value = spec.faces[die.face];
  state.hand[die.slot] = die;
  state.board[cell] = null;
  return true;
}

export function chip(state, cell, random = Math.random) {
  if (state.phase !== 'play' || !state.chisels || !state.board[cell]?.stone) return null;
  state.board[cell] = null;
  state.chisels--;
  state.chiselCount = (state.chiselCount || 0) + 1;
  if (has(state, 'midas')) state.gold += 2;
  return !state.hand.some(Boolean) && !state.board.some(isFresh) ? replenish(state, random) : [];
}

// Dice of the colour hidden by the eclipse boss.
function eclipsed(state, spec) {
  const boss = bossAt(state);
  return boss?.key === 'eclipse' && !spec.rainbow && (spec.glaze === boss.color || spec.second === boss.color);
}

function colors(state, spec, die, cell = -1, stainedCell = -1) {
  if (!spec || uniqueDice[spec.unique]?.noColor) return [];
  if (eclipsed(state, spec)) return [];
  if ((cell >= 0 && cell === stainedCell) || die.tintRainbow) return glazes.map((_, color) => color);
  if (die.tint != null) return [die.tint];
  return spec.rainbow ? glazes.map((_, color) => color) : spec.second == null ? [spec.glaze] : [spec.glaze, spec.second];
}

function distinct(options, at = 0, used = new Set()) {
  if (at === options.length) return true;
  for (const color of options[at]) {
    if (used.has(color)) continue;
    used.add(color);
    if (distinct(options, at + 1, used)) return true;
    used.delete(color);
  }
  return false;
}

function numericPatterns(state, board, cells, column) {
  const candidates = [];
  const colonnade = column && has(state, 'colonnade') ? 8 : 0;
  const acanthus = has(state, 'acanthus') ? 18 : 0;
  for (let length = cells.length; length >= 1; length--) {
    for (let index = 0; index + length <= cells.length; index++) {
      const segment = cells.slice(index, index + length);
      const dice = segment.map(cell => board[cell]);
      if (dice.some(die => !die || uniqueDice[getDieSpec(state, die)?.unique]?.nonNumeric) || !dice.some(isFresh)) continue;
      let variants = [[]];
      for (const die of dice) {
        const spec = getDieSpec(state, die);
        const value = !die.stone && !die.numberChanged && spec && hasFace(spec.wild, die.face) ? null : die.value;
        const choices = die.extra == null ? [[value]] : [[value], [die.extra], [value, die.extra], [die.extra, value]];
        variants = variants.flatMap(prefix => choices.map(choice => [...prefix, ...choice]));
      }
      let repetitions = 0, straight = 0;
      for (const values of variants) {
        const count = values.length;
        if (count < 2 || count > 4) continue;
        const concrete = values.filter(value => value != null);
        if (concrete.every(value => value === concrete[0] && value <= 6)) repetitions = Math.max(repetitions, count);
        if (count >= 3 && [1, -1].some(direction => [1, 2, 3, 4, 5, 6].some(start => {
          const last = start + (count - 1) * direction;
          return last >= 1 && last <= 6 && values.every((value, offset) => value == null || value === start + offset * direction);
        }))) straight = Math.max(straight, count);
      }
      if (repetitions) {
        const [combo, name, points] = repetitions === 4 ? ['quartet', 'Cuarteto', getComboValue(state, 'quartet')] : repetitions === 3 ? ['trio', 'Trío', getComboValue(state, 'trio')] : ['pair', 'Pareja', getComboValue(state, 'pair')];
        candidates.push({ combo, name, points: points + colonnade, cells: segment });
      }
      if (straight) candidates.push({ combo: straight === 4 ? 'longStraight' : 'straight', name: straight === 4 ? 'Escalera larga' : 'Escalera',
        points: (straight === 4 ? getComboValue(state, 'longStraight') : getComboValue(state, 'straight')) + colonnade + acanthus, cells: segment });
    }
  }
  const taken = new Set();
  return candidates.sort((a, b) => b.points - a.points).filter(item => {
    if (item.cells.some(cell => taken.has(cell))) return false;
    item.cells.forEach(cell => taken.add(cell));
    return true;
  });
}

function evaluateLine(state, board, cells, column, axis, score, stones, stainedCell = -1) {
  cells = cells.filter(cell => !isRift(state, cell));
  if (!cells.length) return;
  const dice = cells.map(cell => board[cell]);
  if (!dice.some(isFresh)) return;
  const numeric = numericPatterns(state, board, cells, column);
  const full = dice.every(Boolean);
  const numbers = full ? [{ combo: 'line', name: 'Línea llena', points: getComboValue(state, 'line'), cells }, ...numeric] : numeric;
  const highlighted = new Set(numbers.flatMap(item => item.cells));
  numeric.flatMap(item => item.cells).filter(cell => board[cell].stone).forEach(cell => stones.add(cell));
  score.numberSteps.push(...numbers);
  if (column && has(state, 'colonnade') && numeric.length) {
    score.colorSteps.push({ name: 'Columnata', add: numeric.length * 10, cells: numeric.flatMap(item => item.cells) });
  }
  const eligibleColor = die => Boolean(die && (!die.stone || has(state, 'livingGlaze')));
  const checkColorSegment = seg => {
    const segDice = seg.map(c => board[c]);
    if (!segDice.some(isFresh) || !segDice.every(eligibleColor)) return null;
    const options = segDice.flatMap((die, i) => {
      const choices = colors(state, getDieSpec(state, die), die, seg[i], stainedCell);
      return die.extra == null ? [choices] : [choices, choices];
    });
    if (!options.length || options.some(list => !list.length)) return null;
    if (options[0].some(shade => options.every(list => list.includes(shade)))) {
      return { combo: 'mono', name: 'Monocolor', add: getComboValue(state, 'mono') + (has(state, 'frieze') ? 25 : 0), cells: seg };
    }
    if (distinct(options)) {
      return { combo: 'chromatic', name: 'Colores distintos', add: getComboValue(state, 'chromatic') + (has(state, 'prism') ? 15 : 0), cells: seg };
    }
    return null;
  };
  let color = null;
  if (bossKey(state) !== 'whitewash') {
    if (full) color = checkColorSegment(cells);
    if (!color && has(state, 'lattice') && cells.length >= 3) {
      for (let start = 0; start + 3 <= cells.length; start++) {
        const candidate = checkColorSegment(cells.slice(start, start + 3));
        if (candidate && (!color || candidate.combo === 'mono' && color.combo !== 'mono')) {
          color = candidate;
          if (color.combo === 'mono') break;
        }
      }
    }
    if (color) {
      score.colorSteps.push(color);
      color.cells.forEach(cell => highlighted.add(cell));
      if (stainedCell >= 0 && color.cells.includes(stainedCell)) {
        score.colorSteps.push({ name: 'Vidriera del Sultán', add: 20, cells: [stainedCell] });
      }
    }
  }
  if (highlighted.size) score.matches.push({ column, axis, cells: cells.filter(cell => highlighted.has(cell)),
    name: numeric.map(item => item.name).join(' + ') || color?.name || 'Línea',
    points: numbers.reduce((sum, item) => sum + item.points, 0), add: color?.add ?? 0 });
}

export function stainedTarget(state, board) {
  if (!has(state, 'stainedGlass')) return -1;
  let stainedCell = -1, bestVal = -1;
  board.forEach((die, cell) => {
    if (!die || die.stone || !isFresh(die)) return;
    const spec = getDieSpec(state, die);
    if (uniqueDice[spec?.unique]?.nonNumeric && spec?.unique !== 'colossus') return;
    const v = Math.max(die.value, die.extra ?? -1);
    if (v > bestVal) { bestVal = v; stainedCell = cell; }
  });
  return stainedCell;
}

function portalState(state) {
  if (bossKey(state) !== 'portal' || state.bossData?.portals?.length !== 2) return state;
  const [c1, c2] = state.bossData.portals;
  if (!state.board[c1] && !state.board[c2]) return state;
  const board = [...state.board];
  [board[c1], board[c2]] = [board[c2], board[c1]];
  return { ...state, board };
}

export function preview(state) {
  const score = { count: 0, base: 0, multiplier: 1, total: 0, gold: 0, matches: [], powerMarks: [], dieSteps: [], numberSteps: [], colorSteps: [], stainedCell: -1 };
  const fresh = state.board.filter(isFresh);
  score.count = fresh.length;
  if (!score.count) return score;
  const effective = portalState(state);
  const { cols, rows } = effective;
  const { board, numberSteps, colorSteps } = projectBoard(effective);
  const stainedCell = stainedTarget(effective, board);
  score.stainedCell = stainedCell;
  const stones = new Set();
  for (let row = 0; row < rows; row++) evaluateLine(state, board, Array.from({ length: cols }, (_, col) => row * cols + col), false, row, score, stones, stainedCell);
  for (let col = 0; col < cols; col++) evaluateLine(state, board, Array.from({ length: rows }, (_, row) => row * cols + col), true, col, score, stones, stainedCell);
  score.numberSteps.push(...numberSteps);
  score.colorSteps.push(...colorSteps);
  score.powerMarks = [...numberSteps, ...colorSteps];
  if (has(state, 'mortar')) for (const cell of stones) score.numberSteps.push({ name: 'Mortero Kintsugi', points: board[cell].value * 2, cells: [cell] });

  const cornerSet = new Set([0, cols - 1, (rows - 1) * cols, rows * cols - 1]);
  const basalt = [], saffron = [], emerald = [], terracottaCells = [], terracottaMultCells = [], cornerCells = [], freshCells = [];
  let terracottaPts = 0, terracottaMult = 0;
  board.forEach((die, cell) => {
    if (!die) return;
    if (die.stone) { basalt.push(cell); return; }
    if (isFresh(die)) freshCells.push(cell);
    const spec = getDieSpec(state, die);
    if (!spec) return;
    const mod = cellModAt(state, cell);
    const cellMult = isFresh(die) && mod?.type === 'double' ? 2 : 1;
    const factor = (hasFace(spec.boost, die.face) ? (spec.boostMult || 2) : 1) * (die.sealed ? 2 : 1) * cellMult;
    const values = die.extra == null ? [die.value] : [die.value, die.extra];
    if (!uniqueDice[spec.unique]?.nonNumeric || spec.unique === 'colossus') {
      for (const value of values) {
        const label = die.echo ? 'Copia' : spec.unique ? uniqueDice[spec.unique].name : 'Dado';
        // Boss rules can cancel a die's own points; the step stays so the sequence explains why.
        const cancelled = eclipsed(state, spec) ? 'eclipsado' : bossKey(state) === 'balance' && value % 2 ? 'impar' : '';
        if (cancelled) score.dieSteps.push({ name: `${label} ${value} · ${cancelled}`, points: 0, cells: [cell] });
        else score.dieSteps.push({ name: factor > 1 ? `${label} ${value} × ${factor}` : `${label} ${value}`, points: value * factor, cells: [cell] });
        if (value === 1 && has(state, 'aces')) score.numberSteps.push({ name: 'Ases de artesano', points: 5, cells: [cell] });
        if (value <= 3 && has(state, 'lowRelief')) score.colorSteps.push({ name: 'Bajorrelieve', add: 10, cells: [cell] });
        if (value === 6 && has(state, 'sixes')) score.numberSteps.push({ name: 'Seises de taller', points: 4, cells: [cell] });
      }
    }
    if (cornerSet.has(cell) && has(state, 'corners')) cornerCells.push(cell);
    if (isFresh(die) && hasFace(spec.gild, die.face)) score.gold += (spec.goldYield || 3);
    if (isFresh(die) && spec.unique === 'merchant') score.gold += Number(die.value) || 0;
    if (isFresh(die) && mod?.type === 'gold') score.gold += 2;
    const dieColors = colors(state, spec, die, cell, stainedCell);
    if (dieColors.includes(1)) saffron.push(...values.map(() => cell));
    if (dieColors.includes(2)) emerald.push(...values.map(() => cell));
    const row = Math.floor(cell / cols), col = cell % cols;
    const orthogonal = [col > 0 ? cell - 1 : -1, col < cols - 1 ? cell + 1 : -1,
      row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1];
    const hasStoneNeighbor = orthogonal.some(index => board[index]?.stone);
    if (dieColors.includes(3)) {
      terracottaCells.push(cell);
      terracottaPts += values.length * (hasStoneNeighbor ? 10 : 6);
      if (hasStoneNeighbor) {
        terracottaMultCells.push(cell);
        terracottaMult += values.length * 8;
      }
    }
  });
  if (score.count >= 4 && has(state, 'fourfold')) {
    score.numberSteps.push({ name: 'Compás de cuatro', points: 12, cells: freshCells });
    score.colorSteps.push({ name: 'Compás de cuatro', add: 15, cells: freshCells });
  }
  if (cornerCells.length && has(state, 'corners')) {
    score.numberSteps.push({ name: 'Bisel de esquina', points: cornerCells.length * 8, cells: cornerCells });
    score.colorSteps.push({ name: 'Bisel de esquina', add: cornerCells.length * 10, cells: cornerCells });
  }
  const pairSteps = score.numberSteps.filter(step => step.combo === 'pair');
  if (pairSteps.length >= 2) {
    const pairCells = [...new Set(pairSteps.flatMap(step => step.cells))];
    if (has(state, 'doublePair')) score.numberSteps.push({ name: 'Doble compás', points: 20 + (pairSteps.length - 2) * 10, cells: pairCells });
    if (has(state, 'symmetry')) score.colorSteps.push({ name: 'Simetría gemela', add: 45 + (pairSteps.length - 2) * 15, cells: pairCells });
  }
  const stairSteps = score.numberSteps.filter(step => step.combo === 'straight' || step.combo === 'longStraight');
  if (stairSteps.length && has(state, 'glazedSteps')) {
    score.colorSteps.push({ name: 'Peldaños vidriados', add: stairSteps.length * 15, cells: [...new Set(stairSteps.flatMap(step => step.cells))] });
  }
  if (basalt.length && has(state, 'basalt')) score.colorSteps.push({ name: 'Campanas de basalto', add: basalt.length * 8, cells: basalt });
  if (saffron.length && has(state, 'saffron')) {
    const sCells = [...new Set(saffron)];
    score.numberSteps.push({ name: 'Sol de azafrán', points: saffron.length * 4, cells: sCells });
    if (sCells.length >= 3) score.gold += 2;
  }
  if (emerald.length && has(state, 'emerald')) {
    const eCells = [...new Set(emerald)];
    score.numberSteps.push({ name: 'Jardín esmeralda', points: emerald.length * 2, cells: eCells });
    score.colorSteps.push({ name: 'Jardín esmeralda', add: emerald.length * 12, cells: eCells });
  }
  if (terracottaCells.length && has(state, 'terracotta')) {
    score.numberSteps.push({ name: 'Arcilla viva', points: terracottaPts, cells: terracottaCells });
    if (terracottaMult > 0) score.colorSteps.push({ name: 'Arcilla viva', add: terracottaMult, cells: terracottaMultCells });
  }
  if ((state.chiselCount || 0) > 0 && has(state, 'midas')) {
    score.numberSteps.push({ name: 'Cincel de Midas', points: state.chiselCount * 6, cells: [] });
  }
  if ((state.chiselCount || 0) > 0 && has(state, 'chiselDust')) {
    score.colorSteps.push({ name: 'Polvo de cincel', add: state.chiselCount * 22, cells: [] });
  }
  const panelCells = board.map((_, index) => index).filter(index => !isRift(state, index));
  if (panelCells.length && panelCells.every(index => Boolean(board[index]))) {
    score.numberSteps.push({ combo: 'panel', name: 'Panel completo', points: getComboValue(state, 'panel'), cells: panelCells });
    if (has(state, 'alhambra')) score.colorSteps.push({ name: 'Gran Alhambra', factor: 1.75, cells: panelCells });
    if (has(state, 'filigree') && panelCells.every(index => {
      const d = board[index];
      return Number.isInteger(d.value) && d.value >= 1 && d.value <= 3 && (d.extra == null || (Number.isInteger(d.extra) && d.extra <= 3));
    })) {
      score.colorSteps.push({ name: 'Filigrana menuda', factor: 2.5, cells: panelCells });
    }
  }
  if (has(state, 'aceSquare')) {
    for (let row = 0; row < rows - 1; row++) {
      for (let col = 0; col < cols - 1; col++) {
        const block = [row * cols + col, row * cols + col + 1, (row + 1) * cols + col, (row + 1) * cols + col + 1];
        const dice = block.map(index => board[index]);
        if (dice.every(d => d && (d.value === 1 || d.extra === 1)) && dice.some(isFresh)) {
          score.numberSteps.push({ name: 'Cuadratura de ases', points: 25, cells: block });
          score.colorSteps.push({ name: 'Cuadratura de ases', factor: 1.5, cells: block });
        }
      }
    }
  }
  if (has(state, 'nasridStar') && score.numberSteps.some(step => Boolean(step.combo)) &&
      score.colorSteps.some(step => step.combo === 'mono' || step.combo === 'chromatic')) {
    score.colorSteps.push({ name: 'Estrella nazarí', factor: 1.30, cells: [...new Set(score.matches.flatMap(m => m.cells))] });
  }
  for (const step of score.numberSteps.slice()) {
    if (!step.combo) continue;
    const echoCells = step.cells.filter(cell => getDieSpec(state, board[cell])?.numberEcho);
    for (const cell of echoCells) {
      score.numberSteps.push({ combo: step.combo, name: 'Eco numérico', points: step.points, cells: [cell] });
    }
  }
  for (const step of score.colorSteps.slice()) {
    if (step.combo !== 'mono' && step.combo !== 'chromatic') continue;
    const echoCells = step.cells.filter(cell => getDieSpec(state, board[cell])?.colorEcho);
    for (const cell of echoCells) {
      score.colorSteps.push({ combo: step.combo, name: 'Eco cromático', add: step.add, cells: [cell] });
    }
  }
  const order = orderAt(state.stage);
  if (order && !state.orders.includes(order.key) && [...score.numberSteps, ...score.colorSteps].some(step => order.combos.includes(step.name))) {
    score.order = order;
    score.gold += order.gold;
  }
  if (bossKey(state) === 'toll') score.gold -= score.count;
  score.base = [...score.dieSteps, ...score.numberSteps].reduce((sum, item) => sum + item.points, 0);
  score.multiplier = score.colorSteps.reduce((multiplier, item) => item.factor ? multiplier * item.factor : multiplier + item.add / 100, 1);
  score.total = Math.round(score.base * score.multiplier);
  return score;
}

function openShop(state, random) {
  state.phase = 'shop';
  const diff = state.difficulty ?? 0;
  const baseGold = diff >= 2 ? 7 + Math.min(4, Math.floor(state.stage / 4)) : 10 + Math.min(6, Math.floor(state.stage / 4));
  const turnGold = diff >= 2 ? (has(state, 'patience') ? state.turns : Math.floor(state.turns / 2)) : state.turns * (has(state, 'patience') ? 2 : 1);
  const bossGold = bossAt(state) ? (diff >= 2 ? Math.ceil(BOSS_GOLD / 2) : BOSS_GOLD) : 0;
  state.gold += baseGold + turnGold + bossGold;
  state.market = market(state.stage, state.powers, random, state.bag, state.uniques, state.comboLevels);
  ensureBoss(state, state.stage + 1, random);
  const held = state.hand.filter(die => die && !state.bag[die.id]?.unique).map(die => die.id);
  const rest = state.bag.flatMap((spec, id) => spec && !spec.unique && !held.includes(id) ? [id] : []);
  state.forgeHand = choose([...held, ...choose(rest, handSize - held.length, random)], handSize, random);
}

export function commit(state, random = Math.random) {
  if (state.phase !== 'play') return null;
  const score = preview(state);
  if (!score.count) return null;
  state.turns--;
  state.points += score.total;
  state.lastScore = score.total;
  state.gold += score.gold;
  if (score.order) state.orders.push(score.order.key);
  if (!state.comboCounts || typeof state.comboCounts !== 'object') state.comboCounts = defaultComboCounts();
  for (const step of [...score.numberSteps, ...score.colorSteps]) {
    if (step.combo) state.comboCounts[step.combo] = (state.comboCounts[step.combo] || 0) + 1;
  }

  const { board } = projectBoard(state);
  for (let cell = 0; cell < state.board.length; cell++) {
    const projected = board[cell];
    const actual = state.board[cell];
    if (actual && projected) {
      if (projected.numberChanged) {
        actual.value = projected.value;
        actual.numberChanged = true;
        const spec = getDieSpec(state, actual);
        const matchFace = spec?.faces?.indexOf(actual.value);
        if (matchFace != null && matchFace >= 0) actual.face = matchFace;
      }
      if (projected.extra != null) {
        actual.extra = projected.extra;
      }
    }
  }

  const picks = [];
  for (let cell = 0; cell < state.board.length; cell++) {
    const die = state.board[cell];
    if (!isFresh(die)) continue;
    const spec = getDieSpec(state, die);
    if (spec?.unique === 'pick') picks.push({ cell, dir: die.value });
    if (spec?.unique === 'imprint') {
      if (!Array.isArray(state.cellMods) || state.cellMods.length !== state.board.length) state.cellMods = Array(state.board.length).fill(null);
      const faceVal = String(die.value ?? '');
      state.cellMods[cell] = faceVal.startsWith('glaze:')
        ? { type: 'glaze', color: Number(faceVal.split(':')[1]) || 0 }
        : { type: faceVal };
      state.board[cell] = null;
    } else if (cellModAt(state, cell)?.type === 'fragile' && !spec?.eternal) {
      state.board[cell] = null;
    } else {
      delete die.locked;
      die.fixed = true;
      die.stone = !spec?.eternal;
    }
  }
  for (const { cell, dir } of picks) {
    const row = Math.floor(cell / state.cols), col = cell % state.cols;
    const targets = dir === 'left' ? (col > 0 ? [cell - 1] : [])
      : dir === 'right' ? (col < state.cols - 1 ? [cell + 1] : [])
      : dir === 'up' ? (row > 0 ? [cell - state.cols] : [])
      : dir === 'down' ? (row < state.rows - 1 ? [cell + state.cols] : [])
      : dir === 'cross' ? [col > 0 ? cell - 1 : -1, col < state.cols - 1 ? cell + 1 : -1, row > 0 ? cell - state.cols : -1, row < state.rows - 1 ? cell + state.cols : -1]
      : dir === 'row' ? Array.from({ length: state.cols }, (_, x) => row * state.cols + x).filter(i => i !== cell)
      : [];
    for (const tCell of targets) {
      if (tCell >= 0 && state.board[tCell]?.stone) state.board[tCell] = null;
    }
  }
  if (bossKey(state) === 'portal' && state.bossData?.portals?.length === 2) {
    const [c1, c2] = state.bossData.portals;
    [state.board[c1], state.board[c2]] = [state.board[c2], state.board[c1]];
  }
  // Re-roll unplayed unique dice in uniqueRack
  const reRolledUniques = [];
  if (Array.isArray(state.uniqueRack)) {
    for (let slot = 0; slot < 3; slot++) {
      const die = state.uniqueRack[slot];
      if (die && state.uniques?.[die.uniqueIndex]) {
        const spec = state.uniques[die.uniqueIndex];
        const face = Math.floor(random() * 6);
        die.face = face;
        die.value = spec.faces[face];
        reRolledUniques.push(`u_${die.uniqueIndex}`);
      }
    }
  }
  const playable = state.board.filter((_, cell) => !isRift(state, cell));
  const blocked = playable.every(Boolean) && (!state.chisels || !playable.some(die => die?.stone));
  if (state.points >= state.goal) {
    state.results.push(state.points);
    if (state.stage + 1 === campaignLength && !state.endless) state.phase = 'won';
    else openShop(state, random);
  } else if (!state.turns || blocked) state.phase = 'lost';
  const drawn = state.phase === 'play' ? replenish(state, random) : [];
  if (state.phase === 'play') setupBossTurn(state, random);
  score.drawn = [...drawn, ...reRolledUniques];
  return score;
}

export function continueEndless(state, random = Math.random) {
  if (state.phase !== 'won') return false;
  state.endless = true;
  openShop(state, random);
  return true;
}

export function canBuy(state, kind, key) {
  if (state.phase !== 'shop') return false;
  if (kind === 'tile') return state.market.tiles.includes(key) && !state.powers.includes(key) &&
    state.powers.length < tileLimit && state.gold >= powers[key].price;
  const item = state.market.dice[key];
  if (!item || state.market.purchased.includes(key)) return false;
  if (item.combo) return state.gold >= item.price;
  if (item.unique) {
    const alreadyOwned = state.uniques.some(spec => spec?.unique === item.unique);
    return !alreadyOwned && state.gold >= rarities[item.rarity].price;
  }
  return false;
}

export function buy(state, kind, key, replaceIndex = null) {
  if (!canBuy(state, kind, key)) return false;
  if (kind === 'tile') {
    const tile = powers[key];
    state.gold -= tile.price;
    state.powers.push(key);
    state.history.push({ stage: state.stage, action: 'Azulejo comprado', item: tile.name, gold: -tile.price });
  } else {
    const item = state.market.dice[key];
    if (item.combo) {
      state.gold -= item.price;
      state.comboLevels[item.combo] = (state.comboLevels[item.combo] || 1) + 1;
      state.market.purchased.push(key);
      state.history.push({ stage: state.stage, action: 'Mejora de combo', item: `${comboCatalog[item.combo].name} Niv. ${state.comboLevels[item.combo]}`, gold: -item.price });
    } else if (item.unique) {
      const price = rarities[item.rarity].price;
      state.gold -= price;
      if (state.uniques.length < 3) {
        state.uniques.push({ ...item, faces: [...item.faces] });
      } else if (replaceIndex != null && replaceIndex >= 0 && replaceIndex < 3) {
        state.uniques[replaceIndex] = { ...item, faces: [...item.faces] };
      }
      state.market.purchased.push(key);
      state.history.push({ stage: state.stage, action: 'Dado único comprado', item: diceName(item), faces: [...item.faces], gold: -price });
    }
  }
  return true;
}

export function breakUnique(state, index) {
  if (!state.uniques || index < 0 || index >= state.uniques.length) return false;
  const spec = state.uniques[index];
  state.uniques.splice(index, 1);
  if (state.uniqueRack) {
    state.uniqueRack.splice(index, 1);
    state.uniqueRack.push(null);
    state.uniqueRack.forEach((d, i) => { if (d) { d.uniqueIndex = i; d.slot = i; } });
  }
  if (state.board) {
    for (let c = 0; c < state.board.length; c++) {
      const d = state.board[c];
      if (d?.isUnique) {
        if (d.uniqueIndex === index) state.board[c] = null;
        else if (d.uniqueIndex > index) d.uniqueIndex--;
      }
    }
  }
  state.history.push({ stage: state.stage, action: 'Dado único roto', item: uniqueDice[spec.unique]?.name || 'Dado único', gold: 0 });
  return true;
}

export function sellTile(state, key) {
  const index = state.powers.indexOf(key);
  if (state.phase !== 'shop' || index < 0) return false;
  state.powers.splice(index, 1);
  const gold = Math.floor(powers[key].price / 2);
  state.gold += gold;
  state.history.push({ stage: state.stage, action: 'Azulejo vendido', item: powers[key].name, gold });
  return true;
}

export const OVEN_COST = 3;
export const ovenCost = state => ((state?.difficulty ?? 0) >= 3 ? OVEN_COST : 0);

export function canForge(state, key, ids, color) {
  const upgrade = upgrades[key];
  const cost = ovenCost(state);
  return state.phase === 'shop' && !state.market.forged && state.market.oven.includes(key) &&
    state.gold >= cost &&
    ids.length === 1 && ids.every(id => state.forgeHand.includes(id) && state.bag[id] && !state.bag[id].unique) &&
    canEnchant(state.bag[ids[0]], key, color);
}

export function forge(state, key, ids, color, random = Math.random) {
  if (!canForge(state, key, ids, color)) return null;
  const cost = ovenCost(state);
  state.gold -= cost;
  const [first] = ids;
  const spec = enchant(state.bag[first], key, color, random);
  state.market.forged = true;
  state.bag[first] = spec;
  for (const die of [...state.board, ...state.hand]) if (die?.id === first) die.value = spec.faces[die.face];
  state.history.push({ stage: state.stage, action: upgrades[key].name, item: diceName(spec), faces: [...spec.faces], gold: -cost });
  return spec;
}

export function advance(state, random = Math.random) {
  if (state.phase !== 'shop') return [];
  state.stage++;
  return startStage(state, random);
}

function validSpec(spec) {
  if (spec?.combo) return hasOwn(comboCatalog, spec.combo) && Number.isInteger(spec.level);
  if (spec?.unique != null) return hasOwn(uniqueDice, spec.unique) && spec.rarity === 5 && spec.rainbow === !uniqueDice[spec.unique].noColor &&
    Array.isArray(spec.faces) && spec.faces.length === 6 && spec.faces.every((value, face) => value === uniqueDice[spec.unique].faces[face]);
  return Boolean(glazes[spec?.glaze] && (spec.second == null || glazes[spec.second]) && rarities[spec.rarity] &&
    spec.rarity !== 5 &&
    Array.isArray(spec.faces) && spec.faces.length === 6 && spec.faces.every(value => Number.isInteger(value) && value >= 1 && value <= 6) &&
    [spec.gild, spec.boost, spec.wild].every(mask => Number.isInteger(mask) && mask >= 0 && mask <= 63));
}

const validBoss = boss => Boolean(boss && hasOwn(bosses, boss.key) && (boss.key !== 'eclipse' || basicColors.includes(boss.color)));
// History entries copy the faces of bought dice; unique dice may carry values above 6 or effect codes such as 'row:0'.
const uniqueFaces = new Set(Object.values(uniqueDice).flatMap(die => die.faces));
const validHistoryFace = value => (Number.isInteger(value) && value >= 1 && value <= 6) || uniqueFaces.has(value);
const validCellMod = mod => mod === null || Boolean(mod && (['fragile', 'double', 'gold'].includes(mod.type) ||
  (mod.type === 'glaze' && basicColors.includes(mod.color))));
const validBossData = (data, len) => {
  if (data == null) return true;
  if (typeof data !== 'object') return false;
  const inBounds = c => Number.isInteger(c) && c >= 0 && c < len;
  if (data.rift != null && !inBounds(data.rift)) return false;
  if (data.rifts != null && (!Array.isArray(data.rifts) || !data.rifts.every(inBounds))) return false;
  if (data.nextRift != null && !inBounds(data.nextRift)) return false;
  if (data.asleep != null && (!Array.isArray(data.asleep) || !data.asleep.every(k => typeof k === 'string'))) return false;
  if (data.portals != null && (!Array.isArray(data.portals) || !data.portals.every(inBounds))) return false;
  if (data.petrify != null && (!Array.isArray(data.petrify) || !data.petrify.every(inBounds))) return false;
  return true;
};

export function validSave(state) {
  if (state?.version !== 7 || !hasOwn(decks, state.deck) ||
      (state.difficulty != null && (!Number.isInteger(state.difficulty) || state.difficulty < 0 || state.difficulty > 5)) ||
      !Array.isArray(state.bosses) || !state.bosses.every(validBoss) || !['play', 'shop', 'won', 'lost'].includes(state.phase) || !Number.isSafeInteger(state.goal) || state.goal < 1 ||
      !Number.isSafeInteger(state.gold) ||
      ![state.stage, state.points, state.turns, state.maxTurns, state.chisels].every(value => Number.isSafeInteger(value) && value >= 0) ||
      ![3, 4].includes(state.cols) || ![2, 3, 4].includes(state.rows) || !Array.isArray(state.board) || state.board.length !== state.rows * state.cols ||
      (state.cellMods != null && (!Array.isArray(state.cellMods) || state.cellMods.length !== state.board.length || !state.cellMods.every(validCellMod))) ||
      !validBossData(state.bossData, state.board.length) ||
      !Array.isArray(state.hand) || state.hand.length !== handSize || !Array.isArray(state.bag) || !Array.isArray(state.powers) ||
      !Array.isArray(state.results) || !Array.isArray(state.forgeHand) || !state.powers.every(key => hasOwn(powers, key)) ||
      state.powers.length > tileLimit || state.results.length !== state.stage + (['shop', 'won'].includes(state.phase) ? 1 : 0) || dieCount(state) < handSize ||
      typeof state.endless !== 'boolean' || state.phase === 'won' && (state.stage !== campaignLength - 1 || state.endless) ||
      !Array.isArray(state.orders) || !state.orders.every(key => orders.some(order => order.key === key)) ||
      !Array.isArray(state.history) || !state.history.every(entry => entry && Number.isSafeInteger(entry.stage) && entry.stage >= 0 &&
        typeof entry.action === 'string' && typeof entry.item === 'string' && Number.isSafeInteger(entry.gold) &&
        (entry.faces == null || Array.isArray(entry.faces) && entry.faces.length === 6 && entry.faces.every(validHistoryFace))) ||
      !state.comboLevels || typeof state.comboLevels !== 'object' ||
      !state.comboCounts || typeof state.comboCounts !== 'object' ||
      !Number.isInteger(state.chiselCount) || state.chiselCount < 0 ||
      !Array.isArray(state.uniques) || state.uniques.length > 3) return false;
  const active = [...state.board, ...state.hand].filter(Boolean);
  return state.bag.every(spec => spec === null || validSpec(spec)) &&
    (state.phase !== 'shop' || (Array.isArray(state.market?.dice) && state.market.dice.every(validSpec) && Array.isArray(state.market.tiles) &&
      state.market.tiles.every(key => hasOwn(powers, key)) && Array.isArray(state.market.purchased) && state.forgeHand.every(id => state.bag[id]) &&
      typeof state.market.forged === 'boolean' && Array.isArray(state.market.oven) && state.market.oven.length === 2 &&
      new Set(state.market.oven).size === 2 && state.market.oven.every(key => hasOwn(upgrades, key))));
}

export function restoreRun(old, random = Math.random) {
  if (validSave(old)) return old;
  if (old?.version === 6 || old?.version === 7) {
    const difficulty = Number.isInteger(old.difficulty) && old.difficulty >= 0 && old.difficulty <= 5 ? old.difficulty : 0;
    const comboLevels = { ...defaultComboLevels(), ...(old.comboLevels || {}) };
    const comboCounts = { ...defaultComboCounts(), ...(old.comboCounts || {}) };
    const chiselCount = Number.isInteger(old.chiselCount) && old.chiselCount >= 0 ? old.chiselCount : 0;
    const uniques = Array.isArray(old.uniques) ? old.uniques : [];
    const uniqueRack = Array.isArray(old.uniqueRack) ? old.uniqueRack : Array(3).fill(null);
    let market = old.market;
    if (old.phase === 'shop' && market) {
      const oven = Array.isArray(market.oven) && market.oven.every(k => hasOwn(upgrades, k)) && market.oven.length === 2
        ? market.oven : ovenOffers(random);
      market = { ...market, forged: Boolean(market.forged), oven };
    }
    const state = { ...old, version: 7, difficulty, comboLevels, comboCounts, chiselCount, uniques, uniqueRack, market };
    return validSave(state) ? state : null;
  }
  // Runs from before bags and bosses keep the classic bag and get their bosses now.
  if (old?.version === 5) {
    const state = { ...old, version: 6, deck: 'classic', bosses: [] };
    for (let stage = BOSS_EVERY - 1; stage <= Math.max(campaignLength - 1, (state.stage ?? 0) + 1); stage += BOSS_EVERY) ensureBoss(state, stage, random);
    return restoreRun(state, random);
  }
  if (old?.version === 4) {
    const state = { ...old, version: 5, orders: [], history: [], endless: Array.isArray(old.results) && old.results.length >= campaignLength };
    return restoreRun(state, random);
  }
  if (old?.version === 3) {
    const index = old.stage;
    const goal = index < 9 ? [46, 56, 66, 77, 87, 97, 110, 122, 133][index]
      : 144 + Math.round(103 * (1 - Math.exp(-(index - 9) / 22)));
    const legacy = { ...old, version: 4, goal, bag: Array.isArray(old.bag) ? [...old.bag] : old.bag, hand: Array.isArray(old.hand) ? [...old.hand] : old.hand };
    if (legacy.phase === 'shop' && legacy.market) legacy.market = { ...legacy.market, oven: ovenOffers(random), forged: false };
    const state = restoreRun(legacy, random);
    if (!state) return null;
    if (state.phase === 'play') {
      stockBag(state, false, random);
      if (!state.board.some(isFresh)) replenish(state, random);
    }
    return state;
  }
  if (old?.version !== 2 || ![0, 1, 2].includes(old.stage) || !Array.isArray(old.bag) || !Array.isArray(old.board) ||
      !Array.isArray(old.hand) || !Array.isArray(old.results) || !Array.isArray(old.powers)) return null;
  const state = { ...old, version: 3, cols: 3, rows: old.board.length / 3, maxTurns: 4,
    bag: old.bag.map(spec => plainDie(spec.glaze)), market: null, forgeHand: [],
    powers: old.powers.filter(key => hasOwn(powers, key)) };
  const convert = die => die ? { id: die.id, slot: die.slot, face: die.value - 1, value: die.value, stone: Boolean(die.stone), fixed: Boolean(die.stone) } : null;
  state.board = old.board.map(convert);
  state.hand = old.hand.map(convert);
  if (old.phase === 'shop' || old.phase === 'won') {
    const oldGold = state.gold;
    openShop(state, random);
    if (old.phase === 'shop') state.gold = oldGold;
  }
  return restoreRun(state, random);
}
