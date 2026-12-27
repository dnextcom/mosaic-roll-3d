import { readProgress } from './core/progress.js';

const RUN = 'bescuit.run';
const PROGRESS = 'bescuit.progress';
const SEEN = 'bescuit.seen';
const QUALITY = 'bescuit.quality';
const LANGUAGE = 'bescuit.language';
// The game had another name for a while, and fewer things to remember about a run
const OLD_RUN = 'biscuit.run.3';
const OLD_PROGRESS = 'biscuit.progress';
const ADDED = { bossColor: null, nextColor: null, pastBosses: [], asleep: [], marks: {}, special: null };

export function saveRun(run) {
  if (run && run.phase !== 'lost') localStorage.setItem(RUN, JSON.stringify(run));
  else localStorage.removeItem(RUN);
  localStorage.removeItem(OLD_RUN);
}
export function loadRun() {
  try {
    const run = JSON.parse(localStorage.getItem(RUN) ?? localStorage.getItem(OLD_RUN));
    return run && { ...structuredClone(ADDED), ...run };
  } catch { return null; }
}

export const loadProgress = () => readProgress(localStorage.getItem(PROGRESS) ?? localStorage.getItem(OLD_PROGRESS));
export const saveProgress = (progress) => localStorage.setItem(PROGRESS, JSON.stringify(progress));

// Null means that the game finds it out, here and in the quality
export const loadLanguage = () => localStorage.getItem(LANGUAGE);
export function saveLanguage(id) {
  if (id === null) localStorage.removeItem(LANGUAGE);
  else localStorage.setItem(LANGUAGE, id);
}
export function loadQuality() {
  const level = localStorage.getItem(QUALITY);
  if (level === null) return null;
  const parsed = Number(level);
  if (!Number.isFinite(parsed)) return null;
  // Previous versions stored levels 0..4; map 0 -> battery saver, 1..4 -> standard
  return parsed <= 0 ? 0 : 1;
}
export function saveQuality(level) {
  if (level === null) localStorage.removeItem(QUALITY);
  else localStorage.setItem(QUALITY, String(level));
}

// What has already been explained
const seen = () => (localStorage.getItem(SEEN) ?? '').split(' ').filter(Boolean);
export const isSeen = (what) => seen().includes(what);
export const markSeen = (what) => { if (!isSeen(what)) localStorage.setItem(SEEN, [...seen(), what].join(' ')); };
