// Renders the option C revised mockup (design/design-demos/wide-c2.html) frame by frame.
// node design/tools/shot-wide-b.mjs <round>
import { webkit } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const label = process.argv[2] ?? 'b1';
mkdirSync('design/app-shots', { recursive: true });
const b = await webkit.launch();
const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
await p.goto(pathToFileURL(resolve('design/design-demos/wide-c2.html')).href);
await p.waitForTimeout(800);
for (const id of ['c2-bills', 'c2-day', 'c2-new', 'c2-phone']) {
  await p.locator(`#${id}`).screenshot({ path: `design/app-shots/${label}-${id}.png` });
}
await p.screenshot({ path: `design/app-shots/${label}-board.png`, fullPage: true });
await b.close();
console.log('ok');
