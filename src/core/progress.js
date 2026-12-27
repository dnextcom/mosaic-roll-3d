import { BAGS, LEVELS } from './catalog.js';

const ORDER = Object.keys(BAGS);
const LAST = LEVELS.length - 1;
// Highest zero-based level playable without buying the full game; bags outside this list require payment
const FREE_TOP = { classic: 2, saffron: 0, even: 0 };

// won: the highest level beaten with each bag. Everything that is open follows from it
export function readProgress(text) {
  let saved = null;
  try { saved = JSON.parse(text); } catch { /* an unreadable save starts from scratch */ }
  const won = Object.fromEntries(Object.entries(saved?.won ?? {}).filter(([bag, level]) => BAGS[bag] && LEVELS[level]));
  return { won };
}

export const isPaidOnly = (bag, level = 0) => level > (FREE_TOP[bag] ?? -1);

export function hasEarnedBag({ won }, bag) {
  const index = ORDER.indexOf(bag);
  return index === 0 || won[ORDER[index - 1]] !== undefined;
}

export function isBagOpen(progress, bag, full = true) {
  return hasEarnedBag(progress, bag) && (full || bag in FREE_TOP);
}

export function openLevel({ won }, bag, full = true) {
  const top = Math.min(LAST, (won[bag] ?? -1) + 1);
  return full ? top : Math.min(top, FREE_TOP[bag] ?? -1);
}

export const bagBefore = (bag) => ORDER[ORDER.indexOf(bag) - 1] ?? null;

// Returns what this win has just opened in the active edition (while still saving every win for when the player upgrades)
export function recordWin(progress, bag, level, full = true) {
  const next = ORDER[ORDER.indexOf(bag) + 1];
  const hadNext = next ? isBagOpen(progress, next, full) : false;
  const prevWon = progress.won[bag] ?? -1;
  if (level > prevWon) progress.won[bag] = level;
  const nowNext = next ? isBagOpen(progress, next, full) : false;
  return {
    bag: next && !hadNext && nowNext ? next : null,
    level: level > prevWon && level < LAST && (full || !isPaidOnly(bag, level + 1)) ? level + 1 : null,
  };
}
