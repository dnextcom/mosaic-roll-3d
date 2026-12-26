import { createRun } from './run.js';
import { shuffle } from './rng.js';

// The first round of a new player is a normal one with the dice already thrown, so that
// everything there is to learn comes up in its turn. Following the steps wins it
const HANDS = {
  1: [['cobalt', 6], ['cobalt', 6], ['cobalt', 2], ['clay', 4]],
  2: [['emerald', 4], ['saffron', 6], ['clay', 5], ['emerald', 1]],
};

const fresh = (run, cell) => Boolean(run.board.cells[cell] && !run.board.cells[cell].used);
// die: which one of the hand has to go to the cell
const STEPS = [
  { id: 'drag', turn: 1, die: 0, cell: 3, text: 'Arrastra este dado a la casilla iluminada' },
  { id: 'pair', turn: 1, die: 1, cell: 4, text: 'Pon el otro 6 a su lado. Dos iguales juntos son una pareja' },
  { id: 'colour', turn: 1, die: 2, cell: 5, text: 'Ahora el 2. Una fila de un solo color multiplica' },
  { id: 'score', turn: 1, text: 'Cada dado suma su número y los combos añaden más. Toca Puntuar' },
  { id: 'chisel', turn: 2, cell: 5, text: 'Los dados usados se quedan grises. Toca el 2 dos veces: el cincel lo rompe' },
  { id: 'trio', turn: 2, die: 1, cell: 5, text: 'Pon ahí el 6. Los grises ya no suman, pero su número aún vale: es un trío' },
  { id: 'goal', turn: 2, text: 'Con esto llegas al objetivo de la ronda. Toca Puntuar' },
];
export const LESSON_TEXTS = STEPS.map((s) => s.text);
const isDone = (run, { die, cell, id }) => {
  if (die !== undefined) return fresh(run, cell);
  return id === 'chisel' && !run.board.cells[cell]?.used;
};

export function createLesson(seed) {
  const run = createRun(seed);
  run.lesson = true;
  dealLesson(run);
  return run;
}

// Changes the dice that have just been dealt for the ones of the lesson
export function dealLesson(run) {
  const hand = HANDS[run.turn];
  if (!run.lesson || run.phase !== 'play' || !hand) return;
  const placed = new Set(run.board.cells.filter(Boolean).map((c) => c.uid));
  const free = run.bag.filter((d) => !placed.has(d.uid));
  run.hand = hand.map(([color, value]) => {
    const [die] = free.splice(free.findIndex((d) => d.colors[0] === color), 1);
    return { ...structuredClone(die), face: die.faces.indexOf(value), value, used: false };
  });
  run.pile = shuffle(run, free.map((d) => d.uid));
}

export function endLesson(run) { delete run.lesson; }

// What there is to do now, which depends only on how the board is
export function lessonStep(run) {
  if (!run.lesson || run.phase !== 'play') return null;
  const step = STEPS.find((s) => s.turn === run.turn && !isDone(run, s));
  if (!step) return null;
  const { id, die, cell, text } = step;
  return { id, text, cell, uid: run.hand[die]?.uid };
}

export function allows(run, action, ...args) {
  const step = lessonStep(run);
  if (!step) return true;
  if (action === 'place') return step.uid !== undefined && step.uid === args[0] && step.cell === args[1];
  if (action === 'chisel') return step.id === 'chisel' && step.cell === args[0];
  return action === 'score' && step.cell === undefined;
}
