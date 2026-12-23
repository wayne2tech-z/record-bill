// S11: every main screen at the smallest and a very large text size (overlap and clipping
// are judged by eye; the e2e audit already checks overflow and touch targets).
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-s11.mjs <round>
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'r1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const errors = [];

for (const [size, scheme] of [[14, 'light'], [33, 'light'], [33, 'dark']]) {
  const browser = await webkit.launch();
  const context = await browser.newContext({
    ...devices['iPhone 15'],
    viewport: { width: 393, height: 852 },
    colorScheme: scheme,
    locale: 'zh-CN',
    timezoneId: 'Asia/Kuala_Lumpur',
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(`${String(size)}: ${err.message}`));
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  await page.addStyleTag({ content: `html, html.ios { font: ${String(size)}px/1.3 -apple-system, sans-serif !important; }` });
  const shot = async (name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${outDir}/${label}-${name}-${String(size)}pt-${scheme}.png` });
  };
  const sheet = page.locator('ion-modal.composer-modal').filter({ visible: true });

  await shot('entries');
  await page.getByRole('button', { name: '记一笔' }).click();
  await sheet.getByRole('radio').first().waitFor();
  await sheet.getByRole('button', { name: '1', exact: true }).click();
  await sheet.getByRole('button', { name: '2', exact: true }).click();
  await sheet.getByRole('radio').first().click();
  await shot('composer');
  await sheet.getByRole('button', { name: '取消' }).click();
  await page.getByRole('tab', { name: '统计' }).click();
  await shot('stats');
  await page.getByRole('tab', { name: '账户' }).click();
  await shot('accounts');
  await page.getByRole('tab', { name: '设置' }).click();
  await shot('settings');
  await page.getByText('分类', { exact: true }).click();
  await page.getByTestId('category-row').nth(1).click();
  await page.locator('ion-modal.category-editor-modal').filter({ visible: true }).getByRole('button', { name: '上移' }).waitFor();
  await shot('cat-editor');
  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
