// S10 polish shots: first-launch notices, 账单 banners, settings with 我 and 示例数据.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-s10.mjs <round> [--standalone]
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'r1';
const standalone = process.argv.includes('--standalone');
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const size = standalone ? '-pwa' : '';
const errors = [];
const base = 'http://localhost:4173/';

for (const scheme of ['light', 'dark']) {
  const browser = await webkit.launch();
  const newPage = async () => {
    const context = await browser.newContext({
      ...devices['iPhone 15'],
      ...(standalone ? { viewport: { width: 393, height: 852 } } : {}),
      colorScheme: scheme,
      locale: 'zh-CN',
      timezoneId: 'Asia/Kuala_Lumpur',
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(`${scheme}: ${err.message}`));
    return page;
  };
  const shot = async (page, name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outDir}/${label}-${name}${size}-${scheme}.png` });
  };

  // 1. First launch in Safari.
  let page = await newPage();
  await page.goto(base);
  await page.getByTestId('install-guide').waitFor();
  await shot(page, 'first-safari');
  await page.getByRole('button', { name: '先在浏览器里看看' }).click();
  await page.getByTestId('browser-banner').waitFor();
  await shot(page, 'browser-banner');

  // 2. First launch from the home screen.
  page = await newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }));
  await page.goto(base);
  await page.getByTestId('home-notice').waitFor();
  await shot(page, 'first-home');

  // 3. Backup reminder (40 days since first launch) on the real ledger, home-screen mode.
  page = await newPage();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('shot')) {
      sessionStorage.setItem('shot', '1');
      localStorage.setItem(
        'record-bill.preferences.v1',
        JSON.stringify({ firstLaunchNoticeSeen: true, firstLaunchAt: new Date(Date.now() - 40 * 86400000).toISOString() }),
      );
    }
  });
  await seedLedger(page);
  await page.getByTestId('backup-reminder').waitFor();
  await shot(page, 'reminder');

  // 4. Settings with 我 and 示例数据.
  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByTestId('display-name').waitFor();
  await shot(page, 'settings-full');
  const content = page.locator('ion-content').filter({ visible: true });
  await content.evaluate((el) => el.scrollToPoint(0, 600));
  await shot(page, 'settings-bottom');

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
