// The Dawn Bakery v0.1.0 — shared headless-browser harness for
// render-check / tail-check / screenshots. Serves the game dir over
// local HTTP and launches headless Firefox (headless Chromium
// throttles rAF in this VM; PW_BROWSER=chromium overrides).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = [
    '../node_modules/playwright-core',
    '../../carillon/node_modules/playwright-core',
    '../../hearthloom/node_modules/playwright-core',
  ];
  for (const c of candidates) {
    try { return require(fileURLToPath(new URL(c, import.meta.url))); } catch { /* try next */ }
  }
  throw new Error('playwright-core not found (looked in dawn-bakery, carillon, hearthloom node_modules)');
}

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/plain',
};

export function makeChecker(label) {
  let passed = 0, failed = 0;
  const failures = [];
  function check(name, cond, extra) {
    if (cond) { passed++; console.log('  PASS ' + name); }
    else {
      failed++; failures.push(name);
      console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : ''));
    }
  }
  function summary() {
    console.log(`\n${label}: ${passed}/${passed + failed} passed`);
    if (failed) process.exitCode = 1;
    return { passed, failed, failures };
  }
  return { check, summary };
}

export async function launchGame({ width = 1280, height = 720 } = {}) {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const file = path.join(GAME_DIR, rel);
    if (!file.startsWith(GAME_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const pw = loadPlaywright();
  const useChromium = process.env.PW_BROWSER === 'chromium';
  const browser = useChromium
    ? await pw.chromium.launch({ args: ['--no-sandbox'] })
    : await pw.firefox.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width, height }, timezoneId: 'Asia/Bangkok',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(String(err)));
  const base = `http://127.0.0.1:${port}/`;
  async function goto(query = '') {
    await page.goto(base + query, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bakery, null, { timeout: 30000 });
    await page.waitForTimeout(800);
  }
  async function shot(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      await page.screenshot({ timeout: 30000, path: file });
      return true;
    } catch (err) {
      console.log(`  (screenshot ${path.basename(file)} unavailable: ${err.message.split('\n')[0]})`);
      return false;
    }
  }
  async function close() {
    await browser.close().catch(() => {});
    server.close();
  }
  return { page, context, browser, errors, goto, shot, close, base };
}
