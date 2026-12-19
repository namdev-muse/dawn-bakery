// The Dawn Bakery v0.5.0 — tail check: version strings agree
// everywhere, no placeholder text, required files present, README
// carries the live link + controls, no neon palette leakage.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};
const pkg = JSON.parse(read('package.json'));
check('package version 0.5.0', pkg.version === '0.5.0');
for (const f of ['index.html', 'style.css', 'game.js', 'physics.js', 'README.md',
  'LICENSE', 'favicon.svg', 'docs/DEVLOG.md', 'tests/smoke.js', 'tests/bot.js',
  'tests/render-check.js', 'tests/browser-harness.js', 'tests/screenshots.js']) {
  check('exists ' + f, fs.existsSync(path.join(DIR, f)));
}
check('physics VERSION matches', read('physics.js').includes("VERSION = '0.5.0'"));
check('index cache-busts 0.5.0', read('index.html').includes('?v=0.5.0'));
const all = ['index.html', 'game.js', 'style.css', 'README.md'].map(read).join('\n');
check('no TODO/placeholder/lorem', !/TODO|FIXME|lorem|placeholder/i.test(all));
check('no neon naming', !/neon/i.test(all.replace(/no neon/gi, '')));
check('README live link', read('README.md').includes('https://namdev-muse.github.io/dawn-bakery/'));
check('README controls', /flip/i.test(read('README.md')) && /ticket/i.test(read('README.md')));
check('DEVLOG v0.5.0 entry', read('docs/DEVLOG.md').includes('v0.5.0'));
check('deep-link hooks present', read('game.js').includes('__bakery')
  && read('game.js').includes("params.get('level')"));
check('accessibility toggles wired', read('game.js').includes('set-shake')
  && read('game.js').includes('set-flash'));
console.log(`tail-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
