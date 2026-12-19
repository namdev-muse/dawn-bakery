// The Dawn Bakery v0.3.0 — smoke tests for the pure sim: flip
// rules, named denials, solver pars, depth-system binding seeds.
import {
  VERSION, LOAVES, LEVELS, budgetFor, flipStack, isServed, solve,
  createRun, applyFlip, undo, rankFor, scoreFor, coinsFor,
  PROOF_LIMIT, GLAZE_COST, PEEL_COST, ovenFlips, DISTRICTS, districtFor,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

check('version 0.3.0', VERSION === '0.3.0');
check('nine loaf types', LOAVES.length === 9);
check('twelve orders', LEVELS.length === 12);
check('flip reverses above peel', flipStack([0, 1, 2, 3], 1).join() === '0,3,2,1');
check('flip whole stack', flipStack([0, 1, 2, 3], 0).join() === '3,2,1,0');
check('served check', isServed([0, 1], [0, 1]) && !isServed([1, 0], [0, 1]));

for (const [i, level] of LEVELS.entries()) {
  const s = solve(level.stack, level.target);
  check(`order ${i + 1} par certified ${level.par}`, s && s.par === level.par, s && s.par);
  check(`order ${i + 1} budget par+3`, budgetFor(level) === level.par + 3);
  check(`order ${i + 1} not pre-served`, !isServed(level.stack, level.target));
  const run = createRun(level);
  for (const flip of s.path) applyFlip(run, flip);
  check(`order ${i + 1} solver line serves`, run.served && run.flips === level.par);
}

// named denials cost nothing
{
  const run = createRun(LEVELS[0]);
  const top = applyFlip(run, run.stack.length - 1);
  check('top-loaf denial named', !top.ok && top.reason === 'top-loaf' && run.flips === 0);
  const none = applyFlip(run, 99);
  check('no-loaf denial named', !none.ok && none.reason === 'no-loaf' && run.flips === 0);
  const s = solve(LEVELS[0].stack, LEVELS[0].target);
  for (const flip of s.path) applyFlip(run, flip);
  const after = applyFlip(run, 0);
  check('already-served denial named', !after.ok && after.reason === 'already-served');
}
{
  const run = createRun(LEVELS[0]);
  run.flips = run.budget;
  const over = applyFlip(run, 0);
  check('over-budget denial named', !over.ok && over.reason === 'over-budget');
}
{
  const run = createRun(LEVELS[1]);
  const before = run.stack.map((l) => l.type).join();
  applyFlip(run, 0);
  const u = undo(run);
  check('undo restores stack', u.ok && run.stack.map((l) => l.type).join() === before && run.flips === 0);
  check('undo empty named', !undo(run).ok);
}

// orders 4-6 carry duplicate loaf types (twins are interchangeable)
for (const i of [3, 4, 5]) {
  const types = LEVELS[i].target;
  check(`order ${i + 1} has duplicate types`, new Set(types).size < types.length);
  check(`order ${i + 1} stack is a permutation of target`,
    [...LEVELS[i].stack].sort().join() === [...types].sort().join());
}
// three mornings: districts partition the twelve orders, loaf sets shift
check('three districts cover 12 orders',
  DISTRICTS.length === 3 && DISTRICTS[0].first === 0 && DISTRICTS[2].last === 11
  && districtFor(0) === 0 && districtFor(6) === 1 && districtFor(9) === 2 && districtFor(11) === 2);
check('market orders carry marigold, no anise yet',
  LEVELS.slice(6, 9).every((l) => l.target.includes(7) && !l.target.includes(8)));
check('festival orders carry anise',
  LEVELS.slice(9, 12).every((l) => l.target.includes(8)));
check('village orders carry neither new loaf',
  LEVELS.slice(0, 6).every((l) => !l.target.includes(7) && !l.target.includes(8)));
check('orders 7-12 stack is a permutation of target',
  LEVELS.slice(6).every((l) => [...l.stack].sort().join() === [...l.target].sort().join()));
check('sawtooth pars market 5/7/4 festival 6/7/8',
  LEVELS.slice(6).map((l) => l.par).join() === '5,7,4,6,7,8');
check('orders 1-3 all distinct types',
  LEVELS.slice(0, 3).every((l) => new Set(l.target).size === l.target.length));
check('rank S at par', rankFor(LEVELS[0], LEVELS[0].par) === 'S');
check('rank A at par+1', rankFor(LEVELS[0], LEVELS[0].par + 1) === 'A');
check('rank B beyond', rankFor(LEVELS[0], LEVELS[0].par + 3) === 'B');
check('score falls with flips', scoreFor(LEVELS[0], 5) > scoreFor(LEVELS[0], 8));
check('coins bank spare budget', coinsFor(LEVELS[0], 5) === 3 && coinsFor(LEVELS[0], 8) === 0);

// depth systems: proofing cracks, glaze protects, peel spares, oven heats top
{
  const level = LEVELS[1];
  const run = createRun(level, { proofing: true });
  // flip index 0 repeatedly: bottom loaf alternates, proof spreads
  let cracked = false;
  for (let i = 0; i < 12 && !cracked; i++) {
    run.budget = 99;
    const r = applyFlip(run, 0);
    if (r.events.some((e) => e.type === 'cracked')) cracked = true;
  }
  check('proofing eventually cracks a loaf', cracked);
  check('proof limit is 3', PROOF_LIMIT === 3);
}
{
  const run = createRun(LEVELS[1], { proofing: true, glazedUid: 0 });
  run.budget = 99;
  for (let i = 0; i < 6; i++) applyFlip(run, 0);
  check('glazed loaf never proofs', !run.proof[0]);
  check('glaze/peel costs', GLAZE_COST === 3 && PEEL_COST === 4);
}
{
  const run = createRun(LEVELS[1], { proofing: true, secondPeel: true });
  const r = applyFlip(run, 0);
  check('second peel proofs nothing once',
    r.events.some((e) => e.type === 'second-peel') && Object.keys(run.proof).length === 0);
  applyFlip(run, 0);
  check('second peel spent after one flip', Object.keys(run.proof).length === 1);
}
{
  const run = createRun(LEVELS[1], { proofing: true, ovenAt: [1] });
  const r = applyFlip(run, 1);
  check('oven door proofs top loaf',
    r.events.some((e) => e.type === 'oven-door')
    && r.events.some((e) => e.type === 'proof' && e.why === 'oven'));
  check('oven schedule seeded', ovenFlips(11).length === 2 && ovenFlips(0).length === 0);
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
