// Composer sheet height check: home-screen iPhone 15 (393x852 with a 59pt notch area),
// plus the Safari-tab height. Measures the empty space inside the sheet.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-composer-height.mjs <round>
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'h1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });

for (const [name, height, top, bottom, size] of [
  ['home', 852, 59, 34, 17],
  ['home-14pt', 852, 59, 34, 14],
  ['home-33pt', 852, 59, 34, 33],
  ['safari', 659, 0, 0, 17],
  ['se', 667, 20, 0, 17],
]) {
  const browser = await webkit.launch();
  const context = await browser.newContext({
    ...devices['iPhone 15'],
    viewport: { width: 393, height },
    locale: 'zh-CN',
    timezoneId: 'Asia/Kuala_Lumpur',
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  await page.addStyleTag({
    content: `:root { --ion-safe-area-top: ${top}px; --ion-safe-area-bottom: ${bottom}px; }
      html, html.ios { font: ${size}px/1.3 -apple-system, sans-serif !important; }`,
  });
  const sheet = page.locator('ion-modal.composer-modal').filter({ visible: true });
  await page.getByRole('button', { name: '记一笔' }).click();
  await sheet.getByRole('radio').first().waitFor();
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const modal = [...document.querySelectorAll('ion-modal.composer-modal')].find((x) => x.offsetParent !== null || getComputedStyle(x).display !== 'none');
    const wrap = modal.shadowRoot.querySelector('.modal-wrapper').getBoundingClientRect();
    const r = (s) => modal.querySelector(s)?.getBoundingClientRect();
    const mid = r('.composer-middle'), meta = r('.composer-meta'), keys = r('.composer-keys');
    const midEl = modal.querySelector('.composer-middle');
    return {
      sheetTop: Math.round(wrap.top), sheetH: Math.round(wrap.height),
      gapAboveMeta: Math.round(meta.top - mid.bottom),
      keyH: Math.round(modal.querySelector('.composer-key').getBoundingClientRect().height),
      midScrolls: midEl.scrollHeight > midEl.clientHeight + 1,
      keysBottom: Math.round(keys.bottom),
    };
  });
  console.log(name, JSON.stringify(m));
  await page.screenshot({ path: `${outDir}/${label}-composer-${name}.png` });
  await browser.close();
}
