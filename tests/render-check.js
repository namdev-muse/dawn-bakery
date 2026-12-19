// The Dawn Bakery v0.3.0 — headless render check: menu over the
// live bakery, solver-line playthroughs of every order via real
// keyboard input, named denial, undo, size sweep, no console errors.
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;

async function waitIdle() {
  await page.waitForFunction(() => !window.__bakery.animating, null, { timeout: 15000 });
  await page.waitForTimeout(120);
}

try {
  await game.goto();
  check('hook reports v0.3.0', await page.evaluate(() => window.__bakery.version) === '0.3.0');
  check('menu shows title', (await page.textContent('#menu-board h1')).includes('Dawn'));
  check('menu cards for 12 orders', await page.locator('#menu-cards .card').count() === 12);
  check('menu district headings x3', await page.locator('#menu-cards .district-head').count() === 3);
  const fit = await page.evaluate(() => {
    const board = document.getElementById('menu-board');
    const r = board.getBoundingClientRect();
    const cards = [...document.querySelectorAll('#menu-cards .card')];
    return {
      noScroll: board.scrollHeight <= board.clientHeight + 1,
      inView: r.top >= 0 && r.bottom <= window.innerHeight,
      lastCardIn: cards[11].getBoundingClientRect().bottom <= window.innerHeight,
    };
  });
  check('12 cards + headings fit 1280x720', fit.noScroll && fit.inView && fit.lastCardIn, JSON.stringify(fit));
  check('pause button labelled in words', (await page.textContent('#btn-pause')).includes('Pause'));
  check('mute button labelled in words', /Sound|Muted/.test(await page.textContent('#btn-mute')));
  check('accessibility toggles present',
    await page.locator('#set-shake').count() === 1 && await page.locator('#set-flash').count() === 1);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));

  for (let i = 0; i < LEVELS.length; i++) {
    await game.goto(`?level=${i + 1}&unlock=1`);
    check(`order ${i + 1} starts in play`, await page.evaluate(() => window.__bakery.screen) === 'play');
    check(`order ${i + 1} ticket lists loaves`,
      await page.locator('#ticket-list li').count() === LEVELS[i].target.length);
    if (i === 6 || i === 9 || i === 11) {
      check(`order ${i + 1} district`, await page.evaluate(() => window.__bakery.district) === (i < 9 ? 1 : 2));
      await page.waitForTimeout(500);
      await game.shot(path.join(SHOTS, `order${i + 1}-active-1280x720.png`));
    }
    if (i === 0) {
      // named denial: flipping the top loaf alone
      await page.evaluate(() => window.__bakery.flip(window.__bakery.stack.length - 1));
      await page.waitForTimeout(250);
      const toast = await page.textContent('#toast');
      check('top-loaf denial toasts by name', /top loaf/.test(toast), toast);
      check('denial costs no flip', await page.evaluate(() => window.__bakery.flips) === 0);
      await game.shot(path.join(SHOTS, 'gameplay-1280x720.png'));
    }
    const { path: flips } = solve(LEVELS[i].stack, LEVELS[i].target);
    for (const flip of flips) {
      await page.keyboard.press(String(flip + 1));
      await waitIdle();
    }
    check(`order ${i + 1} served at par ${LEVELS[i].par}`,
      await page.evaluate(() => window.__bakery.served && window.__bakery.flips === window.__bakery.par));
    await page.waitForTimeout(900);
    check(`order ${i + 1} served card shows`, await page.locator('#served').isVisible());
    if (i === 6 || i === 8 || i === 9) await game.shot(path.join(SHOTS, `order${i + 1}-1280x720.png`));
    if (i === LEVELS.length - 1) await game.shot(path.join(SHOTS, 'served-1280x720.png'));
  }

  // undo + restart through the keyboard
  await game.goto('?level=2&unlock=1');
  await page.keyboard.press('1');
  await waitIdle();
  check('flip counted', await page.evaluate(() => window.__bakery.flips) === 1);
  await page.keyboard.press('u');
  await page.waitForTimeout(200);
  check('undo restores flips', await page.evaluate(() => window.__bakery.flips) === 0);
  await page.keyboard.press('2');
  await waitIdle();
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(300);
  check('restart resets order', await page.evaluate(() => window.__bakery.flips) === 0
    && await page.evaluate(() => window.__bakery.screen) === 'play');

  // size sweep
  for (const [w, h, name] of [[2560, 1080, 'gameplay-2560x1080.png'], [1080, 2340, 'gameplay-1080x2340.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await game.goto('?level=3&unlock=1');
    await page.waitForTimeout(600);
    check(`renders at ${w}x${h}`, await page.evaluate(() => window.__bakery.screen) === 'play');
    await game.shot(path.join(SHOTS, name));
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  check('no console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
summary();
