import { expect, test } from '@playwright/test';
import { appDate, at, composer, openApp, rows, SEED, seed, typeAmount } from './helpers';

const today = appDate(0);
// Two fixed days of last month, so the test does not depend on how far into this month it runs.
const lastMonth = (() => {
  const [y = 0, m = 1] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
})();
const monthNo = Number(lastMonth.slice(5, 7));

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await seed(page, {
    entries: [
      { amountMinor: 950, occurredAt: at(`${lastMonth}-03`, '12:15'), note: '午餐' },
      { amountMinor: 90000, categoryId: SEED.groceries, occurredAt: at(`${lastMonth}-05`, '16:05'), note: '年货' },
      { amountMinor: 1200, occurredAt: at(`${lastMonth}-06`, '16:05'), note: '咖啡' },
      { type: 'income', amountMinor: 500000, categoryId: SEED.salary, occurredAt: at(`${lastMonth}-06`, '09:00'), note: '工资' },
    ],
  });
  await page.getByRole('tab', { name: '日历' }).click();
  // 账单 has the same month arrows; wait until the calendar has replaced it.
  await expect(page.getByTestId('calendar-day').first()).toBeVisible();
  await expect(page.getByTestId('month-label')).toBeHidden();
});

test('opens on today; a day lists its entries, and the heavy day is the darkest', async ({ page }) => {
  await expect(page.getByTestId('calendar-list')).toContainText('今天还没记账');
  await page.getByRole('button', { name: '上个月' }).filter({ visible: true }).click();
  await expect(page.getByTestId('calendar-facts')).toContainText('花得最多的是 5 日');
  await expect(page.getByTestId('calendar-list')).toContainText('点一天');

  const heavy = page.getByRole('button', { name: new RegExp(`${String(monthNo)}月5日.*支出 RM\\s900\\.00`) });
  await expect(heavy).toHaveClass(/\bl3\b/);
  await heavy.click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('年货');
  await page.getByRole('button', { name: new RegExp(`${String(monthNo)}月6日.*收入`) }).click();
  await expect(rows(page)).toHaveCount(2);
});

test('an empty day can be filled in, with the date already set', async ({ page }) => {
  await page.getByRole('button', { name: '上个月' }).filter({ visible: true }).click();
  // Counted from the first entry (the 3rd), so the 1st and 2nd do not look forgotten.
  const days = new Date(Date.UTC(Number(lastMonth.slice(0, 4)), monthNo, 0)).getUTCDate();
  await expect(page.getByTestId('calendar-empty-days')).toHaveText(`${String(days - 2 - 3)} 天没记账`);

  await page.getByTestId('calendar-day').nth(3).click(); // the 4th
  await expect(page.getByTestId('calendar-list')).toContainText('这天没有记账');
  await page.getByRole('button', { name: '补记这一天' }).click();
  await expect(composer(page)).toContainText(`${String(monthNo)}月4日`);
  await typeAmount(page, '15');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();

  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('刚记下');
  await expect(page.getByTestId('calendar-empty-days')).toHaveText(`${String(days - 2 - 4)} 天没记账`);
});

test('the plus records for today and shows it on the calendar', async ({ page }) => {
  await page.getByRole('button', { name: '上个月' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '6');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('刚记下');
  await expect(page.getByTestId('calendar-day').and(page.locator('[aria-pressed="true"]'))).toHaveText('今天6');
});
