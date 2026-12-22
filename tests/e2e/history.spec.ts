import { devices, expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** Drags from the left edge to the right: the app's own swipe-back gesture. */
async function swipeBack(page: Page) {
  await page.mouse.move(4, 400);
  await page.mouse.down();
  await page.mouse.move(120, 402, { steps: 6 });
  await page.mouse.move(340, 404, { steps: 6 });
  await page.mouse.up();
}

const visibleTitle = (page: Page, name: string) => page.getByRole('heading', { level: 1, name }).filter({ visible: true });

test.describe('on an iPhone', () => {
  test('moving around leaves nothing for the system edge swipe to step through', async ({ page }) => {
    await openApp(page);
    const before = await page.evaluate(() => history.length);
    for (const name of ['统计', '账户', '设置', '账单', '设置']) await page.getByRole('tab', { name }).click();
    await page.getByText('分类', { exact: true }).click();
    await expect(visibleTitle(page, '分类')).toBeVisible();
    expect(await page.evaluate(() => history.length)).toBe(before);
  });

  test('the app’s own swipe goes back one level from a sub-page, and does nothing on a tab', async ({ page }) => {
    await openApp(page);
    await page.getByRole('tab', { name: '统计' }).click();
    await page.getByRole('tab', { name: '设置' }).click();
    await page.getByText('分类', { exact: true }).click();
    await expect(page.getByRole('button', { name: '返回设置' })).toBeVisible();
    await page.waitForTimeout(700); // the push animation blocks gestures
    await swipeBack(page);
    await expect(page.getByRole('button', { name: '返回设置' })).toBeHidden();
    await expect(visibleTitle(page, '设置')).toBeVisible();

    await page.waitForTimeout(700);
    await swipeBack(page);
    await page.waitForTimeout(700);
    await expect(visibleTitle(page, '设置')).toBeVisible();
    await expect(page.getByRole('tab', { name: '设置' })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('on a computer', () => {
  test.use({ userAgent: devices['Desktop Safari'].userAgent, viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('the browser’s back button still goes back a page', async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveURL(/#\/entries$/);
    await page.getByRole('tab', { name: '设置' }).click();
    await page.getByText('分类', { exact: true }).click();
    await expect(page.getByRole('button', { name: '返回设置' })).toBeVisible();
    await page.goBack();
    await expect(visibleTitle(page, '设置')).toBeVisible();
  });
});
