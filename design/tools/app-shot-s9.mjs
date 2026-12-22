// S9 polish shots: 设置 with the 数据 group, restore confirmation, a refused file.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-s9.mjs <round> [--standalone]
import { devices, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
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
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  page.on('pageerror', (err) => errors.push(`${scheme}: ${err.message}`));
  await seedLedger(page);
  const shot = async (name) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${outDir}/${label}-${name}${size}-${scheme}.png` });
  };

  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByTestId('export-backup').waitFor();
  await shot('settings-never');

  const download = page.waitForEvent('download');
  await page.getByTestId('export-backup').click();
  const file = await download;
  const path = `${outDir}/_backup-${scheme}.json`;
  await file.saveAs(path);
  await shot('settings-exported');

  await page.getByTestId('restore-input').setInputFiles(path);
  await shot('restore-confirm');
  await page.locator('ion-alert').filter({ visible: true }).getByRole('button', { name: '取消' }).click();

  writeFileSync(`${outDir}/_bad.json`, '{"hello":1}');
  await page.getByTestId('restore-input').setInputFiles(`${outDir}/_bad.json`);
  await shot('restore-refused');

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
