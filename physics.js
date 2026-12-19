// The Dawn Bakery v0.4.0 — pure deterministic simulation.
// No DOM, no canvas, no Math.random: flip rules, named denials,
// the exact BFS solver, and the three depth systems (proofing,
// glaze economy, oven schedule) defined and unit-tested here,
// bound live from order 4 (M4): pars below are the fewest flips
// that serve WITHOUT cracking, certified by solveBound().
export const VERSION = '0.4.0';

export const LOAVES = [
  { id: 0, name: 'Wheat', crust: '#d9a45b', dark: '#a9762f', score: 'slash' },
  { id: 1, name: 'Rye', crust: '#8a5a34', dark: '#5f3a1e', score: 'cross' },
  { id: 2, name: 'Seeded', crust: '#c98f4e', dark: '#96682c', score: 'seeds' },
  { id: 3, name: 'Brioche', crust: '#e8b96a', dark: '#b9822e', score: 'knot' },
  { id: 4, name: 'Charcoal', crust: '#4a3a34', dark: '#2c211c', score: 'rings' },
  { id: 5, name: 'Poppy', crust: '#e3c188', dark: '#b08a4a', score: 'poppy' },
  { id: 6, name: 'Honey Oat', crust: '#dcb877', dark: '#a87f3a', score: 'oats' },
  { id: 7, name: 'Marigold', crust: '#e09a3a', dark: '#a86a1e', score: 'petals' },
  { id: 8, name: 'Anise', crust: '#c9a0b0', dark: '#8f6276', score: 'star' },
];

// Three mornings: the village lane, market morning, festival dawn.
// Window light, props and loaf sets shift by district (game.js).
export const DISTRICTS = [
  { name: 'Village Dawn', first: 0, last: 5 },
  { name: 'Market Morning', first: 6, last: 8 },
  { name: 'Festival Dawn', first: 9, last: 11 },
];
export function districtFor(levelIndex) {
  return DISTRICTS.findIndex((d) => levelIndex >= d.first && levelIndex <= d.last);
}

// stack / target are bottom-to-top arrays of loaf type ids.
// Pars are certified by solve() in the test suite, never by formula.
export const LEVELS = [
  {
    name: 'First Light', customer: 'Widow Hart',
    stack: [1, 0, 4, 5, 2, 3], target: [0, 1, 2, 3, 4, 5], par: 5,
    hint: 'Slide the peel under a loaf and flip — everything above it turns over.',
  },
  {
    name: 'The Miller’s Order', customer: 'Old Tomas',
    stack: [1, 3, 0, 4, 2, 5, 6], target: [0, 1, 2, 3, 4, 5, 6], par: 7,
    hint: 'Bring the loaf you want on top to the top first, then flip the whole stack.',
  },
  {
    name: 'Seven for the Ferry', customer: 'Ferryman Jo',
    stack: [2, 3, 1, 4, 5, 0, 6], target: [0, 1, 2, 3, 4, 5, 6], par: 5,
    hint: 'A loaf already right at the bottom can stay parked — flip above it.',
  },
  {
    name: 'Twins at the Counter', customer: 'The Alvarez Twins',
    stack: [2, 0, 2, 1, 0, 3], target: [0, 0, 2, 2, 1, 3], par: 4,
    hint: 'Twins are interchangeable. Proofing starts here: the board loaf proofs every flip — pips on the crust, and a fourth proof cracks it.',
  },
  {
    name: 'The Chapel Breakfast', customer: 'Sister Anselm',
    stack: [0, 2, 1, 4, 1, 5], target: [1, 1, 0, 4, 2, 5], par: 6,
    hint: 'The rye twins belong together at the bottom — park one, then bring its twin down to it.',
  },
  {
    name: 'A Poppy Crown', customer: 'Mrs. Bellweather',
    stack: [5, 3, 0, 3, 5, 2], target: [3, 3, 0, 2, 5, 5], par: 6,
    hint: 'Coins spend now: a sesame glaze (🪙3) keeps one loaf from ever cracking, a second peel (🪙4) spares one flip its proof.',
  },
  {
    name: 'The Market Stall', customer: 'Priya the Stallholder',
    stack: [7, 0, 2, 6, 3, 5, 1], target: [0, 2, 7, 1, 3, 6, 5], par: 7,
    hint: 'Market morning brings marigold — and the oven schedule: the door opens on flip 4 and the heat proofs the top loaf.',
  },
  {
    name: 'Marigolds for the Square', customer: 'Marta the Flower Seller',
    stack: [2, 3, 7, 7, 1, 0, 0], target: [7, 0, 7, 0, 2, 1, 3], par: 8,
    hint: 'Marigold and wheat alternate up the stack — build the alternation from the bottom.',
  },
  {
    name: 'A Quiet Stall', customer: 'The Basket Weaver',
    stack: [0, 6, 3, 2, 7, 5], target: [2, 7, 0, 5, 3, 6], par: 4,
    hint: 'Six loaves and a slow hour. The oven door opens on flip 3 — mind which loaf is on top when the heat rolls out.',
  },
  {
    name: 'Festival Eve', customer: 'The Lantern Maker',
    stack: [8, 6, 3, 5, 0, 1, 7], target: [3, 8, 0, 5, 7, 1, 6], par: 7,
    hint: 'Festival dawn brings the anise loaf, pale mauve with a star score. It belongs second from the bottom; don’t park one loaf under the whole order.',
  },
  {
    name: 'The Bunting Order', customer: 'The Dance Troupe',
    stack: [8, 8, 7, 0, 3, 3, 5], target: [3, 8, 3, 8, 0, 7, 5], par: 8,
    hint: 'Brioche and anise alternate like bunting flags — settle the bottom pair, then flip above it.',
  },
  {
    name: 'The Festival Bell', customer: 'Mayor Corin',
    stack: [8, 5, 7, 2, 0, 1, 3], target: [1, 7, 3, 8, 0, 5, 2], par: 9,
    hint: 'Every loaf on one ticket, the oven door opens on flips 4 and 9, and the bell rings at dawn. Work from the bottom up.',
  },
];

export function budgetFor(level) { return level.par + 3; }

export function flipStack(stack, index) {
  return [...stack.slice(0, index), ...stack.slice(index).reverse()];
}

export function isServed(stackTypes, target) {
  return stackTypes.length === target.length
    && stackTypes.every((t, i) => t === target[i]);
}

// Exact BFS over type permutations; duplicate types are
// interchangeable, so the state is the type sequence.
export function solve(stackTypes, target) {
  const key = (a) => a.join(',');
  const goal = key(target);
  if (key(stackTypes) === goal) return { par: 0, path: [] };
  const dist = new Map([[key(stackTypes), 0]]);
  const prev = new Map();
  const queue = [stackTypes.slice()];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(key(cur));
    for (let i = 0; i < cur.length - 1; i++) {
      const nxt = flipStack(cur, i);
      const k = key(nxt);
      if (!dist.has(k)) {
        dist.set(k, d + 1);
        prev.set(k, { from: key(cur), flip: i });
        if (k === goal) {
          const path = [];
          let at = k;
          while (prev.has(at)) { path.unshift(prev.get(at).flip); at = prev.get(at).from; }
          return { par: d + 1, path };
        }
        queue.push(nxt);
      }
    }
  }
  return null;
}

// ---- depth systems (seeded at M1, bound live at M4) ----
// Proofing: every flip proofs the loaf that lands on the board
// (the new bottom loaf). Past PROOF_LIMIT it cracks.
export const PROOF_LIMIT = 3;
// Glaze economy: coins bank once per order; spend on protection.
export const GLAZE_COST = 3;   // sesame glaze: one loaf never cracks
export const PEEL_COST = 4;    // second peel: one flip proofs nothing
// Oven schedule: on marked orders, at these flip counts the oven
// door opens and the heat proofs the top loaf.
export function ovenFlips(levelIndex) {
  return { 6: [4], 8: [3], 11: [4, 9] }[levelIndex] || [];
}

// Proofing binds from order 4; orders 1-3 teach the flip clean.
export function proofingFor(levelIndex) { return levelIndex >= 3; }

// The run the player actually plays: proofing + oven schedule
// bound, plus any purchases (glazedUid / secondPeel).
export function runForLevel(levelIndex, opts = {}) {
  return createRun(LEVELS[levelIndex], {
    proofing: proofingFor(levelIndex),
    ovenAt: ovenFlips(levelIndex),
    glazedUid: opts.glazedUid ?? null,
    secondPeel: !!opts.secondPeel,
  });
}

function cloneRun(run) {
  return {
    ...run,
    stack: run.stack.slice(),
    proof: { ...run.proof },
    history: [],
    budget: 999,
  };
}

// Exact BFS for the fewest flips that serve without cracking,
// under the bound systems (and optional purchases). Dominance
// pruning: a state is dropped when the same stack order was
// reached in no more flips with no loaf proofed further.
export function solveBound(levelIndex, opts = {}) {
  const start = runForLevel(levelIndex, opts);
  start.budget = 999;
  const seen = new Map();
  const dominated = (run) => {
    const key = run.stack.map((l) => l.uid).join(',')
      + '|' + (run.peelUsed ? 1 : 0)
      + '|' + (run.ovenAt.length ? run.flips : '');
    const vec = run.stack.map((l) => run.proof[l.uid] || 0);
    const list = seen.get(key) || [];
    if (list.some((v) => v.flips <= run.flips
      && v.vec.every((x, j) => x <= vec[j]))) return true;
    seen.set(key, [
      ...list.filter((v) => !(run.flips <= v.flips
        && vec.every((x, j) => x <= v.vec[j]))),
      { flips: run.flips, vec },
    ]);
    return false;
  };
  dominated(start);
  let queue = [{ run: start, path: [] }];
  while (queue.length) {
    const next = [];
    for (const { run, path } of queue) {
      for (let f = 0; f < run.stack.length - 1; f++) {
        const r = cloneRun(run);
        const res = applyFlip(r, f);
        if (!res.ok || r.cracked !== null) continue;
        const p = [...path, f];
        if (r.served) return { par: p.length, path: p };
        if (!dominated(r)) next.push({ run: r, path: p });
      }
    }
    queue = next;
    if (queue.length && queue[0].path.length > 16) return null;
  }
  return null;
}

export function createRun(level, opts = {}) {
  return {
    level,
    stack: level.stack.map((type, uid) => ({ uid, type })),
    flips: 0,
    budget: budgetFor(level),
    proof: {},              // uid -> proof count
    proofing: !!opts.proofing,
    glazedUid: opts.glazedUid ?? null,
    secondPeel: !!opts.secondPeel,
    peelUsed: false,
    ovenAt: opts.ovenAt || [],
    served: false,
    cracked: null,          // uid of cracked loaf
    history: [],
  };
}

function proofLoaf(run, loaf, events, why) {
  if (!run.proofing || !loaf) return;
  if (loaf.uid === run.glazedUid) { events.push({ type: 'glaze-saved', uid: loaf.uid }); return; }
  run.proof[loaf.uid] = (run.proof[loaf.uid] || 0) + 1;
  events.push({ type: 'proof', uid: loaf.uid, count: run.proof[loaf.uid], why });
  if (run.proof[loaf.uid] > PROOF_LIMIT) {
    run.cracked = loaf.uid;
    events.push({ type: 'cracked', uid: loaf.uid });
  }
}

// Apply one flip. Returns { ok, reason?, events } and mutates run
// only on success; denials are named and cost nothing.
export function applyFlip(run, index) {
  if (run.served) return { ok: false, reason: 'already-served', events: [] };
  if (run.cracked !== null) return { ok: false, reason: 'cracked', events: [] };
  if (!Number.isInteger(index) || index < 0 || index >= run.stack.length) {
    return { ok: false, reason: 'no-loaf', events: [] };
  }
  if (index === run.stack.length - 1) {
    return { ok: false, reason: 'top-loaf', events: [] };
  }
  if (run.flips >= run.budget) return { ok: false, reason: 'over-budget', events: [] };

  run.history.push({
    stack: run.stack.slice(), proof: { ...run.proof },
    flips: run.flips, peelUsed: run.peelUsed,
  });
  const events = [{ type: 'flip', index, size: run.stack.length - index }];
  run.stack = flipStack(run.stack, index);
  run.flips += 1;

  if (run.secondPeel && !run.peelUsed) {
    run.peelUsed = true;
    events.push({ type: 'second-peel' });
  } else {
    proofLoaf(run, run.stack[0], events, 'board');
  }
  if (run.cracked === null && run.ovenAt.includes(run.flips)) {
    events.push({ type: 'oven-door', flip: run.flips });
    proofLoaf(run, run.stack[run.stack.length - 1], events, 'oven');
  }

  if (run.cracked === null
    && isServed(run.stack.map((l) => l.type), run.level.target)) {
    run.served = true;
    events.push({ type: 'served', flips: run.flips });
  }
  return { ok: true, events };
}

export function undo(run) {
  const prev = run.history.pop();
  if (!prev) return { ok: false, reason: 'nothing-to-undo' };
  run.stack = prev.stack;
  run.proof = prev.proof;
  run.flips = prev.flips;
  run.peelUsed = prev.peelUsed;
  run.served = false;
  run.cracked = null;
  return { ok: true };
}

export function rankFor(level, flips) {
  if (flips <= level.par) return 'S';
  if (flips <= level.par + 1) return 'A';
  return 'B';
}

export function scoreFor(level, flips) {
  return Math.max(100, 1000 - 90 * Math.max(0, flips - level.par))
    + 10 * Math.max(0, budgetFor(level) - flips);
}

export function coinsFor(level, flips) {
  return Math.max(0, budgetFor(level) - flips);
}

// Deterministic PRNG for bot tests (never in the sim itself).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
