import { expect, test, type Page } from '@playwright/test';
import { composer, openApp, rows } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

function editor(page: Page) {
  return page.locator('ion-modal.recurring-editor-modal').filter({ visible: true });
}

/** Adds a bill due today from 设置 › 固定账单, then returns to 账单. */
async function addBill(
  page: Page,
  { amount, name, category, auto = false }: { amount: string; name: string; category: string; auto?: boolean },
) {
  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByText('固定账单', { exact: true }).click();
  await page.getByRole('button', { name: '加一笔固定账单' }).first().click();
  await editor(page).getByPlaceholder('0.00').fill(amount);
  await editor(page).getByPlaceholder('比如 房租、Unifi 宽带').fill(name);
  await editor(page).getByRole('radio', { name: category }).click();
  if (auto)
    await editor(page)
      .getByRole('radio', { name: /自动记下/ })
      .click();
  await editor(page).getByRole('button', { name: '保存' }).click();
  await expect(editor(page)).toBeHidden();
  await expect(page.getByTestId('recurring-row').filter({ hasText: name })).toBeVisible();
  await page.getByRole('tab', { name: '账单' }).click();
}

test('「提醒我」: the bill waits on 账单; 记下 opens the composer filled in, and saving clears it', async ({ page }) => {
  await addBill(page, { amount: '129', name: 'Unifi 宽带', category: '通讯' });
  const due = page.getByTestId('due-row').filter({ hasText: 'Unifi 宽带' });
  await expect(due).toContainText('RM\u00a0129.00');
  await expect(rows(page)).toHaveCount(0);

  await due.getByRole('button', { name: /^记下/ }).click();
  await expect(composer(page).getByTestId('composer-amount')).toContainText('129');
  await expect(composer(page).getByRole('radio', { name: '通讯' })).toHaveAttribute('aria-checked', 'true');
  await composer(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();

  await expect(composer(page)).toBeHidden();
  await expect(rows(page).filter({ hasText: 'Unifi 宽带' })).toHaveCount(1);
  await expect(page.getByTestId('due-card')).toHaveCount(0);
});

test('「跳过」 clears the day without recording anything', async ({ page }) => {
  await addBill(page, { amount: '150', name: 'TNB 电费', category: '水电燃气' });
  await page.getByTestId('due-row').getByRole('button', { name: /^跳过/ }).click();
  await expect(page.getByTestId('due-card')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);
});

test('「自动记下」 records the bill by itself, once', async ({ page }) => {
  await addBill(page, { amount: '1500', name: '房租', category: '住房', auto: true });
  await expect(rows(page).filter({ hasText: '房租' })).toHaveCount(1);
  await expect(page.getByTestId('due-card')).toHaveCount(0);
  await page.reload();
  await expect(rows(page).filter({ hasText: '房租' })).toHaveCount(1);
});
