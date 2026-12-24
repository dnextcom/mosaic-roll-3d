// Mulberry32 with its state kept in the run, so saved games stay deterministic
export function random(run) {
  run.rng = (run.rng + 0x6d2b79f5) | 0;
  let t = run.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const pick = (run, list) => list[Math.floor(random(run) * list.length)];

export function shuffle(run, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random(run) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function pickWeighted(run, list, weight) {
  let left = random(run) * list.reduce((n, item) => n + weight(item), 0);
  return list.find((item) => (left -= weight(item)) < 0) ?? list[list.length - 1];
}
