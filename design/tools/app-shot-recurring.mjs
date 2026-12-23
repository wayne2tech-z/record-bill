// Recurring bills check: the 「到期了」 card on 账单, the 固定账单 list and its editor.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-recurring.mjs <round>
import { webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'r1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const errors = [];
const id = (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const ym = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);
const [y, m] = ym.split('-').map(Number);
const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
const STAMP = '2026-11-01T00:00:00.000Z';
const R = (i, type, amountMinor, cat, accountId, name, day, mode, handled) => ({
  id: `rrrrrrrr-0000-4000-8000-${String(i).padStart(12, '0')}`, ledgerId: id(1), type, amountMinor, categoryId: id(cat), accountId,
  name, frequency: 'monthly', startDate: `2026-11-${day}`, endDate: null, mode, handledThrough: `${handled}-${day}`,
  createdAt: STAMP.replace('01T', `${String(i + 1).padStart(2, '0')}T`), updatedAt: STAMP,
});
const RULES = [
  R(1, 'expense', 150000, 0x205, 'acc-debit', '房租', '01', 'auto', ym),
  R(2, 'expense', 15000, 0x206, 'acc-debit', 'TNB 电费', '10', 'confirm', prev),
  R(3, 'expense', 12900, 0x20a, 'acc-debit', 'Unifi 宽带', '18', 'confirm', prev),
  R(4, 'expense', 5800, 0x20a, 'acc-tng', '手机月费', '25', 'auto', prev),
  R(5, 'expense', 5290, 0x207, 'acc-credit', 'Netflix', '28', 'auto', prev),
  R(6, 'income', 650000, 0x301, 'acc-debit', '工资', '25', 'auto', prev),
];

async function open(viewport, scheme, extra = {}) {
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport, colorScheme: scheme, locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur', ...extra });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  await page.evaluate(async (rules) => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('record-bill');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction(['recurrings'], 'readwrite');
      rules.forEach((b) => tx.objectStore('recurrings').put(b));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, RULES);
  await page.reload();
  await page.locator('ion-tab-bar').waitFor();
  return { browser, page };
}

for (const scheme of ['light', 'dark']) {
  const { browser, page } = await open({ width: 393, height: 852 }, scheme, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const shot = async (name) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${outDir}/${label}-phone-${name}-${scheme}.png` });
  };
  await shot('due');
  await page.getByTestId('due-row').first().getByRole('button', { name: /^记下/ }).click();
  await shot('record');
  await page.locator('ion-modal.composer-modal').filter({ visible: true }).getByRole('button', { name: '取消' }).click();
  await page.getByRole('tab', { name: '设置' }).click();
  await shot('settings');
  await page.getByText('固定账单', { exact: true }).click();
  await shot('list');
  await page.getByTestId('recurring-row').filter({ hasText: 'Unifi' }).click();
  await shot('edit');
  await browser.close();
}
{
  const { browser, page } = await open({ width: 1440, height: 900 }, 'light');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${outDir}/${label}-desk-due.png` });
  await browser.close();
}
console.log(errors.length ? `ERRORS: ${errors.join(' | ')}` : 'errors: 0');
