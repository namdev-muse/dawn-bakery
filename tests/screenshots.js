// The Dawn Bakery v0.4.0 — capture menu + active-play shots into
// docs/screenshots/ for README + eye inspection.
import { launchGame } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const game = await launchGame({ width: 1280, height: 720 });
try {
  await game.goto();
  await game.page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 10, 12]) {
    await game.goto(`?level=${n}&unlock=1`);
    await game.page.waitForTimeout(700);
    await game.shot(path.join(SHOTS, n === 1 ? 'gameplay-1280x720.png' : `order${n}-1280x720.png`));
  }
  // motion sequence: peel line -> flip arc -> landed
  await game.goto('?level=1&unlock=1');
  await game.page.waitForTimeout(600);
  await game.page.mouse.move(768, 470);
  await game.page.waitForTimeout(250);
  await game.shot(path.join(SHOTS, 'motion-1-peel.png'));
  await game.page.keyboard.press('3');
  await game.page.waitForTimeout(200);
  await game.shot(path.join(SHOTS, 'motion-2-flip.png'));
  await game.page.waitForTimeout(650);
  await game.shot(path.join(SHOTS, 'motion-3-landed.png'));
  console.log('screenshots: done, errors=' + game.errors.length);
} finally { await game.close(); }
