// S6 polish shots: 账户 list, detail, editor, archive. Needs `npx vite preview --port 4173`.
//   node design/tools/app-shot-s6.mjs <round> [--standalone]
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

  await page.getByRole('tab', { name: '账户' }).click();
  await page.getByTestId('net-worth').waitFor();
  await shot('accounts');

  await page.getByTestId('account-row').filter({ hasText: '信用卡' }).click();
  await page.getByTestId('account-detail-balance').waitFor();
  await shot('detail-credit');

  await page.getByRole('button', { name: '编辑' }).click();
  await shot('editor-edit');
  await page.locator('ion-modal.account-editor-modal').getByRole('button', { name: '取消' }).click();

  await page.getByRole('button', { name: '归档' }).click();
  await shot('archive-alert');
  await page.locator('ion-alert').getByRole('button', { name: '取消' }).click();

  await page.getByRole('button', { name: '账户' }).first().click();
  await page.getByTestId('net-worth').waitFor();
  await page.getByRole('button', { name: '加账户' }).click();
  await shot('editor-new');
  await page.locator('ion-modal.account-editor-modal').getByRole('button', { name: '取消' }).click();

  await page.getByRole('button', { name: '转账' }).click();
  await shot('transfer');

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
