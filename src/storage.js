import { readProgress } from './core/progress.js';

// The number changes when older saved games no longer fit the rules
const RUN = 'biscuit.run.3';
const PROGRESS = 'biscuit.progress';

export function saveRun(run) {
  if (run && run.phase !== 'lost') localStorage.setItem(RUN, JSON.stringify(run));
  else localStorage.removeItem(RUN);
}
export function loadRun() {
  try { return JSON.parse(localStorage.getItem(RUN)); } catch { return null; }
}
export const loadProgress = () => readProgress(localStorage.getItem(PROGRESS));
export const saveProgress = (progress) => localStorage.setItem(PROGRESS, JSON.stringify(progress));
