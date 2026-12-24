// Every tunable number of the game lives in this file.

export const COLORS = ['cobalt', 'clay', 'olive', 'saffron'];
export const MAX_FACE = 6;
export const STOKE = 2;

// Board and hand grow together so three turns can always fill the panel
export const STAGES = [
  { cols: 3, rows: 2, hand: 4 },
  { cols: 3, rows: 3, hand: 4 },
  { cols: 4, rows: 3, hand: 5 },
  { cols: 4, rows: 4, hand: 6 },
  { cols: 5, rows: 4, hand: 7 },
];
export const ROUNDS_PER_STAGE = 4;
export const FINAL_ROUND = 16;
export const TURNS = 3;
export const TILE_SLOTS = 5;
export const SPECIAL_SLOTS = 3;
export const COMBO_OFFERS = 3;

export const TARGETS = [
  60, 85, 115, 140,
  280, 330, 380, 400,
  620, 730, 850, 980,
  1500, 1800, 2100, 2400,
];
export const ENDLESS_GROWTH = 1.4;

export const GOLD = { start: 4, round: 5, boss: 8 };

// kind: 'points' adds to points, 'mult' adds to the multiplier
export const COMBOS = {
  line: { name: 'Línea llena', kind: 'points', base: 3, step: 2 },
  pair: { name: 'Pareja', kind: 'points', base: 6, step: 5 },
  trio: { name: 'Trío', kind: 'points', base: 12, step: 14 },
  straight: { name: 'Escalera', kind: 'points', base: 10, step: 8 },
  mono: { name: 'Monocolor', kind: 'mult', base: 0.4, step: 0.25 },
  rainbow: { name: 'Colores distintos', kind: 'mult', base: 0.25, step: 0.08 },
  panel: { name: 'Panel completo', kind: 'points', base: 10, step: 12 },
  twoPair: { name: 'Doble pareja', kind: 'points', base: 16, step: 14, size: 4 },
  longStraight: { name: 'Escalera larga', kind: 'points', base: 24, step: 20, size: 4 },
  poker: { name: 'Cuarteto', kind: 'points', base: 32, step: 34, size: 4 },
  full: { name: 'Full', kind: 'points', base: 28, step: 20, size: 5 },
  five: { name: 'Quinteto', kind: 'points', base: 60, step: 35, size: 5 },
};
export const comboValue = (id, level = 1) => COMBOS[id].base + COMBOS[id].step * (level - 1);
export const comboPrice = (level) => 3 + 2 * (level - 1);
// First round with a board long enough for the combo
export const comboRound = (id) => 1 + ROUNDS_PER_STAGE * STAGES.findIndex((s) => Math.max(s.cols, s.rows) >= (COMBOS[id].size ?? 0));

export const SPECIALS = {
  mirror: { name: 'Espejo', text: 'Copia al vecino que elijas', price: 6 },
  glass: { name: 'Vidriera', text: 'Es de todos los colores', price: 7 },
  tide: { name: 'Marea', text: 'Reactiva los grises de su fila', price: 8 },
  volcano: { name: 'Volcán', text: 'Rompe a sus vecinos y suma ×3 su valor', price: 10 },
  sun: { name: 'Sol', text: 'Dobla su fila y su columna', price: 9 },
  wild: { name: 'Comodín', text: 'Toma el mejor número', price: 8 },
};

// ease lowers the target of the special rounds that take the most away
export const BOSSES = {
  broken: { name: 'Hueco roto', text: 'Un hueco no se puede usar' },
  dull: { name: 'Sin color', text: 'El color no puntúa', ease: 0.7 },
  stuck: { name: 'Sin cincel', text: 'No puedes usar el cincel', ease: 0.85 },
  short: { name: 'Dos turnos', text: 'Hay un turno menos', ease: 0.65 },
  noPairs: { name: 'Sin parejas', text: 'La pareja no puntúa', ease: 0.95 },
};

export const RARITY = {
  common: { weight: 60, price: 5 },
  rare: { weight: 30, price: 7 },
  epic: { weight: 10, price: 10 },
};

const count = (x, ...ids) => x.combos.filter((c) => ids.includes(c.id)).length;
const fresh = (x, test) => x.fresh.filter(test).length;
const add = (n) => (n ? { points: n } : null);
const mult = (n) => (n ? { mult: n } : null);
const times = (on, n) => (on ? { times: n } : null);
const byColor = (color) => (x) => add(10 * fresh(x, (d) => d.colors.includes(color)));

// score(x, tile) returns what the tile contributes this turn, or null
export const TILES = {
  twins: { name: 'Gemelas', text: '+0,2× por pareja', rarity: 'common', score: (x) => mult(0.2 * count(x, 'pair', 'twoPair', 'full')) },
  graces: { name: 'Tres Gracias', text: '+0,5× por trío', rarity: 'common', score: (x) => mult(0.5 * count(x, 'trio', 'full')) },
  stairs: { name: 'Escalinata', text: '+0,3× por escalera', rarity: 'common', score: (x) => mult(0.3 * count(x, 'straight', 'longStraight')) },
  cobalt: { name: 'Cobalto', text: '+10 por dado azul', rarity: 'common', score: byColor('cobalt') },
  clay: { name: 'Terracota', text: '+10 por dado rojo', rarity: 'common', score: byColor('clay') },
  olive: { name: 'Olivar', text: '+10 por dado verde', rarity: 'common', score: byColor('olive') },
  saffron: { name: 'Azafrán', text: '+10 por dado amarillo', rarity: 'common', score: byColor('saffron') },
  evens: { name: 'Pares', text: '+6 por dado par', rarity: 'common', score: (x) => add(6 * fresh(x, (d) => d.value % 2 === 0)) },
  odds: { name: 'Impares', text: '+6 por dado impar', rarity: 'common', score: (x) => add(6 * fresh(x, (d) => d.value % 2 === 1)) },
  humble: { name: 'Humildes', text: '+10 por cada 1 o 2', rarity: 'common', score: (x) => add(10 * fresh(x, (d) => d.value <= 2)) },
  dawn: { name: 'Alba', text: '+40 en el primer turno', rarity: 'common', score: (x) => add(x.turn === 1 ? 40 : 0) },
  gaps: { name: 'Huecos', text: '+7 por hueco vacío', rarity: 'common', score: (x) => add(7 * x.empty) },
  ruins: { name: 'Ruinas', text: '+5 por dado gris', rarity: 'common', score: (x) => add(5 * x.grey) },
  purse: { name: 'Hucha', text: '+1 oro por turno sin usar', rarity: 'common', gold: (run) => run.maxTurns - run.turn },
  amphora: { name: 'Ánfora', text: '+1 oro por cada 2 que tengas, hasta 3', rarity: 'common', gold: (run) => Math.min(3, Math.floor(run.gold / 2)) },
  ember: { name: 'Brasa', text: 'El horno cuesta 2 menos', rarity: 'common', rules: { kilnDiscount: 2 } },
  sixes: { name: 'Seises', text: '+0,3× por cada 6', rarity: 'common', score: (x) => mult(0.3 * fresh(x, (d) => d.value === 6)) },
  horizon: { name: 'Horizonte', text: '+0,25× por fila llena', rarity: 'rare', score: (x) => mult(0.25 * x.combos.filter((c) => c.id === 'line' && c.line[0] === 'r').length) },
  columns: { name: 'Columnata', text: '+0,25× por columna llena', rarity: 'rare', score: (x) => mult(0.25 * x.combos.filter((c) => c.id === 'line' && c.line[0] === 'c').length) },
  merchant: { name: 'Mercader', text: '+3 por oro que tengas, hasta 45', rarity: 'rare', score: (x) => add(Math.min(45, 3 * x.gold)) },
  leap: { name: 'Salto', text: 'Las escaleras pueden saltarse un número', rarity: 'common', rules: { gap: true } },
  wheel: { name: 'Noria', text: 'El 6 y el 1 van seguidos', rarity: 'common', rules: { wrap: true } },
  breeze: { name: 'Levante', text: 'Vuelve a tirar la mano una vez por turno', rarity: 'common', rules: { reroll: 1 } },
  mosaic: { name: 'Mosaico', text: 'Gana +1 por cada línea llena', rarity: 'rare', grows: 'points', score: (x, t) => add(t.n), onScore: (x, t) => { t.n += count(x, 'line'); } },
  mason: { name: 'Cantero', text: 'Gana +0,1× al usar el cincel', rarity: 'rare', grows: 'mult', score: (x, t) => mult(t.n), onChisel: (t) => { t.n += 0.1; } },
  solera: { name: 'Solera', text: 'Gana +0,1× por ronda', rarity: 'rare', grows: 'mult', score: (x, t) => mult(t.n), onRound: (t) => { t.n += 0.1; } },
  dusk: { name: 'Ocaso', text: '×1,5 en el último turno', rarity: 'rare', score: (x) => times(x.turn === x.maxTurns, 1.5) },
  courtyard: { name: 'Patio', text: '×1,5 con panel completo', rarity: 'epic', score: (x) => times(x.panel, 1.5) },
  enamel: { name: 'Esmalte', text: '×1,6 si hay monocolor', rarity: 'epic', score: (x) => times(count(x, 'mono'), 1.6) },
  harlequin: { name: 'Arlequín', text: '×1,35 si hay colores distintos', rarity: 'epic', score: (x) => times(count(x, 'rainbow'), 1.35) },
  beacon: { name: 'Faro', text: '×1,8 al jugar un dado especial', rarity: 'epic', score: (x) => times(fresh(x, (d) => d.special), 1.8) },
  echo: { name: 'Eco', text: 'Repite el azulejo de su izquierda', rarity: 'epic' },
};

export function tileRules(tiles = []) {
  return Object.assign({}, ...tiles.map((t) => TILES[t.id].rules));
}
