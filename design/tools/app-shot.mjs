// Polish-loop screenshots of the real app in an emulated iPhone 15 (WebKit).
// Needs `npx vite preview --port 4173` running. Run from the project root:
//   node design/tools/app-shot.mjs <round-label>
// Writes design/app-shots/<label>-<scene>-<light|dark>.png and prints page errors.
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const label = process.argv[2] ?? 'r1';
// --standalone: the home-screen PWA height (no Safari toolbars), 393x852.
const standalone = process.argv.includes('--standalone');
const outDir = 'design/app-shots';
const size = () => (standalone ? '-pwa' : '');
mkdirSync(outDir, { recursive: true });
const base = 'http://localhost:4173/';
const errors = [];

async function tapKeys(sheet, keys) {
  for (const key of keys) {
    await sheet.getByRole('button', { name: key === '.' ? '小数点' : key, exact: true }).click();
  }
}

async function save(sheet) {
  await sheet.getByRole('button', { name: /^记下 RM/ }).click();
  await sheet.waitFor({ state: 'hidden' });
}

async function record(page, { type, amount, category, note }) {
  await page.getByRole('button', { name: '记一笔' }).click();
  const sheet = page.locator('ion-modal.composer-modal');
  await sheet.waitFor({ state: 'visible' });
  if (type) await sheet.locator('ion-segment-button', { hasText: type }).click();
  await tapKeys(sheet, amount);
  if (category) await sheet.getByRole('radio', { name: category }).click();
  if (note) await sheet.locator('.composer-note').fill(note);
  await save(sheet);
}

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
  page.on('pageerror', (e) => errors.push(`${scheme}: ${e.message}`));
  await page.goto(base);
  await page.getByTestId('month-spent').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/${label}-entries-empty${size()}-${scheme}.png` });

  // Composer: blank, then mid-entry (12.5, 餐饮), then transfer mode.
  await page.getByRole('button', { name: '记一笔' }).click();
  const sheet = page.locator('ion-modal.composer-modal');
  await sheet.waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${label}-composer-blank${size()}-${scheme}.png` });
  await tapKeys(sheet, '12.5');
  await page.screenshot({ path: `${outDir}/${label}-composer-needs-category${size()}-${scheme}.png` });
  await sheet.getByRole('radio', { name: '餐饮' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/${label}-composer-ready${size()}-${scheme}.png` });
  await sheet.locator('ion-segment-button', { hasText: '转账' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/${label}-composer-transfer${size()}-${scheme}.png` });
  await sheet.locator('ion-segment-button', { hasText: '支出' }).click();
  await save(sheet);

  await record(page, { amount: '18', category: '交通', note: 'Grab 上班' });
  await record(page, { type: '收入', amount: '6500', category: '工资' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${label}-entries-after${size()}-${scheme}.png` });

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
console.log('errors: 0');
