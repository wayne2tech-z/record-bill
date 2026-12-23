import { expect, test, type Page } from '@playwright/test';
import { appDate, at, openApp, seed, SEED } from './helpers';

const today = appDate(0);

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

function sheet(page: Page) {
  return page.locator('ion-modal.budget-modal').filter({ visible: true });
}

async function typeBudget(page: Page, amount: string) {
  for (const key of amount) await sheet(page).getByRole('button', { name: key, exact: true }).click();
  await sheet(page).getByRole('button', { name: '保存' }).click();
  await expect(sheet(page)).toBeHidden();
}

test('a total budget: set it, then the 账单 summary measures against it', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 12000, occurredAt: at(today, '12:15'), note: '午餐' }] });
  await page.getByRole('button', { name: '设预算' }).click();
  await page.getByRole('button', { name: '设总预算' }).click();
  await expect(sheet(page).getByRole('button', { name: '保存' })).toBeDisabled();
  await typeBudget(page, '1000');
  await expect(page.getByTestId('budget-total')).toContainText('880.00');
  await expect(page.getByTestId('budget-total')).toContainText('12%');

  await page.getByRole('button', { name: '返回账单' }).click();
  await expect(page.getByTestId('budget-line')).toHaveText('还能花 RM\u00a0880.00');
  await expect(page.getByText('每天还能花')).toBeVisible();
  // The ring opens the budget page again.
  await page.getByRole('button', { name: '看预算，已用 12%' }).click();
  await expect(page.getByTestId('budget-total')).toBeVisible();
});

test('账单 says so in red when the month went over its budget', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 12000, occurredAt: at(today, '12:15'), note: '午餐' }] });
  await page.getByRole('button', { name: '设预算' }).click();
  await page.getByRole('button', { name: '设总预算' }).click();
  await typeBudget(page, '100');
  await page.getByRole('button', { name: '返回账单' }).click();
  await expect(page.getByTestId('budget-line')).toHaveText('超出 RM\u00a020.00');
  await expect(page.getByTestId('budget-line')).toHaveClass(/budget-over/);
});

test('a category budget: over is red, typing replaces the old amount, 不设了 removes it', async ({ page }) => {
  await seed(page, {
    entries: [{ amountMinor: 6000, categoryId: SEED.dining, occurredAt: at(today, '12:15'), note: '午餐' }],
  });
  await page.getByRole('button', { name: '设预算' }).click();
  // The category money went to comes first.
  await expect(page.getByTestId('budget-unset').first()).toContainText('餐饮');
  await page.getByTestId('budget-unset').first().click();
  await typeBudget(page, '50');

  const row = page.getByTestId('budget-row').filter({ hasText: '餐饮' });
  await expect(row).toContainText('超出 RM\u00a010.00');
  await expect(row.locator('.budget-over').first()).toBeVisible();

  await row.click();
  await expect(sheet(page).getByTestId('budget-amount')).toContainText('50');
  await sheet(page).getByRole('button', { name: '8', exact: true }).click();
  await sheet(page).getByRole('button', { name: '0', exact: true }).click();
  await expect(sheet(page).getByTestId('budget-live')).toContainText('还能花 RM\u00a020.00');
  await sheet(page).getByRole('button', { name: '保存' }).click();
  await expect(row).toContainText('剩 RM\u00a020.00');

  await row.click();
  await sheet(page).getByRole('button', { name: '不设了' }).click();
  await expect(page.getByTestId('budget-row')).toHaveCount(0);
});

test('last month’s spending is one tap away as a budget', async ({ page }) => {
  const [y = 0, m = 1] = today.split('-').map(Number);
  const lastMonth = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 10);
  await seed(page, { entries: [{ amountMinor: 74230, categoryId: SEED.dining, occurredAt: at(lastMonth, '12:15') }] });
  await page.getByRole('button', { name: '设预算' }).click();
  await page.getByTestId('budget-unset').filter({ hasText: '餐饮' }).click();
  await sheet(page)
    .getByRole('button', { name: /^上个月花了/ })
    .click();
  await sheet(page).getByRole('button', { name: '保存' }).click();
  await expect(page.getByTestId('budget-row')).toContainText('预算 RM\u00a0743.00');
});
