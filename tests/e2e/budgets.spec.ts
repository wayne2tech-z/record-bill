import { expect, test, type Page } from '@playwright/test';
import { appDate, at, openApp, seed, SEED } from './helpers';

const today = appDate(0);

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

/** Types into the amount dialog once it is fully open (typing earlier can be lost), then saves. */
async function typeBudget(page: Page, amount: string) {
  const alert = page.locator('ion-alert');
  const input = alert.locator('input');
  await expect(input).toBeEditable();
  await expect(input).toBeFocused();
  await input.fill(amount);
  await expect(input).toHaveValue(amount);
  await alert.getByRole('button', { name: '保存' }).click();
  await expect(alert).toBeHidden();
}

test('a total budget: set it, then the 账单 summary measures against it', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 12000, occurredAt: at(today, '12:15'), note: '午餐' }] });
  await page.getByRole('button', { name: '设预算' }).click();
  await expect(page.locator('h1', { hasText: '预算' })).toBeVisible();

  await page.getByRole('button', { name: '设总预算' }).click();
  await typeBudget(page, '1,000');
  await expect(page.getByTestId('budget-total')).toContainText('1,000.00');
  await expect(page.getByTestId('budget-total')).toContainText('还能花 RM\u00a0880.00');

  await page.getByRole('button', { name: '返回账单' }).click();
  await expect(page.getByTestId('budget-line')).toContainText('还能花 RM\u00a0880.00');
  await expect(page.locator('.bill-ref').filter({ visible: true })).toContainText('RM\u00a01,000.00');
});

test('a category budget shows what is left, and red text once it is over', async ({ page }) => {
  await seed(page, {
    entries: [{ amountMinor: 6000, categoryId: SEED.dining, occurredAt: at(today, '12:15'), note: '午餐' }],
  });
  await page.getByRole('button', { name: '设预算' }).click();
  await page.getByRole('button', { name: '给一个分类设预算' }).click();
  await page.locator('ion-action-sheet').getByRole('button', { name: '餐饮' }).click();
  await typeBudget(page, '50');

  const row = page.getByTestId('budget-row').filter({ hasText: '餐饮' });
  await expect(row).toContainText('超出 RM\u00a010.00');
  await expect(row.locator('.bud-over').first()).toBeVisible();

  // Rejects what is not an amount, and keeps the dialog open.
  await row.click();
  await expect(page.locator('ion-alert input')).toBeFocused();
  await page.locator('ion-alert input').fill('abc');
  await page.locator('ion-alert').getByRole('button', { name: '保存' }).click();
  await expect(page.locator('ion-alert')).toContainText('输个金额');
  await page.locator('ion-alert').getByRole('button', { name: '不设了' }).click();
  await expect(page.getByTestId('budget-row')).toHaveCount(0);
});
