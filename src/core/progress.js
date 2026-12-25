import { BAGS, LEVELS } from './catalog.js';

const ORDER = Object.keys(BAGS);
const LAST = LEVELS.length - 1;

// won: the highest level beaten with each bag. Everything that is open follows from it
export function readProgress(text) {
  let saved = null;
  try { saved = JSON.parse(text); } catch { /* an unreadable save starts from scratch */ }
  const won = Object.fromEntries(Object.entries(saved?.won ?? {}).filter(([bag, level]) => BAGS[bag] && LEVELS[level]));
  return { won };
}

export function isBagOpen({ won }, bag) {
  const index = ORDER.indexOf(bag);
  return index === 0 || won[ORDER[index - 1]] !== undefined;
}

export const openLevel = ({ won }, bag) => Math.min(LAST, (won[bag] ?? -1) + 1);
export const bagBefore = (bag) => ORDER[ORDER.indexOf(bag) - 1] ?? null;

// Returns what this win has just opened
export function recordWin(progress, bag, level) {
  const next = ORDER[ORDER.indexOf(bag) + 1];
  const opened = { bag: next && !isBagOpen(progress, next) ? next : null, level: null };
  if (level > (progress.won[bag] ?? -1)) {
    progress.won[bag] = level;
    if (level < LAST) opened.level = level + 1;
  }
  return opened;
}
