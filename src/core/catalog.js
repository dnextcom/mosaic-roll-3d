// Every tunable number of the game lives in this file.
import { msg, t } from '../i18n.js';
import { neighbors } from './grid.js';

export const COLORS = ['cobalt', 'saffron', 'emerald', 'clay'];
// Marble, the white one, only comes in one of the bags. A multicolour die counts as all of them
export const ALL_COLORS = [...COLORS, 'marble'];
export const COLOR_NAMES = { cobalt: 'azul', saffron: 'amarillo', emerald: 'verde', clay: 'rojo', marble: 'blanco' };
export const MAX_FACE = 6;
export const FACES = {
  cobalt: [1, 2, 2, 4, 6, 6],
  saffron: [1, 2, 3, 3, 6, 6],
  emerald: [1, 1, 4, 4, 5, 6],
  clay: [2, 2, 3, 4, 5, 5],
  marble: [1, 2, 3, 4, 5, 6],
};

// Each bag opens by winning a run with the one before it. target: how much more it asks for, as they score more easily.
// last: rise of the targets in the last level, for the bag that has nothing special to make up for what it takes away
export const BAGS = {
  classic: { name: 'Bolsa del alfarero', text: 'Tres dados de cada color', colors: COLORS, last: 1.15 },
  saffron: { name: 'Bolsa amarilla', text: 'Los doce dados son amarillos: es fácil hacer líneas de un solo color', colors: ['saffron'], target: 1.2 },
  even: { name: 'Bolsa par', text: 'Los dados solo tienen 2, 4 y 6: muchas parejas, pero ninguna escalera', colors: COLORS, faces: [2, 2, 4, 4, 6, 6], target: 1.1 },
  relics: { name: 'Tres reliquias', text: 'Empiezas con tres dados únicos, y los demás son blancos', colors: ['marble'], relics: true, target: 1.2 },
};
export const BAG_SIZE = 12;

// Six levels per bag, each opened by winning the one before. Their changes add up
export const LEVELS = [
  { name: 'Barro cocido', text: 'Reglas normales' },
  { name: 'Esmalte de cobre', text: 'Los objetivos piden un 20% más. En cada ronda hay una casilla especial' },
  { name: 'Esmalte de plata', text: 'Ganas menos oro en cada ronda' },
  { name: 'Esmalte de oro', text: 'Hornear cuesta 3 de oro' },
  { name: 'Lapislázuli imperial', text: 'Los objetivos piden un 32% más. En cada ronda hay hasta dos casillas especiales' },
  { name: 'Rubí del Sultán', text: 'Solo te caben 4 azulejos y 2 dados únicos, y el horno ofrece una única receta' },
];
export const levelRules = (level = 0, bag = null) => ({
  target: (level >= 5 && BAGS[bag]?.last) || (level >= 4 ? 1.32 : level >= 1 ? 1.2 : 1),
  cells: level >= 4 ? 2 : level >= 1 ? 1 : 0,
  lean: level >= 2,
  bakePrice: level >= 3 ? 3 : 0,
  tiles: level >= 5 ? 4 : 5,
  specials: level >= 5 ? 2 : 3,
  recipes: level >= 5 ? 1 : 2,
});

// Everything that is different in a level. The fifth one replaces the targets of the second
export function levelChanges(bag, level) {
  const rise = Math.round((levelRules(level, bag).target - 1) * 100);
  return LEVELS.slice(0, level + 1)
    .filter((_, i) => (level ? i > 0 : true) && !(level >= 4 && i === 1))
    .map(({ text }) => t(text).replace(/\d+%/, `${rise}%`));
}

// Board and hand grow together so three turns can always fill the panel
export const STAGES = [
  { cols: 3, rows: 2, hand: 4 },
  { cols: 3, rows: 3, hand: 4 },
  { cols: 4, rows: 3, hand: 5 },
  { cols: 4, rows: 4, hand: 6 },
];
export const ROUNDS_PER_STAGE = 4;
export const FINAL_ROUND = 16;
export const TURNS = 3;
// Strikes per round that the chisel can reach, and what each improvement costs: the first one, and how it multiplies.
// Once it cannot be improved, one more turn per round is sold in its place
// from: first round that can be played with it
export const CHISEL = { most: 3, price: 6, growth: 3 };
export const EXTRA_TURN = { price: 20, from: 9 };
export const COMBO_OFFERS = 3;
// Dice on the table of the kiln, and how many of them are the most worked ones
export const KILN_DICE = 6;
export const KILN_WORKED = 3;

export const TARGETS = [
  45, 60, 80, 100,
  130, 160, 195, 235,
  295, 360, 435, 520,
  640, 780, 940, 1130,
];
export const ENDLESS_GROWTH = 1.3;

// Winning a round pays more every few rounds. From the third level on, everything pays less
export const GOLD = { round: 10, growth: 6, boss: 4 };
export const LEAN_GOLD = { round: 7, growth: 4, boss: 2 };

// kind: 'points' adds to points, 'mult' adds to the multiplier. size: dice in a row that it needs
export const COMBOS = {
  line: { name: 'Línea llena', text: 'Una fila o una columna llena', kind: 'points', base: 3, step: 2, price: 5 },
  pair: { name: 'Pareja', text: 'Dos números iguales juntos', kind: 'points', base: 6, step: 3, price: 5 },
  trio: { name: 'Trío', text: 'Tres números iguales seguidos', kind: 'points', base: 12, step: 5, price: 7 },
  quartet: { name: 'Cuarteto', text: 'Cuatro números iguales seguidos', kind: 'points', base: 23, step: 8, price: 9, size: 4 },
  straight: { name: 'Escalera', text: 'Tres números seguidos y en orden, como 2, 3 y 4', kind: 'points', base: 10, step: 5, price: 6 },
  longStraight: { name: 'Escalera larga', text: 'Cuatro números seguidos y en orden', kind: 'points', base: 17, step: 7, price: 8, size: 4 },
  mono: { name: 'Monocolor', text: 'Una línea llena de un solo color', kind: 'mult', base: 0.4, step: 0.15, price: 7 },
  rainbow: { name: 'Colores distintos', text: 'Una línea llena, con todos los colores distintos', kind: 'mult', base: 0.25, step: 0.1, price: 6 },
  panel: { name: 'Panel completo', text: 'Todo el tablero lleno', kind: 'points', base: 10, step: 6, price: 8 },
};
export const NUMBER_COMBOS = ['pair', 'trio', 'quartet', 'straight', 'longStraight'];
// The multiplier is told as a percentage: 0.34 more is a 34% extra
export const percent = (mult) => `${Math.round(mult * 100)}%`;
export const comboText = (id, value) => (COMBOS[id].kind === 'mult' ? `+${percent(value)}` : `+${value}`);
// With its unit, for sentences
export const comboGain = (id, value) => (COMBOS[id].kind === 'mult' ? msg`${percent(value)} extra` : msg`+${value} puntos`);
export const comboValue = (id, level = 1) => COMBOS[id].base + COMBOS[id].step * (level - 1);
export const comboPrice = (id, level) => COMBOS[id].price + 2 * (level - 1);
// First round with a board long enough for the combo
export const comboRound = (id) => 1 + ROUNDS_PER_STAGE * STAGES.findIndex((s) => Math.max(s.cols, s.rows) >= (COMBOS[id].size ?? 0));

// numeric: false for the ones whose face is not a number for combos
export const SPECIALS = {
  bud: { name: 'Brote', text: 'Al puntuar deja una copia gris en el hueco que tenga a cada lado. +3 puntos por copia', faces: [1, 1, 2, 2, 3, 3] },
  matrix: { name: 'Matriz', text: 'Todos los dados de su fila pasan a tener su número', faces: [1, 2, 2, 3, 3, 4] },
  glass: { name: 'Vitral', text: 'Los dados que están en diagonal con él pasan a ser de todos los colores', faces: [1, 2, 3, 4, 5, 6] },
  twin: { name: 'Gemelos', text: 'Vale por dos dados: uno con su número y otro con el siguiente', faces: [1, 1, 2, 2, 3, 4] },
  steps: { name: 'Peldaño', text: 'Los dados de su columna cambian de número para formar una escalera', faces: [2, 2, 3, 3, 4, 4] },
  kiln: { name: 'Ascua', text: 'Los dados grises pegados a él vuelven a puntuar en esta jugada', faces: [1, 2, 2, 3, 3, 4] },
  compass: { name: 'Rosa de los vientos', text: '10% extra por cada dado pegado a él', faces: [1, 2, 3, 3, 4, 5] },
  invert: { name: 'Reverso', text: 'Da la vuelta a los dados pegados a él: el 1 pasa a 6, el 2 a 5 y el 3 a 4. +3 puntos por cada uno', faces: [1, 2, 3, 4, 5, 6] },
  bridge: { name: 'Puente', text: 'Colócalo entre dos números iguales: copia su número y da +20 puntos', faces: [1, 2, 3, 4, 5, 6] },
  imprint: { name: 'Impronta', text: 'Desaparece y convierte su casilla en especial hasta que crece el tablero', numeric: false, faces: ['fragile', 'double', 'gold', 'glaze:cobalt', 'glaze:saffron', 'glaze:emerald'] },
  colossus: { name: 'Coloso', text: 'Da muchos puntos, pero no sirve para combos de números', numeric: false, faces: [15, 20, 25, 30, 35, 45] },
  mult: { name: 'Áureo', text: 'No suma puntos: sube la jugada el porcentaje de su cara', numeric: false, faces: [15, 20, 25, 30, 35, 50] },
  pick: { name: 'Pico', text: 'Rompe los dados grises hacia donde apuntan sus flechas. +15 puntos por cada uno', numeric: false, faces: ['left', 'right', 'up', 'down', 'cross', 'row'] },
  merchant: { name: 'Mercader', text: 'Da tanto oro como marca su cara', numeric: false, faces: [1, 2, 2, 3, 3, 4] },
  brush: { name: 'Brocha', text: 'Pinta los dados de su fila o de su columna del color de su cara', numeric: false, faces: ['row:cobalt', 'row:saffron', 'row:emerald', 'row:clay', 'row:all', 'col:all'] },
};
export const SPECIAL_PRICE = 12;

export const RECIPES = {
  double: { name: 'Puntos dobles', text: 'El número de este dado suma el doble de puntos' },
  gild: { name: 'Dado de oro', text: 'Ganas 3 de oro cada vez que puntúas con él' },
  wild: { name: 'Comodín', text: 'Tres de sus caras sirven como cualquier número en los combos. Si lo repites, las seis' },
  dye: { name: 'Otro color', text: 'El dado cuenta también como otro color, además del suyo. Si lo repites, cuenta como todos' },
  raise: { name: 'Subir 3', text: 'Todas sus caras suben 3 números, sin pasar de 6' },
  lower: { name: 'Bajar 3', text: 'Todas sus caras bajan 3 números, sin bajar de 1' },
  eternal: { name: 'Siempre vivo', text: 'Nunca se vuelve gris: se queda en el tablero y puntúa en todos los turnos de la ronda' },
  numberEcho: { name: 'Eco numérico', text: 'Las parejas, tríos y escaleras que haga puntúan dos veces en esa misma jugada' },
  colorEcho: { name: 'Eco cromático', text: 'Los combos de color que haga cuentan dos veces en esa misma jugada' },
};
export const GILD_GOLD = 3;
export const CARVE = 3;

export const CELLS = {
  fragile: { name: 'Arena blanda', text: 'El dado que pongas aquí desaparece al puntuar y deja el hueco libre' },
  double: { name: 'Bisel dorado', text: 'El número del dado que pongas aquí suma el doble de puntos' },
  gold: { name: 'Pan de oro', text: 'Ganas 2 de oro cada vez que puntúas con un dado aquí' },
  glaze: { name: 'Poza de esmalte', text: 'El dado que pongas aquí cambia de color' },
};

// One round in four has a boss, with a rule that changes it. ease lowers the target of the ones that take the most away.
// avoid: bags where that rule means nothing, or everything. from: first round it can appear in
export const BOSSES = {
  broken: { name: 'La grieta', text: 'En cada turno se rompe un hueco del tablero' },
  dull: { name: 'La cal', text: 'Los combos de color no dan nada', ease: 0.85 },
  stuck: { name: 'El cincel mellado', text: 'No puedes usar el cincel', ease: 0.9 },
  short: { name: 'El reloj de arena', text: 'Tienes un turno menos', ease: 0.8 },
  noPairs: { name: 'Los solitarios', text: 'Las parejas no puntúan', ease: 0.8 },
  eclipse: { name: 'El eclipse', text: 'Los dados {color} no suman, como si fueran grises', general: 'Los dados de un color no suman, como si fueran grises', avoid: ['saffron', 'relics'], ease: 0.95 },
  few: { name: 'La mano corta', text: 'Te dan un dado menos en cada turno', ease: 0.8 },
  balance: { name: 'La balanza', text: 'Los números impares no suman puntos', avoid: ['even'] },
  slumber: { name: 'El sueño del sultán', text: 'En cada turno, dos de tus azulejos no funcionan', from: 8, ease: 0.85 },
  toll: { name: 'El peaje', text: 'Pagas 1 de oro por cada dado que juegas' },
};
const PLURALS = { cobalt: 'azules', saffron: 'amarillos', emerald: 'verdes', clay: 'rojos' };
export const bossText = (id, color) => (color || !BOSSES[id].general ? t(BOSSES[id].text).replace('{color}', t(PLURALS[color])) : t(BOSSES[id].general));

export const RARITY = {
  common: { name: 'Común', weight: 45, tone: '#b9ab92' },
  uncommon: { name: 'Poco común', weight: 30, tone: '#4f9a45' },
  rare: { name: 'Raro', weight: 16, tone: '#3b78d0' },
  epic: { name: 'Épico', weight: 6, tone: '#a04bb0' },
  legendary: { name: 'Legendario', weight: 3, tone: '#e8a521' },
};

// ---- Azulejos ----

const sum = (list, f) => list.reduce((n, item) => n + f(item), 0);
const give = (points, mult) => (points || mult ? { points, mult } : null);
const times = (n) => (n === 1 ? null : { times: n });
// Combos repeated by an echo count again for what is paid per combo, but are not a second combo
const played = (x, ids, test = () => true) => x.combos.filter((c) => ids.includes(c.id) && !c.echo && test(c)).length;
const applied = (x, ids, test = () => true) => x.combos.filter((c) => ids.includes(c.id) && test(c)).length;
const active = (x) => x.cells.filter((d) => d && !d.grey);
const holds = (d) => (d.extra === undefined ? 1 : 2);
const numbers = (x, test) => sum(active(x), (d) => (d.numeric ? [d.value, d.extra].filter((v) => v !== undefined && test(v)).length : 0));
const painted = (x, color) => active(x).filter((d) => d.colors.includes(color));
const STRAIGHTS = ['straight', 'longStraight'];

function squaresOfAces({ cols, rows, cells }) {
  let found = 0;
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const at = y * cols + x;
      const block = [at, at + 1, at + cols, at + cols + 1].map((i) => cells[i]);
      if (block.every((d) => d?.numeric && (d.value === 1 || d.extra === 1)) && block.some((d) => d.fresh)) found++;
    }
  }
  return found;
}

// score(x) returns what the tile adds this turn, or null. rules change the game while the tile is owned
export const TILES = {
  chisel: { name: 'Segundo cincel', text: 'Un golpe de cincel más en cada ronda', rarity: 'common', price: 4, rules: { chisel: 1 } },
  midas: { name: 'Cincel de oro', text: 'Cada golpe de cincel da 2 de oro, y +6 puntos en cada turno hasta acabar la ronda', rarity: 'common', price: 4, rules: { chiselGold: 2 }, score: (x) => give(6 * x.chiselled) },
  aces: { name: 'Los unos', text: '+5 puntos por cada 1 que puntúe', rarity: 'common', price: 4, score: (x) => give(5 * numbers(x, (v) => v === 1)) },
  sixes: { name: 'Los seises', text: '+4 puntos por cada 6 que puntúe', rarity: 'common', price: 4, score: (x) => give(4 * numbers(x, (v) => v === 6)) },
  fourfold: { name: 'Cuatro de golpe', text: '+20 puntos si colocas 4 dados o más en el turno', rarity: 'common', price: 4, score: (x) => (x.fresh >= 4 ? give(20) : null) },
  lowRelief: { name: 'Números bajos', text: '10% extra por cada 1, 2 o 3 que puntúe', rarity: 'uncommon', price: 5, score: (x) => give(0, 0.1 * numbers(x, (v) => v <= 3)) },
  colonnade: { name: 'Columnata', text: '+12 puntos por cada pareja, trío o escalera en vertical', rarity: 'uncommon', price: 5, score: (x) => give(12 * applied(x, NUMBER_COMBOS, (c) => c.line[0] === 'c')) },
  acanthus: { name: 'Escalinata', text: '+18 puntos por cada escalera', rarity: 'uncommon', price: 5, rules: { straightBonus: 18 }, score: (x) => give(18 * applied(x, STRAIGHTS)) },
  doublePair: { name: 'Dos parejas', text: '+20 puntos si haces dos parejas en el turno, y +10 por cada pareja más', rarity: 'uncommon', price: 5, score: (x) => {
    const pairs = played(x, ['pair']);
    return pairs > 1 ? give(10 * pairs) : null;
  } },
  corners: { name: 'Las esquinas', text: '+10 puntos por cada dado en una esquina del tablero', rarity: 'uncommon', price: 5, score: (x) => {
    const last = x.cols * x.rows - 1;
    const n = [0, x.cols - 1, last - x.cols + 1, last].filter((i) => x.cells[i] && !x.cells[i].grey).length;
    return give(10 * n);
  } },
  glazedSteps: { name: 'Escalera vidriada', text: '15% extra por cada escalera', rarity: 'uncommon', price: 5, score: (x) => give(0, 0.15 * played(x, STRAIGHTS)) },
  saffron: { name: 'Sol amarillo', text: '+4 puntos por cada dado amarillo. Con tres o más, también 2 de oro', rarity: 'rare', price: 6, score: (x) => {
    const dice = painted(x, 'saffron');
    return dice.length ? { points: 4 * sum(dice, holds), gold: dice.length >= 3 ? 2 : 0 } : null;
  } },
  emerald: { name: 'Jardín verde', text: '15% extra por cada dado verde', rarity: 'rare', price: 6, score: (x) => give(0, 0.15 * sum(painted(x, 'emerald'), holds)) },
  terracotta: { name: 'Estrella roja', text: '+6 puntos por cada dado rojo, o +14 si está pegado a uno gris', rarity: 'rare', price: 6, score: (x) => {
    const dice = painted(x, 'clay');
    const beside = dice.filter((d) => neighbors(x, d.cell).some((i) => x.cells[i]?.grey));
    return give(6 * sum(dice, holds) + 8 * sum(beside, holds));
  } },
  frieze: { name: 'Un solo color', text: '25% extra por cada línea de un solo color', rarity: 'rare', price: 6, score: (x) => give(0, 0.25 * applied(x, ['mono'])) },
  prism: { name: 'Arcoíris', text: '15% extra por cada línea con todos los colores distintos', rarity: 'rare', price: 6, score: (x) => give(0, 0.15 * applied(x, ['rainbow'])) },
  patience: { name: 'Paciencia', text: '+1 de oro por cada turno que te sobre al superar la ronda', rarity: 'rare', price: 6, rules: { patience: 1 } },
  lattice: { name: 'Tres seguidos', text: 'Los combos de color valen con tres dados seguidos, sin llenar la línea', rarity: 'rare', price: 7, rules: { lattice: true } },
  mortar: { name: 'Grietas de oro', text: 'Los dados grises que ayudan a una pareja, trío o escalera suman el doble de su número', rarity: 'epic', price: 8, score: (x) => {
    const mended = new Set(x.combos.filter((c) => NUMBER_COMBOS.includes(c.id)).flatMap((c) => c.cells).filter((i) => x.cells[i].grey));
    return give(2 * sum([...mended], (i) => x.cells[i].value));
  } },
  basalt: { name: 'Piedra gris', text: '8% extra por cada dado gris del tablero', rarity: 'epic', price: 8, score: (x) => give(0, 0.08 * x.cells.filter((d) => d?.grey).length) },
  livingGlaze: { name: 'Esmalte vivo', text: 'Una línea con un dado gris también puede hacer combo de color', rarity: 'epic', price: 9, rules: { livingGlaze: true } },
  symmetry: { name: 'Parejas gemelas', text: '45% extra si haces dos parejas en el turno, y 15% más por cada otra', rarity: 'epic', price: 9, score: (x) => {
    const pairs = played(x, ['pair']);
    return pairs > 1 ? give(0, 0.15 + 0.15 * pairs) : null;
  } },
  chiselDust: { name: 'Polvo de cincel', text: '22% extra por cada golpe de cincel, hasta acabar la ronda', rarity: 'epic', price: 8, score: (x) => give(0, 0.22 * x.chiselled) },
  aceSquare: { name: 'Cuadro de unos', text: 'Cada cuadrado de cuatro unos sube toda la jugada un 75%', rarity: 'epic', price: 8, score: (x) => times(1.75 ** squaresOfAces(x)) },
  alhambra: { name: 'La Alhambra', text: 'Con el tablero lleno, toda la jugada sube un 75%', rarity: 'legendary', price: 11, score: (x) => times(x.panel ? 1.75 : 1) },
  filigree: { name: 'Uno, dos y tres', text: 'Si en el tablero solo hay 1, 2 y 3, toda la jugada vale el doble', rarity: 'legendary', price: 10, score: (x) => times(x.cells.every((d) => !d || [d.value, d.extra ?? 1].every((v) => v >= 1 && v <= 3)) ? 2 : 1) },
  stainedGlass: { name: 'Vidriera', text: 'Tu dado nuevo con el número más alto cuenta como todos los colores. 20% extra por cada combo de color que haga', rarity: 'legendary', price: 12, rules: { stained: true }, score: (x) => give(0, 0.2 * played(x, ['mono', 'rainbow'], (c) => c.cells.includes(x.stained))) },
  nasridStar: { name: 'Estrella nazarí', text: 'Con un combo de números y otro de color en el mismo turno, toda la jugada sube un 30%', rarity: 'legendary', price: 12, score: (x) => times(played(x, NUMBER_COMBOS) && played(x, ['mono', 'rainbow']) ? 1.3 : 1) },
};

export function tileRules(tiles = []) {
  return Object.assign({}, ...tiles.map((t) => TILES[t.id].rules));
}
