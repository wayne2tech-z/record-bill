import { expect, test, type Page } from '@playwright/test';
import { appDate, at, openApp, rows, SEED, seed } from './helpers';

const today = appDate(0);

function lastMonthDay(): string {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 10);
}

async function gotoStats(page: Page) {
  await page.getByRole('tab', { name: '统计' }).click();
  await expect(page.getByTestId('stats-month')).toBeVisible();
}

const TNG = 'e2e-acc-tng';

async function seedMonth(page: Page) {
  await seed(page, {
    accounts: [{ id: TNG, name: "Touch 'n Go", type: 'eWallet' }],
    entries: [
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(today, '16:05'), note: "Lotus's" },
      { amountMinor: 950, categoryId: SEED.dining, occurredAt: at(today, '12:15'), note: '午餐' },
      { amountMinor: 650, categoryId: SEED.dining, occurredAt: at(today, '09:10'), note: '早餐' },
      { amountMinor: 1800, categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab' },
      { type: 'income', amountMinor: 650000, categoryId: SEED.salary, occurredAt: at(today, '09:00'), note: '工资' },
      { type: 'transfer', amountMinor: 5000, toAccountId: TNG, toAccountName: "Touch 'n Go", occurredAt: at(today, '07:00') },
    ],
  });
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('shows this month’s totals without counting transfers', async ({ page }) => {
  await seedMonth(page);
  await gotoStats(page);
  const totals = page.getByTestId('stats-totals');
  await expect(totals).toContainText('+RM\u00a06,500.00');
  await expect(totals).toContainText('RM\u00a0160.40');
  await expect(totals).toContainText('RM\u00a06,339.60');
  await expect(page.locator('figure.ring')).toHaveAttribute('aria-label', /合计 RM\u00a0160\.40/);
});

test('ranks categories by spending with shares that add up', async ({ page }) => {
  await seedMonth(page);
  await gotoStats(page);
  const rankRows = page.getByTestId('ranking-row');
  await expect(rankRows).toHaveCount(3);
  await expect(rankRows.nth(0)).toContainText('买菜');
  await expect(rankRows.nth(0)).toContainText('RM\u00a0126.40');
  await expect(rankRows.nth(0)).toContainText('78.8%');
  await expect(rankRows.nth(1)).toContainText('交通');
  await expect(rankRows.nth(2)).toContainText('餐饮');
  await expect(rankRows.nth(2)).toContainText('2 笔');
});

test('tapping a category shows the entries behind it', async ({ page }) => {
  await seedMonth(page);
  await gotoStats(page);
  await page.getByTestId('ranking-row').filter({ hasText: '餐饮' }).click();
  await expect(page.getByTestId('drill-total')).toContainText('16.00');
  await expect(page.getByTestId('drill-total')).toContainText('共 2 笔');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('午餐');

  await page.getByRole('button', { name: '统计' }).first().click();
  await expect(page.getByTestId('ranking')).toBeVisible();
});

test('six months of bars; tapping one switches the month', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 3000, categoryId: SEED.dining, occurredAt: at(lastMonthDay(), '12:00') }] });
  await gotoStats(page);
  const cols = page.locator('.trend-col');
  await expect(cols).toHaveCount(6);
  await expect(cols.last()).toHaveAttribute('aria-pressed', 'true');

  const label = await page.getByTestId('stats-month').innerText();
  await cols.nth(4).click();
  await expect(page.getByTestId('stats-month')).not.toHaveText(label);
  await expect(page.getByTestId('stats-totals')).toContainText('RM\u00a030.00');
  await expect(page.getByTestId('ranking-row')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '下个月' })).toBeEnabled();
  // The window does not move: the tapped bar stays where it was, now highlighted.
  await expect(cols.nth(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(cols.last()).toHaveAttribute('aria-pressed', 'false');
});

test('an empty month says so instead of drawing an empty ring', async ({ page }) => {
  await gotoStats(page);
  await expect(page.getByRole('heading', { name: '这个月还没有支出' })).toBeVisible();
  await expect(page.locator('figure.ring')).toHaveCount(0);
});

test('the year adds up its months; tapping one opens it, and last year is an arrow away', async ({ page }) => {
  const year = Number(today.slice(0, 4));
  await seed(page, {
    entries: [
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(today, '16:05'), note: "Lotus's" },
      { amountMinor: 950, categoryId: SEED.dining, occurredAt: at(`${String(year)}-01-01`, '12:15'), note: '元旦早餐' },
      { amountMinor: 30000, categoryId: SEED.dining, occurredAt: at(`${String(year - 1)}-03-05`, '12:15'), note: '去年的饭' },
    ],
  });
  await gotoStats(page);
  await page.getByRole('radio', { name: '年', exact: true }).click();
  await expect(page.getByTestId('year-totals')).toContainText('135.90');
  await expect(page.getByTestId('year-rank-row')).toHaveCount(2);
  await expect(page.getByTestId('year-facts')).toContainText("Lotus's");

  await page.getByRole('button', { name: '上一年' }).click();
  await expect(page.getByTestId('stats-year')).toHaveText(`${String(year - 1)}年`);
  await expect(page.getByTestId('year-totals')).toContainText('300.00');
  await expect(page.getByRole('button', { name: '上一年' })).toBeDisabled();

  await page.getByRole('button', { name: /^3月 支出/ }).click();
  await expect(page.getByTestId('stats-month')).toHaveText(`${String(year - 1)}年3月`);
  await expect(page.getByTestId('ranking-row')).toHaveCount(1);
});
