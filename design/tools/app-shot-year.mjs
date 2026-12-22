// Year in review check: 统计 › 年 on a phone (two text sizes) and a computer.
// Needs `npx vite preview --port 4173`.  node design/tools/app-shot-year.mjs <round>
import { webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seedLedger } from './shot-data.mjs';

const label = process.argv[2] ?? 'y1';
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const errors = [];
const cat = (n) => `00000000-0000-4000-8000-000000000${n}`;
const rest = [2120, 3390, 1680, 1850, 2440, 1710, 2060, 1970, 1590, 2230];
const EXTRA = rest.flatMap((sum, i) => {
  const m = String(i + 1).padStart(2, '0');
  const e = (k, d, type, minor, c, note) => ({
    id: `year-${m}-${k}`, ledgerId: cat('001'), type, amountMinor: minor, currency: 'MYR', categoryId: cat(c), accountId: 'acc-debit',
    accountNameSnapshot: 'Maybank 借记卡', toAccountId: null, toAccountNameSnapshot: null, payerMemberId: 'self', payerNameSnapshot: '我',
    createdByMemberId: 'self', occurredAt: `2026-${m}-${d}T04:00:00.000Z`, note, createdAt: `2026-${m}-${d}T04:00:00.000Z`,
    updatedAt: `2026-${m}-${d}T04:00:00.000Z`, deletedAt: null, deletedByMemberId: null,
  });
  return [
    e('a', '01', 'expense', 150000, 205, '房租'), e('b', '01', 'income', 650000, 301, '工资'),
    e('c', '06', 'expense', Math.round(sum * 45), 201, null), e('d', '14', 'expense', Math.round(sum * 35), 202, null),
    e('e', '03', 'expense', Math.round(sum * 20), i === 1 ? 203 : 204, i === 1 ? '春节机票' : null),
  ];
});

async function run(name, viewport, scheme, size, extra) {
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport, colorScheme: scheme, locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur', ...extra });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    window.Ionic = { config: { animated: false } };
  });
  await seedLedger(page);
  await page.evaluate(async (entries) => {
    const db = await new Promise((res) => {
      const r = indexedDB.open('record-bill');
      r.onsuccess = () => res(r.result);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction(['entries'], 'readwrite');
      entries.forEach((x) => tx.objectStore('entries').put(x));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, EXTRA);
  await page.reload();
  if (size) await page.addStyleTag({ content: `html, html.ios { font: ${size}px/1.3 -apple-system, sans-serif !important; }` });
  await page.getByRole('tab', { name: '统计' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${label}-${name}-month.png` });
  await page.getByRole('radio', { name: '年', exact: true }).click();
  await page.getByTestId('year-facts').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/${label}-${name}-year.png` });
  await browser.close();
}

// Tall phone viewport: the whole page in one picture.
const phone = { width: 393, height: 1500 };
const touch = { deviceScaleFactor: 1.5, isMobile: true, hasTouch: true };
await Promise.all([
  run('phone-light', phone, 'light', 0, touch),
  run('phone-dark', phone, 'dark', 0, touch),
  run('phone-33pt', { width: 393, height: 1900 }, 'light', 33, { ...touch, deviceScaleFactor: 1 }),
  run('desk', { width: 1440, height: 900 }, 'light', 0, {}),
]);
console.log(errors.length ? `ERRORS: ${errors.join(' | ')}` : 'errors: 0');
