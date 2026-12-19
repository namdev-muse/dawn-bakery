// The Dawn Bakery v0.3.0 — bot gates: random-flip (0/500 seeded
// per order), no-input, always-top and always-bottom bots must
// fail every order; the solver line serves at par.
import { LEVELS, createRun, applyFlip, solve, mulberry32 } from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

for (const [i, level] of LEVELS.entries()) {
  const n = i + 1;
  let randomWins = 0;
  for (let seed = 0; seed < 500; seed++) {
    const rand = mulberry32(seed * 7919 + n);
    const run = createRun(level);
    while (run.flips < run.budget && !run.served) {
      applyFlip(run, Math.floor(rand() * (level.stack.length - 1)));
    }
    if (run.served) randomWins++;
  }
  check(`order ${n} random-flip bot 0/500`, randomWins === 0, randomWins);

  const idle = createRun(level);
  check(`order ${n} no-input fails`, !idle.served);

  for (const [label, pick] of [
    ['always-bottom', () => 0],
    ['always-second', () => 1],
  ]) {
    const run = createRun(level);
    while (run.flips < run.budget && !run.served) applyFlip(run, pick());
    check(`order ${n} ${label} bot fails`, !run.served);
  }

  const s = solve(level.stack, level.target);
  const run = createRun(level);
  for (const flip of s.path) applyFlip(run, flip);
  check(`order ${n} solver line serves at par ${level.par}`,
    run.served && run.flips === level.par);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
