// S8 polish shots: 统计 top, ranking, a past month, drill-down.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-s8.mjs <round> [--standalone]
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'r1';
const standalone = process.argv.includes('--standalone');
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const size = standalone ? '-pwa' : '';
const errors = [];

for (const scheme of ['light', 'dark']) {
  const browser = await webkit.launch();
  const context = await browser.newContext({
    ...devices['iPhone 15'],
    ...(standalone ? { viewport: { width: 393, height: 852 } } : {}),
    colorScheme: scheme,
    locale: 'zh-CN',
    timezoneId: 'Asia/Kuala_Lumpur',
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(`${scheme}: ${err.message}`));
  await seedLedger(page);
  const shot = async (name) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${outDir}/${label}-${name}${size}-${scheme}.png` });
  };
  const content = page.locator('ion-content').filter({ visible: true });

  await page.getByRole('tab', { name: '统计' }).click();
  await page.getByTestId('stats-month').waitFor();
  await shot('stats-top');
  await content.evaluate((el) => el.scrollToPoint(0, 520));
  await shot('stats-ranking');
  await content.evaluate((el) => el.scrollToPoint(0, 0));

  await page.locator('.trend-col').nth(4).click();
  await shot('stats-november');
  await page.locator('.trend-col').nth(5).click();

  await page.getByTestId('ranking-row').filter({ hasText: '餐饮' }).click();
  await page.getByTestId('drill-total').waitFor();
  await shot('drill');

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
