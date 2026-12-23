// Layout C check: the app in a computer window (cards, list | calendar, tabs at the bottom)
// and on an iPhone (round category icons). Needs `npx vite preview --port 4173`.
// node design/tools/app-shot-desktop.mjs <round>
import { webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'w1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const errors = [];

async function open(viewport, scheme, extra = {}) {
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport, colorScheme: scheme, locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur', ...extra });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  return { browser, page };
}

for (const scheme of ['light', 'dark']) {
  const { browser, page } = await open({ width: 1440, height: 900 }, scheme);
  const shot = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${outDir}/${label}-${name}-${scheme}.png` });
  };
  await shot('entries');
  const days = page.getByTestId('cal-day').filter({ hasText: /\d/ });
  await days.nth((await days.count()) - 2).click();
  await shot('day');
  await page.locator('.desk-daychip').click();
  const sheet = page.locator('ion-modal.composer-modal').filter({ visible: true });
  await page.locator('.desk-add').click();
  await sheet.getByRole('radio').first().waitFor();
  await page.keyboard.type('18');
  await shot('composer');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '筛选' }).click();
  await shot('filter');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.locator('.entries-search input').fill('Grab');
  await shot('search');
  await page.locator('.entries-search input').fill('');
  await page.getByRole('tab', { name: '统计' }).click();
  await shot('stats');
  await page.getByRole('tab', { name: '账户' }).click();
  await shot('accounts');
  await page.getByRole('tab', { name: '设置' }).click();
  await shot('settings');
  await browser.close();
}

for (const scheme of ['light', 'dark']) {
  const { browser, page } = await open({ width: 393, height: 852 }, scheme, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const shot = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${outDir}/${label}-phone-${name}-${scheme}.png` });
  };
  await shot('entries');
  await page.getByRole('button', { name: '记一笔' }).click();
  await page.locator('ion-modal.composer-modal').filter({ visible: true }).getByRole('radio').first().waitFor();
  await shot('composer');
  await page.locator('ion-modal.composer-modal').filter({ visible: true }).getByRole('button', { name: '取消' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('tab', { name: '账户' }).click();
  await page.locator('.account-row, [data-testid="account-row"]').first().click().catch(() => undefined);
  await shot('account');
  await browser.close();
}
console.log(errors.length ? `ERRORS: ${errors.join(' | ')}` : 'errors: 0');
