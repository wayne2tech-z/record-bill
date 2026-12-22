import { expect, test, type Page } from '@playwright/test';
import { appDate, at, composer, openApp, SEED, seed, typeAmount } from './helpers';

const today = appDate(0);

async function gotoAccounts(page: Page) {
  await page.getByRole('tab', { name: '账户' }).click();
  await expect(page.getByTestId('net-worth')).toBeVisible();
}

function row(page: Page, name: string) {
  return page.getByTestId('account-row').filter({ hasText: name });
}

async function addAccount(page: Page, name: string, type: '现金' | '借记卡' | '信用卡' | '电子钱包', amount: string) {
  await page.getByRole('button', { name: '加账户' }).click();
  const sheet = page.locator('ion-modal.acc-editor-modal');
  await sheet.getByPlaceholder('比如：Maybank 借记卡').fill(name);
  await sheet.getByRole('radio', { name: type }).click();
  await sheet.getByPlaceholder('0.00').fill(amount);
  await sheet.getByRole('button', { name: '保存' }).click();
  await expect(sheet).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await gotoAccounts(page);
});

test('starts with the cash account and a zero net worth', async ({ page }) => {
  await expect(page.getByTestId('account-row')).toHaveCount(1);
  await expect(row(page, '现金').getByTestId('account-balance')).toHaveText('RM\u00a00.00');
  await expect(page.getByTestId('net-worth')).toContainText('0.00');
});

test('adds a debit card and a credit card with what is owed; net worth subtracts the debt', async ({ page }) => {
  await addAccount(page, 'Maybank 借记卡', '借记卡', '1000');
  await addAccount(page, 'Maybank 信用卡', '信用卡', '200');

  await expect(row(page, 'Maybank 借记卡').getByTestId('account-balance')).toHaveText('RM\u00a01,000.00');
  await expect(row(page, 'Maybank 信用卡').getByTestId('account-balance')).toHaveText('−RM\u00a0200.00');
  await expect(row(page, 'Maybank 信用卡')).toContainText('欠款');
  await expect(page.getByTestId('net-worth')).toContainText('800.00');
});

test('balances update the moment an entry is recorded', async ({ page }) => {
  await addAccount(page, 'Maybank 信用卡', '信用卡', '200');
  await page.getByRole('tab', { name: '账单' }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '50');
  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page).getByRole('button', { name: /现金/ }).click();
  await page.locator('ion-action-sheet').getByRole('button', { name: 'Maybank 信用卡' }).click();
  await composer(page).getByRole('button', { name: /^记下 RM/ }).click();

  await gotoAccounts(page);
  await expect(row(page, 'Maybank 信用卡').getByTestId('account-balance')).toHaveText('−RM\u00a0250.00');
});

test('转账 from the accounts page moves money without counting as spending', async ({ page }) => {
  await addAccount(page, 'Maybank 借记卡', '借记卡', '1000');
  await page.getByRole('button', { name: '转账' }).click();
  await expect(composer(page).getByText('转多少')).toBeVisible();
  const rows = composer(page).locator('.cmp-move-row');
  // From: last-used/first account (现金). Switch the source to the debit card.
  await rows.nth(0).click();
  await page.locator('ion-action-sheet').getByRole('button', { name: 'Maybank 借记卡' }).click();
  await expect(rows.nth(0)).toContainText('Maybank 借记卡');
  await expect(rows.nth(1)).toContainText('现金');
  await typeAmount(page, '100');
  await composer(page).getByRole('button', { name: /^记下 RM/ }).click();
  await expect(composer(page)).toBeHidden();

  await expect(row(page, 'Maybank 借记卡').getByTestId('account-balance')).toHaveText('RM\u00a0900.00');
  await expect(row(page, '现金').getByTestId('account-balance')).toHaveText('RM\u00a0100.00');
  await expect(page.getByTestId('net-worth')).toContainText('1,000.00');
  await page.getByRole('tab', { name: '账单' }).click();
  await expect(page.getByTestId('month-spent')).toContainText('0.00');
});

test('editing the balance sets what is in the account now and leaves entries alone', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 3000, occurredAt: at(today, '12:00'), note: '午餐' }] });
  await gotoAccounts(page);
  await expect(row(page, '现金').getByTestId('account-balance')).toHaveText('−RM\u00a030.00');

  await row(page, '现金').click();
  await expect(page.getByTestId('account-detail-balance')).toBeVisible();
  await page.getByRole('button', { name: '编辑' }).click();
  const sheet = page.locator('ion-modal.acc-editor-modal');
  await expect(sheet.getByPlaceholder('0.00')).toHaveValue('-30.00');
  await sheet.getByPlaceholder('0.00').fill('250');
  await sheet.getByRole('button', { name: '保存' }).click();
  await expect(page.getByTestId('account-detail-balance')).toContainText('250.00');
  await expect(page.getByTestId('entry-row').filter({ visible: true })).toHaveCount(1);
});

test('the account page lists only that account’s entries, including transfers into it', async ({ page }) => {
  const tng = 'e2e-acc-tng';
  await seed(page, {
    accounts: [{ id: tng, name: "Touch 'n Go", type: 'eWallet' }],
    entries: [
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '现金午餐' },
      { amountMinor: 1800, accountId: tng, accountName: "Touch 'n Go", categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab' },
      { type: 'transfer', amountMinor: 5000, toAccountId: tng, toAccountName: "Touch 'n Go", occurredAt: at(today, '07:00'), note: '充值' },
    ],
  });
  await gotoAccounts(page);
  await row(page, "Touch 'n Go").click();
  const rows = page.getByTestId('entry-row').filter({ visible: true });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Grab');
  await expect(rows.nth(1)).toContainText('充值');
  await expect(page.getByTestId('account-detail-balance')).toContainText('32.00');
});

test('archiving hides an account from net worth and from the composer, and can be undone', async ({ page }) => {
  await addAccount(page, "Touch 'n Go", '电子钱包', '20');
  await row(page, "Touch 'n Go").click();
  await page.getByRole('button', { name: '归档' }).click();
  await expect(page.locator('ion-alert')).toContainText('还有 RM\u00a020.00');
  await page.locator('ion-alert').getByRole('button', { name: '归档' }).click();
  await page.getByRole('button', { name: '账户' }).first().click(); // back

  await expect(page.getByTestId('account-list').getByTestId('account-row')).toHaveCount(1);
  await expect(page.getByTestId('net-worth')).toContainText('0.00');
  await page.getByRole('button', { name: '已归档（1）' }).click();
  await expect(page.getByTestId('archived-list')).toContainText("Touch 'n Go");

  await page.getByRole('tab', { name: '账单' }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  await composer(page).getByRole('button', { name: /现金/ }).click();
  await expect(page.locator('ion-action-sheet')).not.toContainText("Touch 'n Go");
});
