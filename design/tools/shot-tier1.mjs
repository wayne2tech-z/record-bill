// Renders the first-tier mockup (design/design-demos/tier1.html) frame by frame.
// node design/tools/shot-tier1.mjs <round>
import { webkit } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const label = process.argv[2] ?? 't1';
mkdirSync('design/app-shots', { recursive: true });
const b = await webkit.launch();
const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
await p.goto(pathToFileURL(resolve('design/design-demos/tier1.html')).href);
await p.waitForTimeout(800);
for (const sel of ['.sect:nth-of-type(1)', '.sect:nth-of-type(2)', '.sect:nth-of-type(3)']) {
  const i = sel.match(/\d/)[0];
  await p.locator(sel).screenshot({ path: `design/app-shots/${label}-s${i}.png` });
}
await p.screenshot({ path: `design/app-shots/${label}-board.png`, fullPage: true });
await b.close();
console.log('ok');
