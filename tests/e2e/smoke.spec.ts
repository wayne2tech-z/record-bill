import { expect, test } from '@playwright/test';

test('opens on the entries tab and switches between all four tabs', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/#\/entries$/);
  await expect(page.getByRole('heading', { name: '这个月还没记账' })).toBeVisible();

  for (const [tab, heading, level] of [
    ['统计', '这个月还没有支出', 2],
    ['账户', '账户', 1],
    ['设置', '设置', 1],
    ['账单', '这个月还没记账', 2],
  ] as const) {
    await page.getByRole('tab', { name: tab }).click();
    const visiblePage = page.locator('.ion-page:not(.ion-page-hidden)');
    await expect(visiblePage.getByRole('heading', { name: heading, level, exact: true })).toBeVisible();
  }
});

test('tab bar buttons meet the 44pt minimum touch target', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(4);
  for (const tab of await tabs.all()) {
    const box = await tab.boundingBox();
    if (!box) throw new Error('tab button has no layout box');
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
});
