import { expect, test } from '@playwright/test';
import { composer, openApp, rows, typeAmount } from './helpers';

test('the plus in the tab bar records from any tab, and 账单 marks the new entry', async ({ page }) => {
  await openApp(page);
  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '12.5');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page).getByRole('button', { name: '记下' }).click();
  await expect(composer(page)).toBeHidden();

  // Still on 设置, told that it was saved.
  await expect(page.locator('ion-toast[message="记下了，支出 RM\u00a012.50"]')).toHaveCount(1);
  await expect(page.getByRole('tab', { name: '设置' })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('tab', { name: '账单' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('刚记下');
});

test('on 账单 the new row is the confirmation, and closing the sheet records nothing', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  await composer(page).getByRole('button', { name: '取消' }).click();
  await expect(composer(page)).toBeHidden();
  await expect(rows(page)).toHaveCount(0);

  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '8');
  await composer(page).getByRole('radio', { name: '交通' }).click();
  await composer(page).getByRole('button', { name: '记下' }).click();
  await expect(rows(page).first()).toContainText('刚记下');
  await expect(page.locator('ion-toast[message^="记下了"]')).toHaveCount(0);
});

test('nothing floats over the bills: the plus sits inside the tab bar', async ({ page }) => {
  await openApp(page);
  const bar = await page.locator('ion-tab-bar').boundingBox();
  const plus = await page.getByRole('button', { name: '记一笔' }).boundingBox();
  if (!bar || !plus) throw new Error('not on screen');
  expect(plus.y).toBeGreaterThanOrEqual(bar.y);
  expect(plus.y + plus.height).toBeLessThanOrEqual(bar.y + bar.height + 1);
});
