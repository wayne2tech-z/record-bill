import { expect, test, type Page } from '@playwright/test';
import { appDate, at, composer, openAccounts, openApp, rows, SEED, seed, typeAmount } from './helpers';

const PREFS_KEY = 'record-bill.preferences.v1';

/** Merges preferences into storage once per test (not on every reload, so later changes stick). */
async function setPrefs(page: Page, prefs: Record<string, unknown>) {
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem('e2e-prefs-applied')) return;
      sessionStorage.setItem('e2e-prefs-applied', '1');
      const current = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
      localStorage.setItem(key, JSON.stringify({ ...current, ...(JSON.parse(value) as Record<string, unknown>) }));
    },
    { key: PREFS_KEY, value: JSON.stringify(prefs) },
  );
}

test.describe('first launch', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('in Safari: shows how to add to the home screen, once', async ({ page }) => {
    await page.goto('/');
    const guide = page.getByTestId('install-guide');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('添加到主屏幕');
    await expect(guide).toContainText('不会出现在主屏幕的「记一笔」里');
    await guide.getByRole('button', { name: '先在浏览器里看看' }).click();
    await expect(guide).toBeHidden();

    await page.reload();
    await expect(page.getByTestId('month-spent')).toBeVisible();
    await expect(page.getByTestId('install-guide')).toHaveCount(0);
  });

  test('from the home screen: explains where the data lives', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    });
    await page.goto('/');
    const notice = page.getByTestId('home-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('数据只存在这台 iPhone 上');
    await expect(notice).toContainText('删除主屏幕上的「记一笔」图标');
    await notice.getByRole('button', { name: '知道了' }).click();
    await expect(notice).toBeHidden();
    await expect(page.getByTestId('browser-banner')).toHaveCount(0);
  });
});

test('in the browser, the 账单 page keeps a closable reminder that can reopen the guide', async ({ page }) => {
  await openApp(page);
  const banner = page.getByTestId('browser-banner');
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: '怎么添加' }).click();
  const guide = page.getByTestId('install-guide');
  await expect(guide).toBeVisible();
  await guide.getByRole('button', { name: '完成' }).click();
  await banner.getByRole('button', { name: '关闭' }).click();
  await expect(banner).toHaveCount(0);
});

test.describe('backup reminder', () => {
  const longAgo = new Date(Date.now() - 40 * 86_400_000).toISOString();

  test('appears after 30 days without a backup, can be closed, and stays closed', async ({ page }) => {
    await setPrefs(page, { firstLaunchNoticeSeen: true, firstLaunchAt: longAgo });
    await openApp(page);
    await seed(page, { entries: [{ amountMinor: 950, categoryId: SEED.dining, occurredAt: at(appDate(), '12:00') }] });

    const reminder = page.getByTestId('backup-reminder');
    await expect(reminder).toContainText('已经 40 天没备份了');
    await reminder.getByRole('button', { name: '关闭' }).click();
    await expect(reminder).toHaveCount(0);
    await page.reload();
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  });

  test('「去备份」 opens settings', async ({ page }) => {
    await setPrefs(page, { firstLaunchNoticeSeen: true, firstLaunchAt: longAgo });
    await openApp(page);
    await seed(page, { entries: [{ amountMinor: 950, categoryId: SEED.dining, occurredAt: at(appDate(), '12:00') }] });
    await page.getByTestId('backup-reminder').getByRole('button', { name: '去备份' }).click();
    await expect(page.getByTestId('export-backup')).toBeVisible();
  });

  test('says nothing when there is nothing to lose', async ({ page }) => {
    await setPrefs(page, { firstLaunchNoticeSeen: true, firstLaunchAt: longAgo });
    await openApp(page);
    await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  });
});

test.describe('sample data and name', () => {
  test('loads sample data, and clearing it leaves my own entries alone', async ({ page }) => {
    test.slow();
    await openApp(page);
    await page.getByRole('button', { name: '记一笔' }).click();
    await typeAmount(page, '7');
    await composer(page).getByRole('radio', { name: '餐饮' }).click();
    await composer(page).locator('.cmp-note').fill('我自己的一笔');
    await composer(page)
      .getByRole('button', { name: /^记下 RM/ })
      .click();

    await page.getByRole('tab', { name: '设置' }).click();
    await page.getByTestId('load-sample').click();
    await expect(page.locator('ion-toast[message*="示例账单"]')).toHaveCount(1);
    await openAccounts(page);
    await expect(page.getByTestId('account-row').filter({ hasText: '（示例）' })).toHaveCount(3);
    await page.getByRole('button', { name: '返回设置' }).click();
    await page.getByRole('tab', { name: '账单' }).click();
    await expect(rows(page).nth(5)).toBeVisible();

    await page.getByRole('tab', { name: '设置' }).click();
    await page.getByTestId('clear-sample').click();
    await page.locator('ion-alert').filter({ visible: true }).getByRole('button', { name: '清除' }).click();
    // Deleting ~140 records one IndexedDB request at a time is slow in test WebKit (fast on iPhone).
    await expect(page.getByTestId('load-sample')).toBeVisible({ timeout: 15_000 });

    await openAccounts(page);
    await expect(page.getByTestId('account-row').filter({ hasText: '（示例）' })).toHaveCount(0);
    await page.getByRole('tab', { name: '账单' }).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('我自己的一笔');
  });

  test('my name is saved on this phone', async ({ page }) => {
    await openApp(page);
    await page.getByRole('tab', { name: '设置' }).click();
    await expect(page.getByTestId('display-name')).toContainText('我');
    await page.getByTestId('display-name').click();
    const alert = page.locator('ion-alert').filter({ visible: true });
    // Wait until the alert has finished animating in, or the tap can land on the backdrop.
    await expect(alert.locator('.alert-wrapper')).toHaveCSS('opacity', '1');
    await alert.locator('input').fill('小明');
    await alert.getByRole('button', { name: '完成' }).click();
    await expect(page.getByTestId('display-name')).toContainText('小明');
    await page.reload();
    await page.getByRole('tab', { name: '设置' }).click();
    await expect(page.getByTestId('display-name')).toContainText('小明');
  });
});
