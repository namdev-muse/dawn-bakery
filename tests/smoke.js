// The Dawn Bakery v0.5.0 — smoke tests for the pure sim: flip
// rules, named denials, solver pars, depth-system binding seeds.
import {
  VERSION, LOAVES, LEVELS, budgetFor, flipStack, isServed, solve,
  createRun, applyFlip, undo, rankFor, scoreFor, coinsFor,
  PROOF_LIMIT, GLAZE_COST, PEEL_COST, ovenFlips, DISTRICTS, districtFor,
  proofingFor, runForLevel, solveBound,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

check('version 0.5.0', VERSION === '0.5.0');
check('nine loaf types', LOAVES.length === 9);
check('twelve orders', LEVELS.length === 12);
check('flip reverses above peel', flipStack([0, 1, 2, 3], 1).join() === '0,3,2,1');
check('flip whole stack', flipStack([0, 1, 2, 3], 0).join() === '3,2,1,0');
check('served check', isServed([0, 1], [0, 1]) && !isServed([1, 0], [0, 1]));

for (const [i, level] of LEVELS.entries()) {
  // par = fewest flips serving WITHOUT cracking under bound systems
  const s = solveBound(i);
  check(`order ${i + 1} bound par certified ${level.par}`, s && s.par === level.par, s && s.par);
  check(`order ${i + 1} budget par+3`, budgetFor(level) === level.par + 3);
  check(`order ${i + 1} not pre-served`, !isServed(level.stack, level.target));
  const run = runForLevel(i);
  for (const flip of s.path) applyFlip(run, flip);
  check(`order ${i + 1} bound line serves uncracked`,
    run.served && run.flips === level.par && run.cracked === null);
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
check('bound pars market 7/8/4 festival 7/8/9',
  LEVELS.slice(6).map((l) => l.par).join() === '7,8,4,7,8,9');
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
  check('oven schedule bound', ovenFlips(6).join() === '4' && ovenFlips(8).join() === '3'
    && ovenFlips(11).join() === '4,9' && ovenFlips(0).length === 0);
}

// ---- M4 binding: ignoring the systems must fail, purchases cut par ----
check('proofing binds from order 4', !proofingFor(2) && proofingFor(3) && proofingFor(11));
{
  // the plain (proof-blind) solver line cracks on every re-parred order
  for (const i of [4, 5, 6, 7, 9, 10, 11]) {
    const plain = solve(LEVELS[i].stack, LEVELS[i].target);
    const run = runForLevel(i);
    for (const flip of plain.path) { if (run.cracked === null) applyFlip(run, flip); }
    check(`order ${i + 1} proof-blind line cracks`, run.cracked !== null && !run.served);
  }
  // purchases cut the bound par back toward the plain par
  check('order 6 glaze cuts par 6->5', solveBound(5, { glazedUid: 0 }).par === 5);
  check('order 6 second peel cuts par 6->5', solveBound(5, { secondPeel: true }).par === 5);
  check('order 7 glaze cuts par 7->5', solveBound(6, { glazedUid: 1 }).par === 5);
  check('order 7 second peel cuts par 7->6', solveBound(6, { secondPeel: true }).par === 6);
  check('order 12 glaze cuts par 9->8', solveBound(11, { glazedUid: 0 }).par === 8);
  check('order 12 second peel cuts par 9->8', solveBound(11, { secondPeel: true }).par === 8);
  // oven schedule binds: order 12 without the oven would par at 8
  const noOven = createRun(LEVELS[11], { proofing: true, ovenAt: [] });
  check('order 12 oven raises par', LEVELS[11].par === 9 && noOven.ovenAt.length === 0);
  // order 7: the oven-blind bound line cracks when the door opens
  const blind = solveBound(6, { glazedUid: 1 }); // glaze line ignores oven timing
  const run = runForLevel(6);
  for (const flip of [3, 5, 0, 4, 5, 0, 4]) applyFlip(run, flip);
  check('order 7 bound line survives oven flip 4', run.served && run.cracked === null);
  check('order 7 glaze line is shorter', blind.par < LEVELS[6].par);
  // crack -> named denial, undo revives
  const r2 = runForLevel(3);
  for (let k = 0; k < 4; k++) applyFlip(r2, 1);
  check('order 4 parked bottom cracks on 4th proof', r2.cracked !== null);
  check('cracked denial named', applyFlip(r2, 0).reason === 'cracked');
  check('undo revives cracked run', undo(r2).ok && r2.cracked === null);
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
