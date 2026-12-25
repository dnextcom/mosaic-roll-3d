// Bots that play a turn: where each die goes, which unique dice are worth using and what to chisel
import { SPECIALS } from '../core/catalog.js';
import { awake, chisel, place } from '../core/run.js';
import { pick, random, shuffle } from '../core/rng.js';
import { COPY, ETERNAL, EVERY_COLOR, FRESH, GREY, IMPRINT, NUMERIC, Scorer, distinct, pieceOf, specialPiece } from './fast.js';

// Only the tiles that are awake count
const scorerOf = (run, board = run.board) => new Scorer({ ...run, board, tiles: awake(run) });

const WIN = 1e9;

const boardPieces = (run) => run.board.cells.map((c) => c && pieceOf(c));
const handPieces = (run) => [
  ...run.hand.map(pieceOf),
  ...run.specials.filter((s) => !s.used).map(specialPiece),
];

// A strike of the chisel that leaves the cell empty, for the tiles that pay every strike. It moves like one more die
const HAMMER = { uid: -1, sp: 0 };
export const withHammers = (dice, { tiles }, charges) =>
  (charges > 0 && tiles.some((t) => t.id === 'midas' || t.id === 'chiselDust') ? [...dice, ...Array(charges).fill(HAMMER)] : dice);

// A turn to solve: the dice on the board, the ones to place and how many chisel strikes are left.
// A die can land on a grey one by spending a strike
export class Turn {
  // coin: what a piece of gold is worth in points. held: unique dice kept out of this plan.
  // wish: how much each die is wanted in the kiln, where unplayed dice go
  constructor({ scorer, base, dice, charges = 0, chiselled = 0, need = Infinity, outlook = null, coin = 0, held = [], wish = null }) {
    Object.assign(this, { scorer, base, dice, charges, chiselled, need, outlook, coin, wish });
    this.pieces = dice.map((d) => (d === HAMMER ? null : d));
    this.bounty = scorer.rules.chiselGold ?? 0;
    this.cells = [...base];
    this.owner = base.map(() => -1);
    this.at = dice.map(() => -1);
    this.used = 0;
    this.spots = scorer.layout.open.filter((i) => !base[i] || (charges > 0 && base[i].s & GREY));
    this.movable = dice.map((_, d) => d).filter((d) => !held.includes(d));
  }

  value() {
    const { scorer } = this;
    const total = scorer.score(this.cells, this.chiselled + this.used);
    const gold = scorer.gold + this.bounty * this.used;
    if (total >= this.need) return WIN + 1000 * gold + (this.wish ? this.wanted() : 0) + total * 1e-3;
    const value = total + this.coin * gold;
    return this.outlook ? value + this.outlook.after(this) : value;
  }

  wanted() {
    let sum = 0;
    for (let d = 0; d < this.dice.length; d++) if (this.at[d] < 0) sum += this.wish.get(this.dice[d].uid) ?? 0;
    return sum;
  }

  put(d, cell) {
    const from = this.at[d];
    if (from >= 0) {
      this.cells[from] = this.base[from];
      this.owner[from] = -1;
      if (this.base[from]) this.used--;
    }
    this.at[d] = cell;
    if (cell >= 0) {
      this.cells[cell] = this.pieces[d];
      this.owner[cell] = d;
      if (this.base[cell]) this.used++;
    }
  }

  // Whether an empty place takes this die: a grey one costs a strike, and a strike needs a grey one
  fits(d, cell) {
    return this.owner[cell] < 0 && (this.base[cell] ? this.used < this.charges : this.pieces[d] !== null);
  }

  load(at) {
    for (let d = 0; d < at.length; d++) this.put(d, -1);
    for (let d = 0; d < at.length; d++) if (at[d] >= 0) this.put(d, at[d]);
  }

  // Adds the best die in the best place until nothing improves
  greedy(current) {
    let best = current;
    for (;;) {
      let die = -1;
      let where = -1;
      for (const d of this.movable) {
        if (this.at[d] >= 0) continue;
        for (const cell of this.spots) {
          if (!this.fits(d, cell)) continue;
          this.put(d, cell);
          const value = this.value();
          this.put(d, -1);
          if (value > best) { best = value; die = d; where = cell; }
        }
      }
      if (die < 0) return best;
      this.put(die, where);
    }
  }

  // Moves, swaps and withdrawals of one die while they improve
  climb(current) {
    const { spots, movable } = this;
    const n = movable.length;
    // Stops after a whole round of dice without improvements
    for (let k = 0, idle = 0; idle < n; k = (k + 1) % n) {
      const d = movable[k];
      idle++;
      for (let s = -1; s < spots.length; s++) {
        const cell = s < 0 ? -1 : spots[s];
        const from = this.at[d];
        if (cell === from || (cell >= 0 && !this.pieces[d] && !this.base[cell])) continue;
        const other = cell < 0 ? -1 : this.owner[cell];
        if (other >= 0) this.put(other, -1);
        this.put(d, cell);
        if (other >= 0 && from >= 0 && (this.pieces[other] || this.base[from])) this.put(other, from);
        const value = this.used <= this.charges ? this.value() : -Infinity;
        if (value > current + 1e-9) { current = value; idle = 0; continue; }
        if (other >= 0) this.put(other, -1);
        this.put(d, from);
        if (other >= 0) this.put(other, cell);
      }
    }
    return current;
  }

  // Local search that starts again several times from its best solution with a few dice shuffled.
  // hint: the plan of a similar turn to start from
  solve(kicks, rng, hint = null) {
    hint?.forEach((cell, d) => { if (cell >= 0 && (!this.base[cell] || this.base[cell].s & GREY) && this.fits(d, cell)) this.put(d, cell); });
    let best = this.climb(this.greedy(this.value()));
    let at = [...this.at];
    for (let k = 0; k < kicks; k++) {
      this.load(at);
      const picked = shuffle(rng, [...this.movable]).slice(0, 2 + Math.floor(random(rng) * 3));
      for (const d of picked) this.put(d, -1);
      for (const d of picked) {
        const cell = this.spots[Math.floor(random(rng) * this.spots.length)];
        if (this.fits(d, cell)) this.put(d, cell);
      }
      const value = this.climb(this.value());
      if (value > best) { best = value; at = [...this.at]; } else if (value === best && random(rng) < 0.5) at = [...this.at];
    }
    this.load(at);
    return best;
  }
}

// ---- Looking ahead ----

const HOLE = 0;
const WALL = 8;

// What the unfinished lines may still give, judged with a few hands drawn from the bag
class Outlook {
  constructor({ scorer, hands, turns, typical, settings }) {
    Object.assign(this, { scorer, turns, typical, settings });
    this.hands = hands.map((dice) => dice.map(({ v, m, c }) => ({ v, m, c })));
    this.reach = this.hands[0].length * turns;
    this.known = new Map();
    this.masks = new Int32Array(10);
  }

  // Best filling of the holes of a line with the dice of each hand. codes and masks describe the dice already there
  potential(codes, masks, alive) {
    const { scorer, typical } = this;
    const { value, worth } = scorer;
    const n = codes.length;
    const holes = codes.flatMap((c, k) => (c === HOLE ? [k] : []));
    const filled = [...codes];
    const shades = this.masks;
    let sum = 0;
    for (const hand of this.hands) {
      let best = 0;
      const used = hand.map(() => false);
      const fill = (h, pips, shared) => {
        if (h === holes.length) {
          let key = 0;
          for (let k = 0; k < n; k++) key = (key << 4) | (filled[k] === WALL ? 0 : filled[k]);
          let points = value.line + pips / 2;
          for (let packed = scorer.combos(key, n); packed; packed >>= 7) points += worth[packed & 7];
          let total = points * typical.mult;
          if (alive) {
            for (let k = 0; k < n; k++) shades[k] = masks[k];
            if (shared) total += value.mono * typical.points;
            else if (distinct(shades, n)) total += value.rainbow * typical.points;
          }
          if (total > best) best = total;
          return;
        }
        for (let d = 0; d < hand.length; d++) {
          if (used[d]) continue;
          used[d] = true;
          filled[holes[h]] = hand[d].c;
          masks[holes[h]] = hand[d].m;
          fill(h + 1, pips + hand[d].v, shared & hand[d].m);
          used[d] = false;
        }
      };
      // A broken cell has no colour and is left out
      if (holes.length <= hand.length) fill(0, 0, codes.reduce((m, c, k) => (c === HOLE || !masks[k] ? m : m & masks[k]), EVERY_COLOR));
      sum += best;
    }
    return sum / this.hands.length;
  }

  // Worth of the board that a turn leaves. It reads the scorer of that turn, that has just scored it
  after(turn) {
    const { known, settings, typical } = this;
    const { scorer } = turn;
    const { S, V, C, broke, mods, layout, living } = scorer;
    const { cells, dice, at } = turn;
    let sum = 0;
    let holes = 0;
    let awake = 0;
    this.empty ??= new Uint8Array(layout.size);
    const { empty } = this;
    for (const i of layout.open) {
      const s = S[i];
      empty[i] = !s || s & COPY || broke & (1 << i) || (s & FRESH && (s & IMPRINT || (mods[i]?.id === 'fragile' && !(s & ETERNAL)))) ? 1 : 0;
      if (empty[i]) holes++;
      else if (s & ETERNAL) awake += V[i];
    }
    if (!holes) return awake * typical.mult * this.turns;
    for (const { cells: line, open, openBits } of layout.lines) {
      if (open.length < 2) continue;
      let missing = 0;
      let alive = !scorer.dull;
      let key = 0;
      let shades = 0;
      for (let k = 0; k < line.length; k++) {
        const i = line[k];
        let code = WALL;
        if (openBits & (1 << i)) {
          if (empty[i]) { code = HOLE; missing++; } else {
            const s = S[i];
            if (s & NUMERIC) code = s & ETERNAL && C[i] !== WALL ? C[i] & 7 : V[i];
            if (!(s & ETERNAL) && !living) alive = false;
            shades = shades * 32 + cells[i].m;
          }
        }
        key = key * 16 + code;
      }
      if (!missing) continue;
      if (alive) key += (shades + 1) * 2 ** 20;
      let worth = known.get(key);
      if (worth === undefined) {
        const codes = line.map((i, k) => Math.floor((key % 2 ** 20) / 16 ** (line.length - 1 - k)) % 16);
        const masks = line.map((i) => (!(openBits & (1 << i)) || empty[i] ? 0 : cells[i].m));
        worth = this.potential(codes, masks, alive);
        known.set(key, worth);
      }
      sum += worth;
    }
    let held = turn.charges - turn.used > 0 ? settings.holdChisel : 0;
    for (let d = 0; d < dice.length; d++) if (dice[d].sp && at[d] < 0) held += settings.holdUnique;
    return settings.future * sum * Math.min(1, this.reach / holes)
      + awake * typical.mult * this.turns
      + held * typical.points * typical.mult
      + (this.reach >= holes ? scorer.value.panel * typical.mult : 0);
  }
}

// Hands the next turns could bring, drawn without looking at the real pile
function drawHands(run, count, turns, rng) {
  const byUid = new Map(run.bag.map((d) => [d.uid, d]));
  const seen = new Set([...run.hand.map((d) => d.uid), ...run.board.cells.filter(Boolean).map((c) => c.uid)]);
  const rest = run.bag.map((d) => d.uid).filter((uid) => !run.pile.includes(uid) && !seen.has(uid));
  return Array.from({ length: count }, () => {
    // Dice that were not placed come back once the pile is over
    const order = [...shuffle(rng, [...run.pile]), ...shuffle(rng, [...rest]), ...shuffle(rng, run.hand.map((d) => d.uid))];
    return Array.from({ length: turns }, (_, t) => ({
      dice: order.slice(t * run.handSize, (t + 1) * run.handSize).map((uid) => {
        const die = byUid.get(uid);
        const face = Math.floor(random(rng) * 6);
        return pieceOf({ ...die, face, value: die.faces[face], used: false });
      }),
      uniques: new Map(run.specials.map((s) => [s.uid, specialPiece({ ...s, value: pick(rng, SPECIALS[s.id].faces) })])),
    }));
  });
}

// ---- Good player ----

// future: weight of the unfinished lines. holdChisel and holdUnique: worth of keeping them, in usual turns.
// coin: how much winning a round is worth risking for a piece of gold
const GOOD = { kicks: 10, future: 0.5, holdChisel: 0.1, holdUnique: 0.12, hands: 8, samples: 6, coin: 0.006 };

export const newMemory = () => ({ points: 25, mult: 1.3 });
export function remember(memory, { points, mult }) {
  memory.points += 0.3 * (Math.max(5, points) - memory.points);
  memory.mult += 0.3 * (mult - memory.mult);
}

// How often a plan wins the round with the hands of the sample, with a little for the margin.
// Without a target to reach, the points it gets
function tryOut(run, turn, futures, outlook, turnsLeft, settings) {
  const { scorer, coin } = turn;
  const total = scorer.score(turn.cells, turn.chiselled + turn.used);
  const earned = scorer.gold + turn.bounty * turn.used;
  const { cells, mods } = scorer.settle(turn.cells);
  const board = { ...run.board, mods };
  const next = mods === run.board.mods ? scorer : scorerOf(run, board);
  const spent = new Set(turn.dice.filter((_, d) => turn.at[d] >= 0).map((p) => p.uid));
  const uniques = run.specials.filter((s) => !s.used && !spent.has(s.uid)).map((s) => s.uid);
  const endless = turn.need === Infinity;
  let sum = 0;
  for (const future of futures) {
    let score = total;
    let state = { cells, charges: turn.charges - turn.used, chiselled: turn.chiselled + turn.used, need: turn.need - total, uniques, scorer: next };
    let reached = 0;
    let gold = earned;
    for (let t = 0; t < turnsLeft; t++) {
      const { dice, uniques: rolled } = future[t];
      const last = t === turnsLeft - 1;
      const step = new Turn({
        scorer: state.scorer, base: state.cells, dice: withHammers([...dice, ...state.uniques.map((uid) => rolled.get(uid))], run, state.charges),
        charges: state.charges, chiselled: state.chiselled, need: state.need, outlook: last ? null : outlook, coin,
      });
      const value = step.solve(0);
      const gained = state.scorer.score(step.cells, step.chiselled + step.used);
      gold += state.scorer.gold + step.bounty * step.used;
      // An unused turn pays one more
      if (value >= WIN) { reached = 1; gold += turnsLeft - 1 - t; break; }
      if (last) { reached = endless ? score + gained : 0.3 * Math.max(0, 1 - (state.need - gained) / turn.need) ** 2; break; }
      score += gained;
      const after = state.scorer.settle(step.cells);
      const left = new Set(step.dice.filter((_, d) => step.at[d] < 0).map((p) => p.uid));
      state = {
        cells: after.cells, charges: step.charges - step.used, chiselled: step.chiselled + step.used, need: state.need - gained,
        uniques: state.uniques.filter((uid) => left.has(uid)),
        scorer: after.mods === state.scorer.mods ? state.scorer : scorerOf(run, { ...run.board, mods: after.mods }),
      };
    }
    sum += reached + gold * (endless ? coin : settings.coin);
  }
  return sum / futures.length;
}

function carryOut(run, turn) {
  for (const cell of turn.at) if (cell >= 0 && run.board.cells[cell]?.used && !chisel(run, cell)) throw new Error('chisel refused');
  turn.at.forEach((cell, d) => { if (cell >= 0 && turn.pieces[d] && !place(run, turn.dice[d].uid, cell)) throw new Error('placement refused'); });
  return turn.scorer.score(turn.cells, turn.chiselled + turn.used);
}

export function playGoodTurn(run, memory, rng, change) {
  const settings = { ...GOOD, ...change };
  const turnsLeft = run.maxTurns - run.turn;
  const scorer = scorerOf(run);
  const charges = run.boss === 'stuck' ? 0 : run.chiselLeft;
  const need = run.target - run.score;
  const problem = {
    scorer, base: boardPieces(run), dice: withHammers(handPieces(run), run, charges), charges, chiselled: run.chiselled, need, wish: memory.wish,
    coin: settings.coin * (need < Infinity ? run.target : memory.points * memory.mult * run.maxTurns),
  };
  const solve = (plan) => {
    const turn = new Turn({ ...problem, ...plan });
    turn.worth = turn.solve(settings.kicks, rng);
    return turn;
  };
  let best = solve();
  if (turnsLeft && best.worth < WIN) {
    const futures = drawHands(run, Math.max(settings.hands, settings.samples), turnsLeft, rng);
    const outlook = settings.future ? new Outlook({ scorer, hands: futures.slice(0, settings.hands).map((f) => f[0].dice), turns: turnsLeft, typical: memory, settings }) : null;
    if (outlook) {
      const plans = [solve({ outlook }), best];
      if (settings.samples) {
        const [main] = plans;
        main.dice.forEach((die, d) => { if (die.sp && main.at[d] >= 0) plans.push(solve({ outlook, held: [d] })); });
        if (main.used) plans.push(solve({ outlook, charges: 0 }));
        let most = -1;
        const seen = new Set();
        for (const plan of plans) {
          const key = plan.at.join();
          if (seen.has(key)) continue;
          seen.add(key);
          plan.rate = tryOut(run, plan, futures.slice(0, settings.samples), outlook, turnsLeft, settings);
          if (plan.rate > most + 1e-9) { most = plan.rate; best = plan; }
        }
      } else [best] = plans;
    }
  }
  return { expected: carryOut(run, best), turn: best };
}

// ---- New player ----

// sees: share of the places it looks at for each die
const WEAK = { sees: 1, forgetsChisel: 0.5 };

// Places its dice one by one where they score most right now and always empties its hand. It never plans, and half
// of the times it does not remember the chisel, not even when no die fits
export function playWeakTurn(run, memory, rng, change) {
  const settings = { ...WEAK, ...change };
  const scorer = scorerOf(run);
  const dice = handPieces(run);
  const strikes = run.boss !== 'stuck' && run.chiselLeft && random(rng) >= settings.forgetsChisel ? 1 : 0;
  const turn = new Turn({ scorer, base: boardPieces(run), dice, charges: strikes, chiselled: run.chiselled });
  let now = 0;
  for (;;) {
    let best = null;
    const full = turn.spots.every((cell) => turn.owner[cell] >= 0 || turn.base[cell]);
    for (let d = 0; d < dice.length; d++) {
      if (turn.at[d] >= 0) continue;
      for (const cell of turn.spots) {
        if (turn.owner[cell] >= 0 || (turn.base[cell] && (!full || turn.used >= strikes))) continue;
        if (random(rng) > settings.sees) continue;
        turn.put(d, cell);
        // With the same points any place is as good
        const value = turn.value() + random(rng) / 2;
        turn.put(d, -1);
        // Unique dice and the chisel wait until they add something
        if ((dice[d].sp || turn.base[cell]) && value < now + 1) continue;
        if (!best || value > best.value) best = { d, cell, value };
      }
    }
    if (best) { turn.put(best.d, best.cell); now = Math.floor(best.value); continue; }
    // It may not have looked at the last place left
    const d = dice.findIndex((p, k) => !p.sp && turn.at[k] < 0);
    const cell = turn.spots.find((c) => turn.owner[c] < 0 && !turn.base[c]);
    if (d < 0 || cell === undefined) break;
    turn.put(d, cell);
    now = turn.value();
  }
  return { expected: carryOut(run, turn), turn };
}

// Someone who drops the dice anywhere
export function playRandomTurn(run, memory, rng) {
  const turn = new Turn({ scorer: scorerOf(run), base: boardPieces(run), dice: handPieces(run), chiselled: run.chiselled });
  const cells = shuffle(rng, [...turn.spots]);
  shuffle(rng, [...turn.movable]).slice(0, cells.length).forEach((d, k) => turn.put(d, cells[k]));
  return { expected: carryOut(run, turn), turn };
}
