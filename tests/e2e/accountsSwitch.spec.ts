import { expect, test, type Page } from '@playwright/test';
import { composer, openApp, rows, seed, typeAmount } from './helpers';

// 「使用多个账户」 on its default (automatic): unlike the other specs, which switch accounts on.
test.use({
  storageState: {
    cookies: [],
    origins: [
      {
        origin: 'http://localhost:4173',
        localStorage: [{ name: 'record-bill.preferences.v1', value: '{"firstLaunchNoticeSeen":true}' }],
      },
    ],
  },
});

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

/** 设置 lists 账户 only while accounts are on. Leaves the page on 设置. */
async function expectAccountsListed(page: Page, listed: boolean) {
  await page.getByRole('tab', { name: '设置' }).click();
  await expect(page.getByRole('switch', { name: '使用多个账户' })).toBeChecked({ checked: listed });
  await expect(page.getByTestId('settings-accounts')).toHaveCount(listed ? 1 : 0);
}

async function recordLunch(page: Page) {
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '8.5');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page).locator('.composer-note').fill('午餐');
  await composer(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();
  await expect(rows(page)).toHaveCount(1);
}

test('with only the cash account, accounts stay out of the way', async ({ page }) => {
  await expectAccountsListed(page, false);
  await page.getByRole('tab', { name: '账单' }).click();

  await page.getByRole('button', { name: '记一笔' }).click();
  const sheet = composer(page);
  await expect(sheet.locator('ion-segment-button')).toHaveText(['支出', '收入']);
  await expect(sheet.getByRole('button', { name: /现金/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: '取消' }).click();
  await expect(composer(page)).toHaveCount(0);

  await recordLunch(page);
  // The row says 餐饮 beside the note, but not which account paid.
  await expect(rows(page).first()).toContainText('餐饮');
  await expect(rows(page).first()).not.toContainText('现金');

  await page.getByRole('button', { name: '筛选' }).click();
  const filter = page.locator('ion-modal.filter-modal').filter({ visible: true });
  await expect(filter.getByRole('heading', { name: '分类' })).toBeVisible();
  await expect(filter.getByRole('heading', { name: '账户' })).toHaveCount(0);
});

test('the switch in 设置 brings accounts back and hides them again', async ({ page }) => {
  await recordLunch(page);
  await page.getByRole('tab', { name: '设置' }).click();
  const toggle = page.getByRole('switch', { name: '使用多个账户' });
  await expect(toggle).not.toBeChecked();

  await toggle.click();
  await expect(toggle).toBeChecked();
  await expectAccountsListed(page, true);
  await page.getByRole('tab', { name: '账单' }).click();
  await expect(rows(page).first()).toContainText('现金');

  await page.getByRole('tab', { name: '设置' }).click();
  await toggle.click();
  await expectAccountsListed(page, false);
  // The choice is remembered.
  await page.reload();
  await expectAccountsListed(page, false);
});

test('with more than one account, accounts show up on their own', async ({ page }) => {
  await seed(page, { accounts: [{ id: 'card', name: 'Maybank', type: 'debit' }] });
  await expectAccountsListed(page, true);
  await page.getByRole('tab', { name: '账单' }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  await expect(composer(page).locator('ion-segment-button')).toHaveText(['支出', '收入', '转账']);
});

test('switched off, new entries go on cash even if another account was used last', async ({ page }) => {
  await seed(page, { accounts: [{ id: 'card', name: 'Maybank', type: 'debit' }] });
  // Last time, with accounts on, the card was used.
  await page.evaluate(() => {
    const key = 'record-bill.preferences.v1';
    const prefs = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    localStorage.setItem(key, JSON.stringify({ ...prefs, lastAccountId: 'card', multiAccount: false }));
  });
  await page.reload();
  await expectAccountsListed(page, false);
  await page.getByRole('tab', { name: '账单' }).click();
  await recordLunch(page);

  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByRole('switch', { name: '使用多个账户' }).click();
  await page.getByRole('tab', { name: '账单' }).click();
  await expect(rows(page).first()).toContainText('现金');
});
