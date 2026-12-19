// The Dawn Bakery v0.3.0 — pure deterministic simulation.
// No DOM, no canvas, no Math.random: flip rules, named denials,
// the exact BFS solver, and the three depth systems (proofing,
// glaze economy, oven schedule) defined and unit-tested here,
// sealed in the UI until they bind (M4).
export const VERSION = '0.3.0';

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
    hint: 'Two wheats, two seededs — twins are interchangeable. Either loaf fills its ticket line.',
  },
  {
    name: 'The Chapel Breakfast', customer: 'Sister Anselm',
    stack: [0, 2, 1, 4, 1, 5], target: [1, 1, 0, 4, 2, 5], par: 6,
    hint: 'The rye twins belong together at the bottom — park one, then bring its twin down to it.',
  },
  {
    name: 'A Poppy Crown', customer: 'Mrs. Bellweather',
    stack: [5, 3, 5, 0, 3, 2], target: [3, 3, 0, 2, 5, 5], par: 5,
    hint: 'Brioche twins below, poppy twins above — settle one pair, then flip only above it.',
  },
  {
    name: 'The Market Stall', customer: 'Priya the Stallholder',
    stack: [7, 0, 2, 6, 3, 5, 1], target: [0, 2, 7, 1, 3, 6, 5], par: 5,
    hint: 'Market morning, and a new loaf: marigold, orange as the stall awnings. It sits third from the bottom.',
  },
  {
    name: 'Marigolds for the Square', customer: 'Marta the Flower Seller',
    stack: [2, 3, 7, 7, 1, 0, 0], target: [7, 0, 7, 0, 2, 1, 3], par: 7,
    hint: 'Marigold and wheat alternate up the stack — build the alternation from the bottom.',
  },
  {
    name: 'A Quiet Stall', customer: 'The Basket Weaver',
    stack: [0, 6, 3, 2, 7, 5], target: [2, 7, 0, 5, 3, 6], par: 4,
    hint: 'Six loaves and a slow hour before the rush. The marigold rests second from the bottom.',
  },
  {
    name: 'Festival Eve', customer: 'The Lantern Maker',
    stack: [3, 1, 5, 8, 6, 7, 0], target: [3, 8, 0, 5, 7, 1, 6], par: 6,
    hint: 'Festival dawn brings the anise loaf, pale mauve with a star score. The brioche is already home — park it.',
  },
  {
    name: 'The Bunting Order', customer: 'The Dance Troupe',
    stack: [8, 8, 7, 0, 3, 3, 5], target: [3, 8, 3, 8, 0, 7, 5], par: 7,
    hint: 'Brioche and anise alternate like bunting flags — settle the bottom pair, then flip above it.',
  },
  {
    name: 'The Festival Bell', customer: 'Mayor Corin',
    stack: [8, 5, 7, 2, 0, 1, 3], target: [1, 7, 3, 8, 0, 5, 2], par: 8,
    hint: 'Every loaf in the bakery on one ticket, and the bell rings at dawn. Work from the bottom up.',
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

// ---- depth systems (seeded at M1, bound at M4) ----
// Proofing: every flip proofs the loaf that lands on the board
// (the new bottom loaf). Past PROOF_LIMIT it cracks.
export const PROOF_LIMIT = 3;
// Glaze economy: coins bank once per order; spend on protection.
export const GLAZE_COST = 3;   // sesame glaze: one loaf never cracks
export const PEEL_COST = 4;    // second peel: one flip proofs nothing
// Oven schedule: on marked orders, at these flip counts the oven
// door opens and the heat proofs the top loaf.
export function ovenFlips(levelIndex) {
  return { 6: [4], 8: [5], 11: [4, 9] }[levelIndex] || [];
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
