import { chisel, pickUp, place, preview, reroll, turnMirror } from '../core/run.js';
import { random, shuffle } from '../core/rng.js';
import { Scorer, pieceOf } from './fast.js';

const WIN = 1e7;
export const GOOD = {
  width: 3, polish: 2, exhaustive: 1200, future: 0.6, holdSpecial: 0.15, holdChisel: 0.12, rollouts: 0, candidates: 4,
};

export const boardPieces = (run) => run.board.cells.map((c) => c && pieceOf(c, !c.used));
export const handPieces = (run) => [
  ...run.hand.map((d) => pieceOf(d, true)),
  ...run.specials.filter((s) => !s.used).map((s) => pieceOf(s, true)),
];
export const newMemory = () => ({ points: 25, mult: 1.3, turns: [] });

function arrangements(dice, cells) {
  let total = 0; let ways = 1;
  for (let k = 0; k <= Math.min(dice, cells); k++) {
    total += ways;
    ways = (ways * (dice - k) * (cells - k)) / (k + 1);
  }
  return total;
}

// One turn to solve: base greys, dice to place and chisel charges. A die may land on a grey, spending a charge.
export class Turn {
  constructor({ scorer, base, dice, charges, need, settings }) {
    Object.assign(this, { scorer, base, dice, charges, need, settings });
    this.lastTurn = scorer.turn >= scorer.maxTurns;
    this.cells = [...base];
    this.at = dice.map(() => -1);
    this.used = 0;
    this.spots = scorer.layout.open.filter((i) => !base[i] || charges > 0);
    this.scale = scorer.typical ? scorer.typical.points * scorer.typical.mult : 0;
    this.found = new Map();
    this.best = { value: -Infinity, at: [...this.at] };
    this.count = 0;
  }

  value() {
    this.count++;
    const { scorer, settings, dice, at } = this;
    const total = scorer.score(this.cells);
    let value = total >= this.need ? WIN + total : total;
    if (total < this.need && !this.lastTurn && settings.future) {
      value += settings.future * scorer.forecast(this.cells) - this.used * settings.holdChisel * this.scale;
      for (let d = 0; d < dice.length; d++) if (at[d] >= 0 && dice[d].sp) value -= settings.holdSpecial * this.scale;
    }
    if (value > this.best.value) this.best = { value, at: [...at] };
    return value;
  }

  put(d, cell) {
    const from = this.at[d];
    if (from >= 0) {
      this.cells[from] = this.base[from];
      if (this.base[from]) this.used--;
    }
    this.at[d] = cell;
    if (cell >= 0) {
      this.cells[cell] = this.dice[d];
      if (this.base[cell]) this.used++;
    }
  }

  load(at) {
    for (let d = 0; d < at.length; d++) this.put(d, -1);
    for (let d = 0; d < at.length; d++) if (at[d] >= 0) this.put(d, at[d]);
  }

  free(cell) { return this.cells[cell] === this.base[cell]; }

  all(d = 0) {
    if (d === this.dice.length) { this.keep(this.value()); return; }
    this.all(d + 1);
    for (const cell of this.spots) {
      if (!this.free(cell) || (this.base[cell] && this.used >= this.charges)) continue;
      this.put(d, cell);
      this.all(d + 1);
      this.put(d, -1);
    }
  }

  keep(value) {
    if (this.settings.rollouts && this.found.size < 4000) this.found.set(this.at.join(), value);
  }

  beam(width) {
    let states = [[...this.at]];
    const tops = [];
    this.load(states[0]);
    this.value();
    for (let depth = 0; depth < this.dice.length; depth++) {
      const next = new Map();
      for (const state of states) {
        this.load(state);
        for (let d = 0; d < this.dice.length; d++) {
          if (state[d] >= 0) continue;
          for (const cell of this.spots) {
            if (!this.free(cell) || (this.base[cell] && this.used >= this.charges)) continue;
            this.put(d, cell);
            const key = this.at.join();
            if (!next.has(key)) next.set(key, { value: this.value(), at: [...this.at] });
            this.put(d, -1);
          }
        }
      }
      if (!next.size) break;
      const ranked = [...next.values()].sort((a, b) => b.value - a.value).slice(0, width);
      tops.push(...ranked);
      states = ranked.map((r) => r.at);
    }
    return tops.sort((a, b) => b.value - a.value);
  }

  climb(at, passes = 20) {
    this.load(at);
    let current = this.value();
    for (let improved = true; improved && passes > 0; passes--) {
      improved = false;
      for (let d = 0; d < this.dice.length; d++) {
        for (let s = -1; s < this.spots.length; s++) {
          const cell = s < 0 ? -1 : this.spots[s];
          const from = this.at[d];
          if (cell === from) continue;
          const other = cell < 0 || this.free(cell) ? -1 : this.at.indexOf(cell);
          if (other >= 0) this.put(other, -1);
          this.put(d, cell);
          if (other >= 0) this.put(other, from);
          const value = this.used <= this.charges ? this.value() : -Infinity;
          if (value > current + 1e-9) { current = value; improved = true; continue; }
          if (other >= 0) this.put(other, -1);
          this.put(d, from);
          if (other >= 0) this.put(other, cell);
        }
      }
    }
    this.keep(current);
    return current;
  }

  solve() {
    const { settings } = this;
    if (arrangements(this.dice.length, this.spots.length) <= settings.exhaustive) this.all();
    else for (const top of this.beam(settings.width).slice(0, settings.polish)) this.climb(top.at);
    return this.best;
  }
}

export const QUICK = { ...GOOD, width: 2, polish: 1, exhaustive: 60, rollouts: 0 };

// Plays the next turn for a few random hands and rates how often the round is won
function rollout(run, turn, option, memory, rng, samples) {
  turn.load(option.at);
  const now = turn.scorer.score(turn.cells);
  if (now >= turn.need) return 10 + now / WIN;
  const greys = turn.scorer.settle(turn.cells);
  const charges = turn.charges - turn.used;
  const spent = new Set(turn.dice.filter((d, i) => d.sp && turn.at[i] >= 0).map((d) => d.uid));
  const onBoard = new Set(greys.filter(Boolean).map((c) => c.uid));
  const handUids = new Set(run.hand.map((d) => d.uid));
  // The pile is dealt out before dice return to it
  const pile = run.pile.length ? run.pile : run.bag.map((d) => d.uid).filter((u) => !onBoard.has(u) && !handUids.has(u));
  const pool = run.bag.filter((d) => pile.includes(d.uid) || (pile.length < run.handSize && !onBoard.has(d.uid)));
  const scorer = new Scorer({ ...run, turn: run.turn + 1 });
  scorer.prepareForecast({ bag: run.bag, seed: 1, handSize: run.handSize, typical: memory });
  let sum = 0;
  for (let s = 0; s < samples; s++) {
    const dice = shuffle(rng, [...pool]).slice(0, run.handSize).map((d) => pieceOf({ ...d, value: d.faces[Math.floor(random(rng) * 6)] }, true));
    for (const sp of run.specials) if (!sp.used && !spent.has(sp.uid)) dice.push(pieceOf({ ...sp, value: 1 + Math.floor(random(rng) * 6) }, true));
    const next = new Turn({ scorer, base: greys, dice, charges, need: turn.need - now, settings: QUICK });
    const { value } = next.solve();
    const reach = value >= WIN ? 1 : Math.max(0, (now + value) / turn.need);
    sum += value >= WIN ? 2 : Math.min(1, reach);
  }
  return sum / samples;
}

function apply(run, turn, at) {
  turn.load(at);
  const expected = turn.scorer.score(turn.cells);
  const { aim } = turn.scorer.last;
  for (const cell of at) if (cell >= 0 && run.board.cells[cell]?.used && !chisel(run, cell)) throw new Error('chisel refused');
  at.forEach((cell, d) => { if (cell >= 0 && !place(run, turn.dice[d].uid, cell)) throw new Error('placement refused'); });
  const mirror = run.board.cells.findIndex((c) => c?.special === 'mirror' && !c.used);
  if (mirror >= 0 && aim !== null) for (let i = 0; i < 4 && run.board.cells[mirror].aim !== aim; i++) turnMirror(run, mirror);
  return expected;
}

function newTurn(run, memory, settings, rng) {
  const scorer = new Scorer(run);
  scorer.prepareForecast({ bag: run.bag, seed: 1 + Math.floor(random(rng) * 1e6), handSize: run.handSize, typical: memory });
  return new Turn({
    scorer, base: boardPieces(run), dice: handPieces(run), charges: run.boss === 'stuck' ? 0 : run.chiselLeft,
    need: run.target - run.score, settings,
  });
}

// Levante: hold some dice on the board and throw the others again when that looks better on average
function useReroll(run, memory, settings, rng) {
  while (run.rerolls) {
    const quick = { ...settings, ...QUICK, future: settings.future };
    const turn = newTurn(run, memory, quick, rng);
    const { value, at } = turn.solve();
    if (value >= WIN) return;
    const hand = run.hand.length;
    const keeps = [at.map((c, d) => d < hand && c >= 0), at.map(() => false)];
    const skip = Math.floor(random(rng) * hand);
    keeps.push(at.map((c, d) => d < hand && c >= 0 && d !== skip));
    let best = { mean: value, keep: null };
    for (const keep of keeps) {
      if (keep.slice(0, hand).every(Boolean)) continue;
      let sum = 0;
      for (let s = 0; s < 3; s++) {
        const dice = turn.dice.map((p, d) => {
          if (keep[d] || d >= hand) return p;
          const { faces } = run.hand[d];
          return { ...p, v: faces[Math.floor(random(rng) * 6)] };
        });
        const trial = new Turn({ ...turn, dice, settings: quick });
        sum += Math.min(trial.solve().value, 2 * Math.max(value, turn.need));
      }
      if (sum / 3 > best.mean) best = { mean: sum / 3, keep };
    }
    if (!best.keep) return;
    const free = turn.scorer.layout.open.filter((i) => !run.board.cells[i]);
    const held = run.hand.filter((_, d) => best.keep[d]);
    if (held.length > free.length) return;
    held.forEach((d, i) => place(run, d.uid, free[i]));
    reroll(run);
    // The dice held are lifted again so the search starts clean
    held.forEach((d) => pickUp(run, d.uid));
  }
}

export function playGoodTurn(run, memory, rng, settings = GOOD) {
  if (run.rerolls) useReroll(run, memory, settings, rng);
  const turn = newTurn(run, memory, settings, rng);
  let { at, value } = turn.solve();
  if (settings.rollouts && value < WIN && !turn.lastTurn) {
    const options = [...turn.found].sort((a, b) => b[1] - a[1]).slice(0, settings.candidates).map(([key]) => ({ at: key.split(',').map(Number) }));
    let best = -1;
    for (const option of options) {
      const rate = rollout(run, turn, option, memory, { rng: turn.count }, settings.rollouts);
      if (rate > best) { best = rate; at = option.at; }
    }
  }
  const expected = apply(run, turn, at);
  // Cantero grows with every use, so spare charges go to greys that do not change the win
  if (run.tiles.some((t) => t.id === 'mason') && (value >= WIN || turn.lastTurn)) spendChisel(run);
  return { expected, turn, at };
}

function spendChisel(run) {
  const need = run.target - run.score;
  for (let i = 0; i < run.board.cells.length && run.chiselLeft; i++) {
    const cell = run.board.cells[i];
    if (!cell?.used) continue;
    run.board.cells[i] = null;
    const { total } = preview(run);
    run.board.cells[i] = cell;
    if (total >= need) chisel(run, i);
  }
}

// New player: takes the die and hole that score most right now, one at a time, and always empties the hand
export function playWeakTurn(run, memory, rng) {
  const scorer = new Scorer(run);
  const dice = handPieces(run);
  const base = boardPieces(run);
  const turn = new Turn({ scorer, base, dice, charges: 0, need: Infinity, settings: { future: 0 } });
  for (;;) {
    const holes = turn.spots.filter((c) => turn.free(c));
    const left = dice.map((_, d) => d).filter((d) => turn.at[d] < 0);
    if (!holes.length || !left.length) break;
    let best = { value: -1 };
    for (const d of left) {
      for (const cell of holes) {
        turn.put(d, cell);
        const value = scorer.score(turn.cells) + random(rng);
        turn.put(d, -1);
        if (value > best.value) best = { value, d, cell };
      }
    }
    turn.put(best.d, best.cell);
  }
  // It only remembers the chisel when dice are left over
  if (run.boss !== 'stuck' && run.chiselLeft && turn.at.some((c, d) => c < 0 && !dice[d].sp)) {
    let now = scorer.score(turn.cells); let swap = null;
    turn.at.forEach((c, d) => {
      if (c >= 0) return;
      base.forEach((grey, cell) => {
        if (!grey) return;
        turn.put(d, cell);
        const value = scorer.score(turn.cells);
        turn.put(d, -1);
        if (value > now) { now = value; swap = [d, cell]; }
      });
    });
    if (swap) turn.put(...swap);
  }
  const at = [...turn.at];
  return { expected: apply(run, turn, at), turn, at };
}
