// S5 polish shots: the 账单 timeline with the December ledger from design/spec.md.
// Needs `npx vite preview --port 4173`. Run from the project root:
//   node design/tools/app-shot-s5.mjs <round> [--standalone]
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const label = process.argv[2] ?? 'r1';
const standalone = process.argv.includes('--standalone');
const outDir = 'design/app-shots';
mkdirSync(outDir, { recursive: true });
const size = standalone ? '-pwa' : '';
const errors = [];

const L = '00000000-0000-4000-8000-000000000001';
const CASH = '00000000-0000-4000-8000-000000000101';
const cat = (n) => `00000000-0000-4000-8000-000000000${n}`;
const C = { dining: cat(201), groceries: cat(202), transport: cat(203), shopping: cat(204), housing: cat(205), utilities: cat(206), fun: cat(207), telecom: cat('20a'), salary: cat(301), invest: cat(303) };
const A = { cash: CASH, debit: 'acc-debit', credit: 'acc-credit', tng: 'acc-tng' };
const NAMES = { [A.cash]: '现金', [A.debit]: 'Maybank 借记卡', [A.credit]: 'Maybank 信用卡', [A.tng]: "Touch 'n Go" };

const at = (d, t) => new Date(`2026-12-${d}T${t}:00+08:00`).toISOString();
let n = 0;
const e = (type, amountMinor, when, category, account, note = null, extra = {}) => ({
  id: `shot-${String(++n).padStart(4, '0')}`,
  ledgerId: L,
  type,
  amountMinor,
  currency: 'MYR',
  categoryId: type === 'transfer' ? null : category,
  accountId: account,
  accountNameSnapshot: NAMES[account],
  toAccountId: null,
  toAccountNameSnapshot: null,
  payerMemberId: 'self',
  payerNameSnapshot: '我',
  createdByMemberId: 'self',
  occurredAt: when,
  note,
  createdAt: when,
  updatedAt: when,
  deletedAt: null,
  deletedByMemberId: null,
  ...extra,
});

const ENTRIES = [
  e('expense', 950, at('21', '12:15'), C.dining, A.cash, '午餐 椰浆饭'),
  e('expense', 1800, at('21', '08:40'), C.transport, A.tng, 'Grab 上班'),
  e('expense', 3600, at('20', '19:30'), C.fun, A.credit, '电影《长夜》'),
  e('expense', 12640, at('20', '16:05'), C.groceries, A.debit, "Lotus's 买菜"),
  e('expense', 650, at('20', '09:10'), C.dining, A.cash, '早餐 Roti canai'),
  e('expense', 8800, at('19', '20:20'), C.dining, A.credit, '晚餐 火锅'),
  e('expense', 1280, at('19', '15:45'), C.shopping, A.tng, '7-Eleven 零食'),
  e('expense', 12900, at('18', '18:00'), C.telecom, A.debit, 'Unifi 宽带'),
  e('expense', 1290, at('18', '08:30'), C.dining, A.tng, '咖啡'),
  e('expense', 14235, at('15', '10:00'), C.utilities, A.debit, 'TNB 电费'),
  e('income', 30000, at('12', '09:00'), C.invest, A.debit, '定存利息'),
  e('expense', 62540, at('10', '13:00'), C.dining, A.credit),
  e('transfer', 10000, at('10', '08:00'), null, A.debit, 'TNG 充值', { toAccountId: A.tng, toAccountNameSnapshot: NAMES[A.tng] }),
  e('expense', 15000, at('09', '09:00'), C.transport, A.tng),
  e('expense', 10000, at('08', '21:00'), C.fun, A.credit),
  e('expense', 35980, at('07', '11:00'), C.groceries, A.debit),
  e('expense', 9600, at('06', '15:00'), C.shopping, A.credit),
  e('expense', 150000, at('01', '10:00'), C.housing, A.debit, '房租'),
  e('income', 650000, at('01', '09:00'), C.salary, A.debit, '工资'),
  // November, so the big number has its reference (11 月全月 RM 3,895.20).
  e('expense', 389520, new Date('2026-11-15T12:00:00+08:00').toISOString(), C.housing, A.debit, '11 月合计'),
];
const ACCOUNTS = [
  [A.debit, 'Maybank 借记卡', 'debitCard', 37770],
  [A.credit, 'Maybank 信用卡', 'creditCard', -29990],
  [A.tng, "Touch 'n Go", 'eWallet', 15050],
].map(([id, name, type, initialBalanceMinor], i) => ({
  id, ledgerId: L, name, type, initialBalanceMinor, currency: 'MYR', isArchived: false, sortOrder: i + 1,
  createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z',
}));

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
  await page.goto('http://localhost:4173/');
  await page.getByTestId('month-spent').waitFor();
  await page.evaluate(async ({ accounts, entries }) => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('record-bill');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction(['accounts', 'entries'], 'readwrite');
      accounts.forEach((a) => tx.objectStore('accounts').put(a));
      entries.forEach((x) => tx.objectStore('entries').put(x));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, { accounts: ACCOUNTS, entries: ENTRIES });
  await page.reload();
  await page.getByTestId('timeline').waitFor();
  await page.waitForTimeout(500);
  const shot = (name) => page.screenshot({ path: `${outDir}/${label}-${name}${size}-${scheme}.png` });

  await shot('timeline-top');
  await page.locator('ion-content').first().evaluate((el) => el.scrollToPoint(0, 700));
  await page.waitForTimeout(300);
  await shot('timeline-scrolled');
  await page.locator('ion-content').first().evaluate((el) => el.scrollToPoint(0, 0));

  await page.locator('ion-item-sliding').first().evaluate((el) => el.open('end'));
  await page.waitForTimeout(400);
  await shot('swipe');
  await page.locator('ion-item-sliding').first().evaluate((el) => el.close());

  await page.getByRole('button', { name: '搜索' }).click();
  await page.locator('ion-searchbar input').fill('grab');
  await page.waitForTimeout(400);
  await shot('search');
  await page.locator('ion-searchbar').getByRole('button', { name: '取消' }).click();
  await page.getByTestId('search-summary').waitFor({ state: 'detached', timeout: 5000 });

  await page.getByRole('button', { name: '筛选', exact: true }).click();
  const sheet = page.locator('ion-modal.filter-modal');
  await sheet.getByRole('button', { name: '餐饮', exact: true }).click();
  await page.waitForTimeout(500);
  await shot('filter-sheet');
  await sheet.getByRole('button', { name: '看结果' }).click();
  await page.waitForTimeout(500);
  await shot('filtered');

  await browser.close();
}

console.log(`shots in ${outDir}/${label}-*.png`);
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const x of errors) console.log(`  ${x}`);
  process.exit(1);
}
console.log('errors: 0');
