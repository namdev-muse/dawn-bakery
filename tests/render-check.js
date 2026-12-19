// The Dawn Bakery v0.5.0 — headless render check: menu over the
// live bakery, solver-line playthroughs of every order via real
// keyboard input, named denial, undo, size sweep, no console errors.
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solveBound } from '../physics.js';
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
  check('hook reports v0.5.0', await page.evaluate(() => window.__bakery.version) === '0.5.0');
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
      check('budget pips match budget', await page.locator('#hud-pips .pip').count()
        === await page.evaluate(() => window.__bakery.budget));
      check('par pip ringed', await page.locator('#hud-pips .pip.par').count() === 1);
      // named denial: flipping the top loaf alone
      await page.evaluate(() => window.__bakery.flip(window.__bakery.stack.length - 1));
      await page.waitForTimeout(250);
      const toast = await page.textContent('#toast');
      check('top-loaf denial toasts by name', /top loaf/.test(toast), toast);
      check('denial costs no flip', await page.evaluate(() => window.__bakery.flips) === 0);
      await game.shot(path.join(SHOTS, 'gameplay-1280x720.png'));
    }
    const { path: flips } = solveBound(i);
    for (const flip of flips) {
      await page.keyboard.press(String(flip + 1));
      await waitIdle();
    }
    check(`order ${i + 1} served at bound par ${LEVELS[i].par} uncracked`,
      await page.evaluate(() => window.__bakery.served && window.__bakery.flips === window.__bakery.par
        && window.__bakery.cracked === null));
    if (i === 3) {
      const sys = await page.textContent('#ticket-systems');
      check('order 4 systems live on ticket', /Sesame glaze/.test(sys) && /Second peel/.test(sys), sys);
    }
    if (i === 6) {
      check('order 7 oven schedule on hook',
        JSON.stringify(await page.evaluate(() => window.__bakery.ovenAt)) === '[4]');
    }
    await page.waitForTimeout(900);
    check(`order ${i + 1} served card shows`, await page.locator('#served').isVisible());
    if (i === 6 || i === 8 || i === 9) await game.shot(path.join(SHOTS, `order${i + 1}-1280x720.png`));
    if (i === LEVELS.length - 1) await game.shot(path.join(SHOTS, 'served-1280x720.png'));
  }

  // crack: park the bottom loaf on order 4, flip above it 4 times
  await game.goto('?level=4&unlock=1');
  for (let k = 0; k < 4; k++) { await page.keyboard.press('2'); await waitIdle(); }
  check('cracked loaf named in toast', /cracked/.test(await page.textContent('#toast')));
  await game.shot(path.join(SHOTS, 'cracked-1280x720.png'));
  await page.waitForFunction(() => window.__bakery.flips === 0 && window.__bakery.cracked === null,
    null, { timeout: 8000 });
  check('crack auto-restarts the order free', true);

  // purchases: seed coins, glaze order 6 bottom loaf, peel order 7;
  // both persist across a restart and cut the served line
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('dawn-bakery-save-v1') || '{}');
    save.coins = 20; localStorage.setItem('dawn-bakery-save-v1', JSON.stringify(save));
  });
  await game.goto('?level=6&unlock=1');
  await page.click('#btn-glaze');
  await page.keyboard.press('1'); // glaze the bottom loaf (uid 0)
  await page.waitForTimeout(250);
  check('glaze bought + applied', await page.evaluate(() => window.__bakery.glazedUid) === 0);
  check('glaze cost deducted', await page.evaluate(() => window.__bakery.coins) === 17);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(300);
  check('glaze persists across restart', await page.evaluate(() => window.__bakery.glazedUid) === 0);
  await game.shot(path.join(SHOTS, 'order6-glazed-1280x720.png'));
  for (const flip of solveBound(5, { glazedUid: 0 }).path) {
    await page.keyboard.press(String(flip + 1)); await waitIdle();
  }
  check('order 6 glazed line serves at par 5',
    await page.evaluate(() => window.__bakery.served && window.__bakery.flips === 5));
  await game.goto('?level=7&unlock=1');
  await page.click('#btn-peel');
  await page.waitForTimeout(250);
  check('second peel bought', await page.evaluate(() => window.__bakery.secondPeel));
  // oven telegraph shot: three flips in, door opens on flip 4
  for (const flip of solveBound(6, { secondPeel: true }).path.slice(0, 3)) {
    await page.keyboard.press(String(flip + 1)); await waitIdle();
  }
  await game.shot(path.join(SHOTS, 'order7-oven-1280x720.png'));
  for (const flip of solveBound(6, { secondPeel: true }).path.slice(3)) {
    await page.keyboard.press(String(flip + 1)); await waitIdle();
  }
  check('order 7 peel line serves at 6 through oven flip',
    await page.evaluate(() => window.__bakery.served && window.__bakery.flips === 6
      && window.__bakery.peelUsed));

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
    if (h > w) {
      const overlap = await page.evaluate(() => {
        const a = document.getElementById('ticket').getBoundingClientRect();
        const b = document.getElementById('hud').getBoundingClientRect();
        return a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left;
      });
      check('portrait ticket clears the HUD', !overlap);
    }
    await game.shot(path.join(SHOTS, name));
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  check('no console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
summary();
