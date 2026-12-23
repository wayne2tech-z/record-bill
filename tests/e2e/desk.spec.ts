import { expect, test } from '@playwright/test';
import { appDate, at, composer, openApp, rows, SEED, seed } from './helpers';

// A computer window: cards, the bill list and the month calendar side by side.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

const today = appDate(0);

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('a day picked in the calendar narrows the list to that day, and ✕ goes back to the month', async ({ page }) => {
  // Two days of the current month (on the 1st, both land on today).
  const other = today.endsWith('-01') ? today : `${today.slice(0, 8)}01`;
  await seed(page, {
    entries: [
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐' },
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(other, '16:05'), note: '买菜' },
    ],
  });
  await expect(page.locator('.monthcal')).toBeVisible();
  await expect(rows(page)).toHaveCount(2);

  await page.getByTestId('cal-day').filter({ hasText: '今天' }).click();
  await expect(rows(page)).toHaveCount(today === other ? 2 : 1);
  await expect(rows(page).first()).toContainText('午餐');
  await expect(page.locator('.desk-lhead')).toContainText('支出 RM\u00a0');

  await page.locator('.desk-daychip').click();
  await expect(rows(page)).toHaveCount(2);
});

test('记一笔 by keyboard: digits, then Enter saves', async ({ page }) => {
  await page.locator('.desk-add').click();
  // The sheet shows before its contents are there to hear the keys, so wait for those.
  await expect(composer(page).getByTestId('composer-amount')).toBeVisible();
  await page.keyboard.type('23.5');
  await expect(composer(page).getByTestId('composer-amount')).toContainText('23.5');
  await page.keyboard.press('Backspace');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await page.keyboard.press('Enter');

  await expect(composer(page)).toBeHidden();
  await expect(page.getByTestId('entry-amount').first()).toHaveText('−RM\u00a023.00');
});
