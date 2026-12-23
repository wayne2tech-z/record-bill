import { expect, test } from '@playwright/test';
import { appDate, at, composer, openApp, rows, SEED, seed, typeAmount } from './helpers';

const today = appDate(0);
const yesterday = appDate(1);

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('groups the month by day, newest first, with day subtotals', async ({ page }) => {
  await seed(page, {
    entries: [
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐 椰浆饭' },
      { amountMinor: 1800, categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab 上班' },
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(yesterday, '16:05'), note: "Lotus's 买菜" },
      { type: 'income', amountMinor: 650000, categoryId: SEED.salary, occurredAt: at(yesterday, '09:00'), note: '工资' },
    ],
  });

  const days = page.locator('.el-day');
  await expect(days).toHaveCount(2);
  await expect(days.nth(0).locator('.el-dayt')).toContainText('今天');
  await expect(days.nth(0).getByTestId('day-total')).toContainText('RM\u00a027.50');
  await expect(days.nth(0).getByTestId('entry-row').nth(0)).toContainText('午餐 椰浆饭');
  await expect(days.nth(0).getByTestId('entry-row').nth(1)).toContainText('Grab 上班');
  await expect(days.nth(1).locator('.el-dayt')).toContainText('昨天');
  await expect(days.nth(1).getByTestId('day-total')).toContainText('+RM\u00a06,500.00');
  await expect(days.nth(1).getByTestId('day-total')).toContainText('RM\u00a0126.40');
  // 16:05 groceries is newer than the 09:00 salary.
  await expect(days.nth(1).getByTestId('entry-amount').nth(0)).toHaveText('−RM\u00a0126.40');
  await expect(days.nth(1).getByTestId('entry-amount').nth(1)).toHaveText('+RM\u00a06,500.00');
});

test('each row shows a round category icon, the time, category and account', async ({ page }) => {
  await seed(page, {
    entries: [
      { amountMinor: 1800, categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab 上班' },
      { amountMinor: 650, occurredAt: at(today, '09:10') },
    ],
  });
  const grab = rows(page).filter({ hasText: 'Grab 上班' });
  await expect(grab.locator('.el-ic.tone-blue')).toHaveCount(1);
  await expect(grab.locator('.el-sub')).toHaveText(/^08:40 · 交通 · /);
  // Without a note the title is the category, so the line below does not repeat it.
  const plain = rows(page).filter({ hasText: '09:10' });
  await expect(plain.locator('.el-title')).toHaveText('餐饮');
  await expect(plain.locator('.el-sub')).not.toContainText('餐饮');
  await expect(page.locator('.tl-cap')).toHaveCount(0);
});

test('swipe to delete, then undo brings it back', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐' }] });
  await expect(page.getByTestId('month-spent')).toContainText('9.50');

  await page.locator('ion-item-sliding').first().evaluate(async (el) => {
    await (el as HTMLElement & { open: (side: string) => Promise<void> }).open('end');
  });
  await page.getByRole('button', { name: '删除' }).click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByTestId('month-spent')).toContainText('0.00');

  await page.locator('ion-toast').getByRole('button', { name: '撤销' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByTestId('month-spent')).toContainText('9.50');
});

test('tap an entry to edit it in place', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐' }] });
  await rows(page).first().click();
  await expect(composer(page)).toBeVisible();
  await expect(composer(page).getByTestId('composer-amount')).toContainText('9.5');
  for (let i = 0; i < 3; i++) await composer(page).getByRole('button', { name: '删除' }).click(); // 9.5 -> ''
  await typeAmount(page, '12');
  await composer(page).getByRole('button', { name: /^记下 RM/ }).click();
  await expect(composer(page)).toBeHidden();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('−RM\u00a012.00');
  await expect(rows(page).first()).toContainText('午餐');
  await expect(rows(page).first()).not.toContainText('刚记下');
});

test('a new entry carries 「刚记下」', async ({ page }) => {
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '5');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page).getByRole('button', { name: /^记下 RM/ }).click();
  await expect(rows(page).first()).toContainText('刚记下');
});

test('switches months, and cannot go past the current month', async ({ page }) => {
  const lastMonthDay = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 15))
    .toISOString()
    .slice(0, 10);
  await seed(page, { entries: [{ amountMinor: 3000, occurredAt: at(lastMonthDay, '12:00'), note: '上个月的饭' }] });

  const label = page.getByTestId('month-label');
  const current = await label.innerText();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '下个月' })).toBeDisabled();

  await page.getByRole('button', { name: '上个月' }).click();
  await expect(label).not.toHaveText(current);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByTestId('month-spent')).toContainText('30.00');

  await page.getByRole('button', { name: '下个月' }).click();
  await expect(label).toHaveText(current);
});

test('the summary compares with the same days of last month, and a finished month with all of it', async ({ page }) => {
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const day = (monthsBack: number, d: number) => new Date(Date.UTC(y, m - 1 - monthsBack, d)).toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  const compare = page.getByTestId('month-compare');
  await expect(compare).toHaveText('上个月没有记录');
  await expect(page.getByTestId('spend-line')).toHaveCount(0); // nothing to draw yet

  await seed(page, {
    entries: [
      { amountMinor: 5000, occurredAt: at(today, '00:05'), note: '今天' },
      { amountMinor: 2000, occurredAt: at(day(1, 1), '12:00'), note: '上月 1 日' },
      { amountMinor: 9000, occurredAt: at(day(1, lastDay), '12:00'), note: '上月最后一天' },
      { amountMinor: 1000, occurredAt: at(day(2, 28), '12:00'), note: '上上月' },
    ],
  });
  await expect(page.getByTestId('spend-line')).toBeVisible();
  // Last month's last day only counts once this month has got that far.
  const reached = Number(today.slice(8, 10)) >= lastDay;
  await expect(compare).toContainText(reached ? '同期少RM\u00a060.00' : '同期多RM\u00a030.00');

  await page.getByRole('button', { name: '上个月' }).click();
  await expect(compare).toContainText('多RM\u00a0100.00');
  await expect(compare).not.toContainText('同期');
});

test('older months load on demand without flashing an empty month', async ({ page }) => {
  // Startup reads only this month and last; two months back needs the rest of the ledger.
  const monthsAgo = (n: number) =>
    new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - n, 15)).toISOString().slice(0, 10);
  await seed(page, {
    entries: [
      { amountMinor: 1000, occurredAt: at(monthsAgo(1), '12:00'), note: '一个月前' },
      { amountMinor: 2000, occurredAt: at(monthsAgo(2), '12:00'), note: '两个月前' },
    ],
  });
  await page.reload();
  await expect(page.locator('.empty-state')).toBeVisible(); // this month: nothing yet
  // Watch for the empty state from here on: every month we pass through has an entry.
  await page.evaluate(() => {
    const w = window as unknown as { __flashed: boolean };
    w.__flashed = false;
    new MutationObserver(() => {
      if (document.querySelector('.empty-state')) w.__flashed = true;
    }).observe(document.body, { subtree: true, childList: true });
  });

  // Two taps in the same instant: the second lands before the older entries can have loaded.
  await page.getByRole('button', { name: '上个月' }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('两个月前');
  await expect(page.getByTestId('month-spent')).toContainText('20.00');
  expect(await page.evaluate(() => (window as unknown as { __flashed: boolean }).__flashed)).toBe(false);
});

test('search finds entries by note across months', async ({ page }) => {
  const lastMonthDay = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 15))
    .toISOString()
    .slice(0, 10);
  await seed(page, {
    entries: [
      { amountMinor: 1800, categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab 上班' },
      { amountMinor: 2200, categoryId: SEED.transport, occurredAt: at(lastMonthDay, '19:00'), note: 'Grab 回家' },
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐' },
    ],
  });
  await page.getByRole('button', { name: '搜索' }).click();
  await page.locator('ion-searchbar input').fill('grab');
  await expect(page.getByTestId('search-summary')).toContainText('找到 2 笔');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId('search-summary')).toContainText('RM\u00a040.00');

  await page.locator('ion-searchbar').getByRole('button', { name: '取消' }).click();
  // Back to this month's view, not a lingering search: Grab 上班 + 午餐 and the big number.
  await expect(page.getByTestId('search-summary')).toHaveCount(0);
  await expect(page.getByTestId('month-spent')).toContainText('27.50');
  await expect(rows(page)).toHaveCount(2);
});

test('filters by category and amount range', async ({ page }) => {
  await seed(page, {
    entries: [
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(today, '16:05'), note: "Lotus's" },
      { amountMinor: 3500, categoryId: SEED.groceries, occurredAt: at(today, '10:00'), note: '巴刹' },
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐' },
    ],
  });
  await page.getByRole('button', { name: '筛选' }).click();
  const sheet = page.locator('ion-modal.flt-modal');
  await sheet.getByRole('button', { name: '买菜', exact: true }).click();
  await sheet.getByLabel('最少').fill('50');
  await sheet.getByRole('button', { name: '看结果' }).click();

  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Lotus's");
  await expect(page.getByRole('button', { name: '筛选（2）' })).toBeVisible();

  await page.getByRole('button', { name: '清除筛选' }).click();
  await expect(rows(page)).toHaveCount(3);
});

test('an invalid amount range cannot be applied', async ({ page }) => {
  await page.getByRole('button', { name: '筛选' }).click();
  const sheet = page.locator('ion-modal.flt-modal');
  await sheet.getByLabel('最少').fill('100');
  await sheet.getByLabel('最多').fill('20');
  await expect(sheet.getByRole('button', { name: '看结果' })).toBeDisabled();
  await sheet.getByLabel('最多').fill('1.234');
  await expect(sheet.getByRole('button', { name: '看结果' })).toBeDisabled();
});

test('transfers show both accounts, no sign, and do not count as spending', async ({ page }) => {
  const tng = 'e2e-acc-tng';
  await seed(page, {
    accounts: [{ id: tng, name: "Touch 'n Go", type: 'eWallet' }],
    entries: [
      {
        type: 'transfer',
        amountMinor: 5000,
        toAccountId: tng,
        toAccountName: "Touch 'n Go",
        occurredAt: at(today, '09:00'),
        note: 'TNG 充值',
      },
    ],
  });
  const row = rows(page).first();
  await expect(row).toContainText('现金');
  await expect(row).toContainText("Touch 'n Go");
  await expect(row.getByTestId('entry-amount')).toHaveText('RM\u00a050.00');
  await expect(page.getByTestId('month-spent')).toContainText('0.00');
  await expect(page.getByTestId('day-total')).toContainText('RM\u00a00.00');
});
