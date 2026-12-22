// Budgets check: the 账单 summary against a budget and the 预算 page, phone and computer.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-budget.mjs <round>
import { webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'b1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const errors = [];
const id = (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const month = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);
const BUDGETS = [
  [null, 400000], [id(0x201), 80000], [id(0x204), 20000], [id(0x202), 60000], [id(0x203), 30000], [id(0x207), 20000],
].map(([categoryId, amountMinor], i) => ({
  id: `bbbbbbbb-0000-4000-8000-${String(i).padStart(12, '0')}`, ledgerId: id(1), month, categoryId, amountMinor,
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
}));

async function open(viewport, scheme, extra = {}) {
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport, colorScheme: scheme, locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur', ...extra });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  await page.evaluate(async (budgets) => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('record-bill');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction(['budgets'], 'readwrite');
      budgets.forEach((b) => tx.objectStore('budgets').put(b));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, BUDGETS);
  await page.reload();
  await page.locator('ion-tab-bar').waitFor();
  return { browser, page };
}

async function phone(name, scheme, size) {
  const { browser, page } = await open({ width: 393, height: 852 }, scheme, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (size) await page.addStyleTag({ content: `html, html.ios { font: ${size}px/1.3 -apple-system, sans-serif !important; }` });
  const shot = async (part) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${outDir}/${label}-${name}-${part}.png` });
  };
  await page.getByRole('button', { name: '预算' }).first().click();
  await shot('page');
  await page.getByTestId('budget-row').first().click();
  await shot('sheet');
  await browser.close();
}
async function desk() {
  const { browser, page } = await open({ width: 1440, height: 900 }, 'light');
  await page.getByRole('button', { name: '预算' }).first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/${label}-desk-page.png` });
  await page.getByRole('button', { name: /^改总预算/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/${label}-desk-sheet.png` });
  await browser.close();
}
await Promise.all([phone('light', 'light', 0), phone('dark', 'dark', 0), phone('33pt', 'light', 33), desk()]);
console.log(errors.length ? `ERRORS: ${errors.join(' | ')}` : 'errors: 0');
