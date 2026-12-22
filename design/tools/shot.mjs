// Screenshot a design prototype for the polish loop (stand-in for huashu-design's polish.py,
// which needs Python). Run from the project root:
//   node design/tools/shot.mjs design/design-demos/dir-1.html design/design-demos/shots/dir-1-r1 [--dark]
// Writes <prefix>-board.png (full page) and <prefix>-tile-N.png (one per 1000px of height),
// and prints page errors. Exit code 1 if the page threw.
import { webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , htmlPath, prefix, ...flags] = process.argv;
if (!htmlPath || !prefix) {
  console.error('usage: node design/tools/shot.mjs <page.html> <outPrefix> [--dark] [--width 1600]');
  process.exit(2);
}
const dark = flags.includes('--dark');
const widthFlag = flags.indexOf('--width');
const width = widthFlag >= 0 ? Number(flags[widthFlag + 1]) : 1600;
const tileHeight = 1000;

mkdirSync(dirname(resolve(prefix)), { recursive: true });
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width, height: tileHeight }, colorScheme: dark ? 'dark' : 'light' });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
});

const url = pathToFileURL(resolve(htmlPath)).href + (dark ? '?theme=dark' : '');
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500); // Babel compiles in the browser, and web fonts settle.

const full = `${prefix}-board.png`;
await page.screenshot({ path: full, fullPage: true });
const height = await page.evaluate(() => document.documentElement.scrollHeight);
const tiles = [];
for (let y = 0, i = 1; y < height; y += tileHeight, i++) {
  const path = `${prefix}-tile-${i}.png`;
  await page.screenshot({ path, fullPage: true, clip: { x: 0, y, width, height: Math.min(tileHeight, height - y) } });
  tiles.push(path);
}
await browser.close();

console.log(`board: ${full} (${width}x${height})`);
for (const t of tiles) console.log(`tile:  ${t}`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
console.log('errors: 0');
