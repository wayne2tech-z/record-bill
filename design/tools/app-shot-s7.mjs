// S7 polish shots: 设置, 分类 list, new-category editor, editing a used category.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-s7.mjs <round> [--standalone]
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
  const editor = page.locator('ion-modal.category-editor-modal').filter({ visible: true });

  await page.getByRole('tab', { name: '设置' }).click();
  await shot('settings');
  await page.getByText('分类', { exact: true }).click();
  await page.getByTestId('category-list').waitFor();

  // Hide one so the list shows the 已隐藏 state.
  await page.getByTestId('category-row').filter({ hasText: '教育' }).click();
  await editor.locator('ion-toggle').click();
  await editor.getByRole('button', { name: '保存' }).click();
  await editor.waitFor({ state: 'detached' }).catch(() => {});
  await shot('categories');

  await page.getByRole('button', { name: '新分类' }).click();
  await editor.getByPlaceholder('比如：宠物').fill('宠物');
  await editor.getByRole('radio', { name: '爪印' }).click();
  await shot('category-new');
  await editor.getByRole('button', { name: '取消' }).click();

  await page.getByTestId('category-row').filter({ hasText: '餐饮' }).click();
  await shot('category-used');
  await editor.getByRole('button', { name: '取消' }).click();

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
