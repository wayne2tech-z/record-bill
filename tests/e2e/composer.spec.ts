import { expect, test, type Page } from '@playwright/test';

// Each test gets a fresh browser context, so a fresh IndexedDB and a first-launch seed.

async function openApp(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('month-spent')).toContainText('0.00');
}

function sheet(page: Page) {
  return page.locator('ion-modal.composer-modal').filter({ visible: true });
}

async function typeAmount(page: Page, keys: string) {
  for (const key of keys) {
    await sheet(page)
      .getByRole('button', { name: key === '.' ? '小数点' : key, exact: true })
      .click();
  }
}

test('3 taps plus the amount: 记一笔 → 12.5 → 餐饮 → 记下', async ({ page }) => {
  await openApp(page);

  await page.getByRole('button', { name: '记一笔' }).click(); // tap 1
  await expect(sheet(page)).toBeVisible();
  await typeAmount(page, '12.5'); // amount
  await expect(sheet(page).getByTestId('composer-amount')).toContainText('12.5');
  await sheet(page).getByRole('radio', { name: '餐饮' }).click(); // tap 2
  await sheet(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click(); // tap 3

  await expect(sheet(page)).toBeHidden();
  await expect(page.getByTestId('month-spent')).toContainText('12.50');
  await expect(page.getByTestId('entry-row').first()).toContainText('餐饮');
  await expect(page.getByTestId('entry-amount').first()).toHaveText('−RM\u00a012.50');
});

test('记下 stays disabled until there is an amount and a category, and says why', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  const save = sheet(page).locator('.composer-save');

  await expect(save).toBeDisabled();
  await typeAmount(page, '0.');
  await expect(save).toBeDisabled();
  await typeAmount(page, '5');
  await expect(save).toBeDisabled();
  await expect(save).toHaveAccessibleName('记下（选个分类）');
  await sheet(page).getByRole('radio', { name: '交通' }).click();
  await expect(save).toBeEnabled();
  await expect(save).toHaveAccessibleName('记下 RM\u00a00.50');
});

test('the keypad ignores a third decimal and deletes', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '007.259');
  const amount = sheet(page).getByTestId('composer-amount');
  await expect(amount).toContainText('7.25');
  await sheet(page).getByRole('button', { name: '删除' }).click();
  await expect(amount).toContainText('7.2');
  await expect(amount).not.toContainText('7.25');
});

test('a saved entry survives a reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '88');
  await sheet(page).getByRole('radio', { name: '餐饮' }).click();
  await sheet(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();
  await expect(page.getByTestId('month-spent')).toContainText('88.00');

  await page.reload();
  await expect(page.getByTestId('month-spent')).toContainText('88.00');
});

test('取消 closes the sheet without saving', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  await typeAmount(page, '50');
  await sheet(page).getByRole('button', { name: '取消' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByTestId('month-spent')).toContainText('0.00');
});

test('all 11 expense categories are visible above the account/time row', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  const radios = sheet(page).getByRole('radio');
  await expect(radios).toHaveCount(11);
  const meta = await sheet(page).locator('.composer-meta').boundingBox();
  if (!meta) throw new Error('meta row has no box');
  for (const radio of await radios.all()) {
    const box = await radio.boundingBox();
    if (!box) throw new Error('category has no box');
    expect(box.y + box.height, await radio.innerText()).toBeLessThanOrEqual(meta.y + 1);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

test('with only the cash account, 转账 explains what to do instead of pairing cash with cash', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '记一笔' }).click();
  await sheet(page).locator('ion-segment-button', { hasText: '转账' }).click();
  const rows = sheet(page).locator('.composer-move-row');
  await expect(rows.nth(0)).toContainText('现金');
  await expect(rows.nth(1)).toContainText('还没有别的账户');
  await expect(sheet(page)).toContainText('转账要两个账户');
  await typeAmount(page, '10');
  await expect(sheet(page).locator('.composer-save')).toBeDisabled();
  await expect(sheet(page).locator('.composer-save-hint')).toHaveText('先加账户');
});
